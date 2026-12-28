import { z } from "zod";
import type { AgentClient } from "@/main/agent/agent-client";
import type { AiSettingsStore } from "@/main/agent/ai-settings";
import type { ChatTitles } from "@/main/agent/chat-titles";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type {
  AskChat as StoredAskChat,
  AskInstructions,
  HeardLines,
} from "@/main/db/ask-chats";
import type { Repositories } from "@/main/db/create-repositories";
import type { ListenService } from "@/main/listen/listen-service";
import { logger } from "@/main/logger/logger";
import type { CurrentPreset, Presets } from "@/main/presets/presets";
import type { Windows } from "@/main/window/window-manager";
import {
  AiChoiceSchema,
  type AiChoice,
  type AiSettings,
  PROMPT_VERSION_OF,
  PROMPT_VERSIONS,
  type AgentFailure,
  type AgentQuestion,
  type Effort,
  type PromptVersion,
} from "@/shared/agent-contract";
import {
  NO_CONTENT,
  type AskChat,
  type AskChatId,
  type AskChatSummary,
  type AskState,
  type FinishedAnswer,
} from "@/shared/ask-thread";
import type { Outcome } from "@/shared/ipc-types";
import type { SessionId } from "@/shared/session-id";
import {
  contextSize,
  createAskLoop,
  effortInForce,
  type AskLoopChat,
  type AskLoopEnd,
} from "./ask-loop";
import {
  emptyPanel,
  isAnswering,
  panelAfter,
  showsAnswer,
  type PanelChange,
} from "./ask-panel";
import {
  deriveTitleFromPrompt,
  cutTitle,
  intentFromText,
  parsePrompt,
  goesWithTranscript,
  IntentSchema,
  resolveProfileForIntent,
  type Intent,
} from "./ask-prompt";
import { startTurn, type Turn } from "./ask-turn";
import { createConversationTools } from "./conversation-tools";
import type { CaptureScreen } from "./screen-capture";

const log = logger.child({ module: "AskService" });

export type AskServiceDependencies = {
  repositories: Pick<Repositories, "session" | "conversations" | "askChats">;
  agent: Pick<AgentClient, "call">;
  aiSettings: Pick<AiSettingsStore, "get">;
  titles: Pick<ChatTitles, "write">;
  windows: Pick<Windows, "send" | "isOpen" | "isVisible" | "setVisibility">;
  currentUser: ReadCurrentUser;
  listenHistory: Pick<ListenService, "getCurrentSessionData">;
  presets: Pick<Presets, "current" | "selected">;
  captureScreen: CaptureScreen;
};

export type AskService = ReturnType<typeof createAskService>;

const ASSIST_ME = "Assist me";

const CHAT_GONE: Outcome = {
  success: false,
  error: "This chat is no longer here.",
};

const SIGNED_OUT: AgentFailure = {
  code: "signed_out",
  message: "Sign in to use Whisper.",
};

const NOT_SAVED: AgentFailure = {
  code: "rejected",
  message: "Whisper could not save this question.",
};

const WINDOW_GONE: AgentFailure = {
  code: "rejected",
  message: "Ask window is not available.",
};

type AskedFrom =
  | { kind: "ask-window"; useScreenCapture: boolean }
  | { kind: "summary" }
  | { kind: "shortcut"; useScreenCapture: boolean };

type OpenChat = AskLoopChat & {
  readonly uid: string;
  readonly sessionId: SessionId;
  readonly intent: Intent | null;
  nextModel: AiChoice["model"];
  heard: HeardLines;
  reopened: { under: CurrentPreset; instructions: AskInstructions } | null;
};

type AskedTurn = {
  readonly from: AskedFrom;
  readonly prompt: string;
  readonly question: string;
  stored: { chatId: AskChatId; sessionId: SessionId; number: number } | null;
  heardBefore: HeardLines;
  screenshot: string | null;
  summarizedBefore: boolean;
};

const NOTHING_HEARD: HeardLines = { listenSessionId: null, lines: 0 };

const QUESTION_GONE: Outcome = {
  success: false,
  error: "This question is no longer in the chat.",
};

const failedWith = (failure: AgentFailure): AskLoopEnd => ({
  kind: "failed",
  failure,
  content: NO_CONTENT,
});

const isAssistMe = (question: string) =>
  question.trim().toLowerCase() === ASSIST_ME.toLowerCase();

function takesScreenshot({
  from,
  question,
}: {
  from: AskedFrom;
  question: string;
}): boolean {
  switch (from.kind) {
    case "ask-window":
      return from.useScreenCapture;
    case "shortcut":
      return from.useScreenCapture && isAssistMe(question);
    case "summary":
      return isAssistMe(question);
    default: {
      const _exhaustive: never = from;
      return _exhaustive;
    }
  }
}

const withoutPreset = ({
  personalization,
}: Pick<CurrentPreset, "personalization">): AskInstructions => ({
  presetId: "whisper",
  role:
    personalization === ""
      ? null
      : `The user wrote this about themselves and how they want answers:\n${personalization}`,
});

function instructionsUnder({
  intent,
  preset,
}: {
  intent: Intent;
  preset: CurrentPreset;
}): AskInstructions {
  const resolved =
    resolveProfileForIntent({ intent, presetId: preset.id }) ??
    resolveProfileForIntent({ intent: "question", presetId: preset.id });
  if (resolved === null) return withoutPreset(preset);
  return {
    presetId: resolved.profile,
    role: resolved.withRole ? preset.role : null,
  };
}

function instructionsOf({
  chat: { intent, reopened },
  preset,
}: {
  chat: Pick<OpenChat, "intent" | "reopened">;
  preset: CurrentPreset;
}): AskInstructions {
  const presetUnchanged =
    reopened !== null &&
    reopened.under.id === preset.id &&
    reopened.under.role === preset.role;
  if (presetUnchanged) return reopened.instructions;
  return intent === null
    ? withoutPreset(preset)
    : instructionsUnder({ intent, preset });
}

const PromptVersionSchema = z.enum(PROMPT_VERSIONS);

const promptVersionOf = (stored: StoredAskChat): PromptVersion =>
  PromptVersionSchema.catch(PROMPT_VERSION_OF.ask).parse(stored.promptVersion);

const dateLine = (): string =>
  `Current Date: ${new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })}`;

function questionMessage({
  question,
  transcript,
  screenshot,
}: {
  question: string;
  transcript: string[];
  screenshot: string | null;
}): AgentQuestion {
  const image =
    screenshot === null
      ? []
      : [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/jpeg",
              data: screenshot,
            },
          },
        ];
  const parts = [dateLine()];
  if (transcript.length > 0)
    parts.push(`<transcription>\n${transcript.join("\n")}\n</transcription>`);
  parts.push(question.trim());
  return {
    role: "user",
    content: [...image, { type: "text", text: parts.join("\n\n") }],
  };
}

export function createAskService({
  repositories,
  agent,
  aiSettings,
  titles,
  windows,
  currentUser,
  listenHistory,
  presets,
  captureScreen,
}: AskServiceDependencies) {
  const loop = createAskLoop({ agent, askChats: repositories.askChats });

  let panel: AskState = emptyPanel;
  let useScreenCapture = true;
  let latestTurn: Turn | null = null;
  let open: OpenChat | null = null;
  let lastTurnId = 0;
  let askedTurns = new Map<number, AskedTurn>();
  let answersEnded: Promise<unknown> = Promise.resolve();

  function update(change: PanelChange) {
    const next = panelAfter({ panel, change });
    if (next === panel) return;
    panel = next;
    windows.send({ window: "ask", channel: "ask:state-update", args: [panel] });
  }

  const chatsChanged = () =>
    windows.send({ window: "ask", channel: "ask:chats-changed", args: [] });

  const chatEffort = (chat: AskLoopChat): Effort =>
    effortInForce({
      ai: chat.ai,
      messages: repositories.askChats.toSend(chat.id),
    });

  const shownChat = (chat: OpenChat): AskChat => ({
    id: chat.id,
    ai: { model: chat.nextModel, effort: chatEffort(chat) },
    context: contextSize({
      ai: { ...chat.ai, model: chat.nextModel },
      messages: repositories.askChats.toSend(chat.id),
    }),
  });

  function keepShownAnswer({
    asked: { stored, summarizedBefore },
    answer,
  }: {
    asked: Pick<AskedTurn, "stored" | "summarizedBefore">;
    answer: FinishedAnswer;
  }) {
    if (stored === null) return;
    const { chatId, sessionId, number } = stored;
    try {
      if (repositories.askChats.get(chatId) === null) return;
      if (answer.text !== "")
        repositories.conversations.record.askTurn({
          sessionId,
          role: "assistant",
          content: answer.text,
          chatId,
        });
      repositories.askChats.finishTurn({
        chatId,
        number,
        answer,
        summarizedBefore,
      });
      chatsChanged();
    } catch (err) {
      log.error({ err, chatId: stored.chatId }, "Ask answer could not be kept");
    }
  }

  async function nameChat({
    chatId,
    question,
    answer,
  }: {
    chatId: AskChatId;
    question: string;
    answer: string;
  }) {
    if (!repositories.askChats.waitsForTitle(chatId)) return;
    const title = await titles.write({ question, answer });
    if (title === null) return;
    try {
      if (repositories.askChats.nameByAi({ chatId, title })) chatsChanged();
    } catch (err) {
      log.error({ err, chatId }, "Ask chat title could not be kept");
    }
  }

  function refreshChat() {
    if (open === null) return;
    try {
      update({ kind: "chat", chat: shownChat(open) });
    } catch (err) {
      log.error({ err, chatId: open.id }, "Ask chat could not be read");
    }
  }

  function endChat({ why }: { why: string }) {
    if (open === null) return;
    log.info({ chatId: open.id }, why);
    open = null;
    update({ kind: "chat", chat: null });
  }

  function newChat({ why = "Ask chat ended" }: { why?: string } = {}) {
    endChat({ why });
    askedTurns = new Map();
    update({ kind: "cleared" });
    latestTurn?.stop({ reason: "New chat" });
  }

  function userChanged() {
    newChat({ why: "Ask chat ended: another user" });
    chatsChanged();
  }

  function useModel({ model }: Pick<AiChoice, "model">) {
    if (open === null || open.nextModel === model) return;
    repositories.askChats.keepModel({ chatId: open.id, model });
    open.nextModel = model;
    log.info({ chatId: open.id, model }, "Ask chat goes on with another model");
    refreshChat();
  }

  function keepToPlan({ allowedModels, ask: { model } }: AiSettings) {
    if (open !== null && !allowedModels.includes(open.nextModel))
      useModel({ model });
  }

  const toolsFor = (uid: string) =>
    createConversationTools({
      conversations: repositories.conversations,
      askChats: repositories.askChats,
      uid,
    });

  async function aiOf(stored: StoredAskChat): Promise<AiChoice | null> {
    const known = AiChoiceSchema.safeParse(stored);
    if (known.success) return known.data;
    const settings = await aiSettings.get();
    return settings.kind === "loaded" ? settings.settings.ask : null;
  }

  async function reopenChat({
    chatId,
  }: {
    chatId: AskChatId;
  }): Promise<Outcome> {
    if (open?.id === chatId) return { success: true };
    const uid = userIdOf(currentUser());
    const stored =
      uid === null ? null : repositories.askChats.forUser(uid).get(chatId);
    if (uid === null || stored === null) return CHAT_GONE;
    const openBefore = open;
    const ai = await aiOf(stored);
    if (ai === null)
      return { success: false, error: "Could not open this chat. Try again." };
    if (userIdOf(currentUser()) !== uid) return CHAT_GONE;
    if (open !== openBefore) return { success: true };
    const turns = repositories.askChats.turns(chatId).map((turn) => ({
      ...turn,
      id: ++lastTurnId,
    }));

    open = {
      id: stored.id,
      uid,
      sessionId: stored.sessionId,
      promptVersion: promptVersionOf(stored),
      intent: IntentSchema.nullable().catch(null).parse(stored.intent),
      ai,
      nextModel: ai.model,
      containerId: stored.containerId,
      heard: stored.heard,
      reopened:
        stored.instructions === null
          ? null
          : { under: presets.current(), instructions: stored.instructions },
      tools: toolsFor(uid),
    };
    askedTurns = new Map(
      turns.map(({ id, number, question, screenshot, summarizedBefore }) => [
        id,
        {
          from: { kind: "ask-window", useScreenCapture: false },
          prompt: question,
          question,
          stored: { chatId, sessionId: stored.sessionId, number },
          heardBefore: NOTHING_HEARD,
          screenshot,
          summarizedBefore,
        },
      ]),
    );
    log.info({ chatId, turns: turns.length }, "Ask chat reopened");
    update({
      kind: "opened",
      thread: turns.map(({ id, question, answer, summarizedBefore }) => ({
        id,
        question,
        answer,
        summarizedBefore,
      })),
      chat: shownChat(open),
    });
    for (const { id, screenshot, askedAt } of turns)
      if (screenshot !== null)
        windows.send({
          window: "ask",
          channel: "ask:screenshot",
          args: [
            {
              turnId: id,
              screenshot: { base64: screenshot, timestamp: askedAt * 1000 },
            },
          ],
        });
    latestTurn?.stop({ reason: "Another chat opened" });
    return { success: true };
  }

  function renameChat({
    chatId,
    title,
  }: {
    chatId: AskChatId;
    title: string;
  }): Outcome {
    const uid = userIdOf(currentUser());
    if (
      uid === null ||
      !repositories.askChats.forUser(uid).rename({ chatId, title })
    )
      return CHAT_GONE;
    chatsChanged();
    return { success: true };
  }

  function deleteChat({ chatId }: { chatId: AskChatId }): Outcome {
    const uid = userIdOf(currentUser());
    if (uid === null) return CHAT_GONE;
    const chats = repositories.askChats.forUser(uid);
    if (chats.get(chatId) === null) return CHAT_GONE;
    if (open?.id === chatId) newChat();
    chats.remove(chatId);
    log.info({ chatId }, "Ask chat deleted");
    chatsChanged();
    return { success: true };
  }

  function close(): { success: true } {
    windows.setVisibility({ window: "ask", visible: false });
    return { success: true };
  }

  function toggle() {
    const visible = !windows.isVisible({ window: "ask" });
    log.info({ visible }, "Ask window toggled");
    windows.setVisibility({ window: "ask", visible });
  }

  async function nextStep(): Promise<void> {
    if (!windows.isVisible({ window: "ask" })) {
      toggle();
      return;
    }
    if (isAnswering(panel)) return;
    await ask({
      prompt: ASSIST_ME,
      from: { kind: "shortcut", useScreenCapture },
    });
  }

  function interruptStream() {
    if (panel.thread.length === 0) return;
    latestTurn?.stop({ reason: "User interrupted" });
  }

  function openChat({
    question,
    title,
    intent,
    ai,
  }: {
    question: string;
    title: string;
    intent: Intent | null;
    ai: AiChoice;
  }):
    | { kind: "opened"; chat: OpenChat }
    | { kind: "failed"; failure: AgentFailure } {
    const uid = userIdOf(currentUser());
    if (uid === null) return { kind: "failed", failure: SIGNED_OUT };
    const heardSessionId = listenHistory.getCurrentSessionData().sessionId;
    const listenSessionId =
      heardSessionId !== null && repositories.session.getById(heardSessionId)
        ? heardSessionId
        : null;
    const sessionId =
      listenSessionId ??
      repositories.session.create({ userId: uid, type: "ask" });
    if (sessionId === null) return { kind: "failed", failure: NOT_SAVED };
    if (listenSessionId === null && title !== "")
      repositories.session.updateTitle({ id: sessionId, title });
    const { id } = repositories.askChats.start({
      sessionId,
      title: title || cutTitle(question),
      intent,
      model: ai.model,
      effort: ai.effort,
      promptVersion: PROMPT_VERSION_OF.ask,
    });
    log.info(
      { chatId: id, sessionId, model: ai.model, effort: ai.effort, intent },
      "Ask chat started",
    );
    return {
      kind: "opened",
      chat: {
        id,
        uid,
        sessionId,
        promptVersion: PROMPT_VERSION_OF.ask,
        intent,
        ai,
        nextModel: ai.model,
        containerId: null,
        heard: NOTHING_HEARD,
        reopened: null,
        tools: toolsFor(uid),
      },
    };
  }

  function takeUnheardLines({ chat }: { chat: OpenChat }): string[] {
    const { sessionId, conversationHistory } =
      listenHistory.getCurrentSessionData();
    const sameSession =
      sessionId === chat.heard.listenSessionId &&
      conversationHistory.length >= chat.heard.lines;
    const lines = conversationHistory.slice(sameSession ? chat.heard.lines : 0);
    if (lines.length > 0) {
      chat.heard = {
        listenSessionId: sessionId,
        lines: conversationHistory.length,
      };
      repositories.askChats.keepHeard({ chatId: chat.id, heard: chat.heard });
    }
    return lines;
  }

  function keepQuestion({ asked, chat }: { asked: AskedTurn; chat: OpenChat }) {
    const { question } = asked;
    asked.heardBefore = chat.heard;
    repositories.conversations.record.askTurn({
      sessionId: chat.sessionId,
      role: "user",
      content: question.trim(),
      chatId: chat.id,
    });
    asked.stored = {
      chatId: chat.id,
      sessionId: chat.sessionId,
      number: repositories.askChats.startTurn({ chatId: chat.id, question }),
    };
    chatsChanged();
  }

  async function runTurn({
    turnId,
    turn,
    asked,
    prompt,
    from,
  }: {
    turnId: number;
    turn: Turn;
    asked: AskedTurn;
    prompt: ReturnType<typeof parsePrompt>;
    from: AskedFrom;
  }): Promise<AskLoopEnd> {
    const { signal } = turn;
    const { question } = asked;
    const intent = prompt.intent || intentFromText({ prompt: question }).mode;

    if (open !== null && open.uid !== userIdOf(currentUser()))
      endChat({ why: "Ask chat ended: another user" });
    if (open !== null && repositories.askChats.get(open.id) === null)
      endChat({ why: "Ask chat ended: its Conversation was deleted" });
    let chat = open;
    if (chat !== null) keepQuestion({ asked, chat });

    const settings = await aiSettings.get();
    if (signal.aborted) return { kind: "cancelled" };

    if (chat === null) {
      if (settings.kind === "failed") return failedWith(settings.failure);
      const opened = openChat({
        question,
        title: deriveTitleFromPrompt({ prompt: prompt.query }),
        intent:
          from.kind === "ask-window" ||
          resolveProfileForIntent({ intent, presetId: presets.selected() }) ===
            null
            ? null
            : intent,
        ai: settings.settings.ask,
      });
      if (opened.kind === "failed") return failedWith(opened.failure);
      chat = opened.chat;
      open = chat;
      update({ kind: "chat", chat: shownChat(chat) });
      keepQuestion({ asked, chat });
    }
    if (settings.kind === "loaded") keepToPlan(settings.settings);
    const effort =
      settings.kind === "loaded"
        ? settings.settings.ask.effort
        : chatEffort(chat);

    if (asked.screenshot === null && takesScreenshot({ from, question })) {
      asked.screenshot = await captureScreen();
      if (signal.aborted) return { kind: "cancelled" };
    }
    const { screenshot } = asked;
    if (screenshot !== null)
      windows.send({
        window: "ask",
        channel: "ask:screenshot",
        args: [
          { turnId, screenshot: { base64: screenshot, timestamp: Date.now() } },
        ],
      });

    if (!windows.isOpen({ window: "ask" })) return failedWith(WINDOW_GONE);

    const instructions = instructionsOf({ chat, preset: presets.current() });
    const end = await loop.answer({
      chat,
      model: chat.nextModel,
      instructions,
      effort,
      signal,
      composeQuestion: () => {
        const transcript = goesWithTranscript(intent)
          ? takeUnheardLines({ chat })
          : [];
        log.info(
          {
            chatId: chat.id,
            presetId: instructions.presetId,
            screenshot: screenshot !== null,
            transcriptLines: transcript.length,
          },
          "Ask question sent",
        );
        return questionMessage({ question, transcript, screenshot });
      },
      onProgress: turn.progress,
      onSummarized: () => {
        if (signal.aborted) return;
        asked.summarizedBefore = true;
        update({ kind: "summarized", turnId });
      },
    });
    if (end.kind === "failed" && end.failure.code === "model_not_allowed")
      void aiSettings.get().then((latest) => {
        if (latest.kind === "loaded") keepToPlan(latest.settings);
      });
    return end;
  }

  async function ask({
    prompt,
    from,
    insteadOf = null,
    screenshot = null,
  }: {
    prompt: string;
    from: AskedFrom;
    insteadOf?: number | null;
    screenshot?: string | null;
  }): Promise<Outcome> {
    const parsed = parsePrompt({ prompt });
    const question = parsed.query || "Help me";

    latestTurn?.stop({ reason: "New request received." });
    const turnId = ++lastTurnId;
    const asked: AskedTurn = {
      from,
      prompt,
      question,
      stored: null,
      heardBefore: NOTHING_HEARD,
      screenshot,
      summarizedBefore: false,
    };
    askedTurns.set(turnId, asked);
    const turn = startTurn({
      turnId,
      show: (answer) => update({ kind: "answered", turnId, answer }),
      onEnd: (answer) => {
        keepShownAnswer({ asked, answer });
        if (answer.kind === "done" && asked.stored !== null)
          void nameChat({
            chatId: asked.stored.chatId,
            question,
            answer: answer.text,
          });
      },
    });
    latestTurn = turn;
    windows.setVisibility({ window: "ask", visible: true });
    update({ kind: "asked", turnId, question, insteadOf });

    const answering = turn.settle(
      runTurn({ turnId, turn, asked, prompt: parsed, from }),
    );
    answersEnded = Promise.allSettled([answersEnded, answering]);
    const outcome = await answering;
    refreshChat();
    return outcome;
  }

  function rewind({ turnId, asked }: { turnId: number; asked: AskedTurn }) {
    if (asked.stored !== null) repositories.askChats.rewind(asked.stored);
    if (open !== null && open.id === asked.stored?.chatId) {
      open.heard = asked.heardBefore;
      repositories.askChats.keepHeard({ chatId: open.id, heard: open.heard });
    }
    for (const id of askedTurns.keys()) if (id >= turnId) askedTurns.delete(id);
  }

  async function askAgain({
    turnId,
    userPrompt,
  }: {
    turnId: number;
    userPrompt: string;
  }): Promise<Outcome> {
    if (!askedTurns.has(turnId)) return QUESTION_GONE;
    latestTurn?.stop({ reason: "Question asked again" });
    await answersEnded;
    const asked = askedTurns.get(turnId);
    if (asked === undefined) return QUESTION_GONE;
    rewind({ turnId, asked });
    const { from } = asked;
    return ask({
      prompt: userPrompt === asked.question ? asked.prompt : userPrompt,
      from:
        from.kind === "summary"
          ? from
          : {
              ...from,
              useScreenCapture: from.useScreenCapture && useScreenCapture,
            },
      insteadOf: turnId,
      screenshot: asked.screenshot,
    });
  }

  return {
    listChats: ({ query }: { query: string }): AskChatSummary[] => {
      const uid = userIdOf(currentUser());
      return uid === null
        ? []
        : repositories.askChats.forUser(uid).list({ query });
    },
    reopenChat,
    userChanged,
    renameChat,
    deleteChat,
    askFromAskWindow: ({
      userPrompt,
      useScreenCapture: capture,
    }: {
      userPrompt: string;
      useScreenCapture: boolean;
    }) =>
      ask({
        prompt: userPrompt,
        from: { kind: "ask-window", useScreenCapture: capture },
      }),
    askAgain,
    askFromSummary: ({ userPrompt }: { userPrompt: string }) =>
      ask({ prompt: userPrompt, from: { kind: "summary" } }),
    setUseScreenCapture: (choice: { useScreenCapture: boolean }) => {
      useScreenCapture = choice.useScreenCapture;
    },
    toggle,
    nextStep,
    close,
    closeIfEmpty: () => {
      if (!showsAnswer(panel)) close();
    },
    interruptStream,
    newChat: () => newChat(),
    useModel,
  };
}
