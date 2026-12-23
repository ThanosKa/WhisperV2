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
  PROMPT_VERSION_OF,
  PROMPT_VERSIONS,
  type AgentFailure,
  type AgentQuestion,
  type Effort,
  type PromptVersion,
} from "@/shared/agent-contract";
import type {
  AskAnswer,
  AskChat,
  AskChatId,
  AskChatSummary,
  AskState,
  FinishedAnswer,
} from "@/shared/ask-thread";
import type { Outcome } from "@/shared/ipc-types";
import type { SessionId } from "@/shared/session-id";
import {
  contextSize,
  createAskLoop,
  effortInForce,
  type AnswerSoFar,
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
  intentFromText,
  parsePrompt,
  goesWithTranscript,
  IntentSchema,
  resolveProfileForIntent,
  type Intent,
} from "./ask-prompt";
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

const STOPPED: Outcome = { success: false, error: "The answer was stopped." };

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

type AskedFrom =
  | { kind: "ask-window"; useScreenCapture: boolean }
  | { kind: "summary" }
  | { kind: "shortcut"; useScreenCapture: boolean };

type OpenChat = AskLoopChat & {
  readonly uid: string;
  readonly sessionId: SessionId;
  readonly intent: Intent | null;
  heard: HeardLines;
  reopened: { under: CurrentPreset; instructions: AskInstructions } | null;
};

type LiveTurn = {
  readonly turnId: number;
  readonly controller: AbortController;
  stored: { chatId: AskChatId; number: number } | null;
};

type TurnEnd = AskLoopEnd | { kind: "window-gone" };

const isFinished = (answer: AskAnswer): answer is FinishedAnswer =>
  answer.kind !== "waiting" && answer.kind !== "streaming";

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

const WITHOUT_PRESET: AskInstructions = { presetId: "whisper", role: null };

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
  if (resolved === null) return WITHOUT_PRESET;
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
  if (intent === null) return WITHOUT_PRESET;
  const presetUnchanged =
    reopened !== null &&
    reopened.under.id === preset.id &&
    reopened.under.role === preset.role;
  return presetUnchanged
    ? reopened.instructions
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
  let live: LiveTurn | null = null;
  let open: OpenChat | null = null;
  let lastTurnId = 0;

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

  const shownChat = (chat: AskLoopChat): AskChat => ({
    id: chat.id,
    ai: { model: chat.ai.model, effort: chatEffort(chat) },
    context: contextSize({
      ai: chat.ai,
      messages: repositories.askChats.toSend(chat.id),
    }),
  });

  function keepShownAnswer({
    turnId,
    stored,
  }: Pick<LiveTurn, "turnId" | "stored">) {
    const turn = panel.thread.find(({ id }) => id === turnId);
    if (stored === null || turn === undefined || !isFinished(turn.answer))
      return;
    repositories.askChats.finishTurn({
      ...stored,
      answer: turn.answer,
      summarizedBefore: turn.summarizedBefore,
    });
    chatsChanged();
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
    if (repositories.askChats.nameByAi({ chatId, title })) chatsChanged();
  }

  function stopLiveAnswer({ reason }: { reason: string }) {
    if (live === null) return;
    const { turnId, controller, stored } = live;
    live = null;
    controller.abort(reason);
    update({ kind: "stopped", turnId });
    keepShownAnswer({ turnId, stored });
  }

  function endChat({ why }: { why: string }) {
    if (open === null) return;
    log.info({ chatId: open.id }, why);
    open = null;
    update({ kind: "chat", chat: null });
  }

  function newChat() {
    stopLiveAnswer({ reason: "New chat" });
    endChat({ why: "Ask chat ended" });
    update({ kind: "cleared" });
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
    const ai = await aiOf(stored);
    if (ai === null)
      return { success: false, error: "Could not open this chat. Try again." };

    stopLiveAnswer({ reason: "Another chat opened" });
    open = {
      id: stored.id,
      uid,
      sessionId: stored.sessionId,
      promptVersion: promptVersionOf(stored),
      intent: IntentSchema.nullable().catch(null).parse(stored.intent),
      ai,
      containerId: stored.containerId,
      heard: stored.heard,
      reopened:
        stored.instructions === null
          ? null
          : { under: presets.current(), instructions: stored.instructions },
      tools: toolsFor(uid),
    };
    const turns = repositories.askChats.turns(chatId).map((turn) => ({
      ...turn,
      id: ++lastTurnId,
    }));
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
    log.info("User interrupted the stream");
    stopLiveAnswer({ reason: "User interrupted" });
  }

  async function openChat({
    question,
    title,
    intent,
  }: {
    question: string;
    title: string;
    intent: Intent | null;
  }): Promise<
    | { kind: "opened"; chat: OpenChat }
    | { kind: "failed"; failure: AgentFailure }
  > {
    const settings = await aiSettings.get();
    if (settings.kind === "failed") return settings;
    const uid = userIdOf(currentUser());
    if (uid === null) return { kind: "failed", failure: SIGNED_OUT };
    const ai = settings.settings.ask;
    const listenSessionId = listenHistory.getCurrentSessionData().sessionId;
    const sessionId =
      listenSessionId ??
      repositories.session.create({ userId: uid, type: "ask" });
    if (sessionId === null) return { kind: "failed", failure: NOT_SAVED };
    if (listenSessionId === null && title !== "")
      repositories.session.updateTitle({ id: sessionId, title });
    const { id } = repositories.askChats.start({
      sessionId,
      title: title || question,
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
        containerId: null,
        heard: { listenSessionId: null, lines: 0 },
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

  async function runTurn({
    turnId,
    signal,
    prompt,
    question,
    from,
  }: {
    turnId: number;
    signal: AbortSignal;
    prompt: ReturnType<typeof parsePrompt>;
    question: string;
    from: AskedFrom;
  }): Promise<TurnEnd> {
    const intent = prompt.intent || intentFromText({ prompt: question }).mode;

    if (open !== null && open.uid !== userIdOf(currentUser()))
      endChat({ why: "Ask chat ended: another user" });
    if (open === null) {
      const opened = await openChat({
        question,
        title: deriveTitleFromPrompt({ prompt: prompt.query }),
        intent:
          from.kind === "ask-window" ||
          resolveProfileForIntent({ intent, presetId: presets.selected() }) ===
            null
            ? null
            : intent,
      });
      if (opened.kind === "failed")
        return {
          kind: "failed",
          failure: opened.failure,
          text: "",
          thinking: "",
          thinkingMs: null,
          citations: [],
        };
      if (signal.aborted) return { kind: "cancelled" };
      open = opened.chat;
      update({ kind: "chat", chat: shownChat(open) });
    }
    const chat = open;
    repositories.conversations.record.askTurn({
      sessionId: chat.sessionId,
      role: "user",
      content: question.trim(),
      chatId: chat.id,
    });
    const stored = {
      chatId: chat.id,
      number: repositories.askChats.startTurn({ chatId: chat.id, question }),
    };
    if (live?.turnId === turnId) live.stored = stored;
    chatsChanged();

    const settings = await aiSettings.get();
    if (signal.aborted) return { kind: "cancelled" };
    const effort =
      settings.kind === "loaded"
        ? settings.settings.ask.effort
        : chatEffort(chat);

    let screenshot: string | null = null;
    if (takesScreenshot({ from, question })) {
      screenshot = await captureScreen();
      if (signal.aborted) return { kind: "cancelled" };
    }
    if (screenshot !== null)
      windows.send({
        window: "ask",
        channel: "ask:screenshot",
        args: [
          { turnId, screenshot: { base64: screenshot, timestamp: Date.now() } },
        ],
      });

    if (!windows.isOpen({ window: "ask" })) return { kind: "window-gone" };

    const instructions = instructionsOf({ chat, preset: presets.current() });
    const end = await loop.answer({
      chat,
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
      onProgress: (soFar: AnswerSoFar) => {
        if (live?.turnId === turnId)
          update({
            kind: "answered",
            turnId,
            answer: { kind: "streaming", ...soFar },
          });
      },
      onSummarized: () => {
        if (live?.turnId === turnId) update({ kind: "summarized", turnId });
      },
    });
    const deleted = repositories.askChats.get(chat.id) === null;
    if (end.kind !== "cancelled" && end.text !== "" && !deleted)
      repositories.conversations.record.askTurn({
        sessionId: chat.sessionId,
        role: "assistant",
        content: end.text,
        chatId: chat.id,
      });
    return end;
  }

  async function ask({
    prompt,
    from,
  }: {
    prompt: string;
    from: AskedFrom;
  }): Promise<Outcome> {
    const parsed = parsePrompt({ prompt });
    const question = parsed.query || "Help me";

    stopLiveAnswer({ reason: "New request received." });
    const turnId = ++lastTurnId;
    const controller = new AbortController();
    live = { turnId, controller, stored: null };
    windows.setVisibility({ window: "ask", visible: true });
    update({ kind: "asked", turnId, question });

    const end = await runTurn({
      turnId,
      signal: controller.signal,
      prompt: parsed,
      question,
      from,
    });
    const outcome = settle({ turnId, question, end });
    if (end.kind !== "cancelled" && open !== null)
      update({ kind: "chat", chat: shownChat(open) });
    return outcome;
  }

  function settle({
    turnId,
    question,
    end,
  }: {
    turnId: number;
    question: string;
    end: TurnEnd;
  }): Outcome {
    switch (end.kind) {
      case "cancelled":
        return STOPPED;
      case "stopped":
        return { success: true };
      case "window-gone":
        log.error({ turnId }, "Ask window is not available for the answer");
        if (live?.turnId === turnId) live = null;
        return { success: false, error: "Ask window is not available." };
      case "failed": {
        const { failure, text, thinking, thinkingMs, citations } = end;
        if (live?.turnId !== turnId) return STOPPED;
        const { stored } = live;
        live = null;
        if (failure.code === "model_not_allowed")
          endChat({ why: "Ask chat ended: model not allowed" });
        log.warn({ turnId, code: failure.code }, "Ask failed");
        update({
          kind: "answered",
          turnId,
          answer: {
            kind: "failed",
            text,
            thinking,
            thinkingMs,
            citations,
            code: failure.code,
            error: failure.message,
          },
        });
        keepShownAnswer({ turnId, stored });
        return { success: false, error: failure.message };
      }
      case "answered":
        if (live?.turnId === turnId) {
          const { stored } = live;
          live = null;
          update({
            kind: "answered",
            turnId,
            answer: {
              kind: "done",
              text: end.text,
              thinking: end.thinking,
              thinkingMs: end.thinkingMs,
              citations: end.citations,
            },
          });
          keepShownAnswer({ turnId, stored });
          if (stored !== null)
            void nameChat({
              chatId: stored.chatId,
              question,
              answer: end.text,
            });
        }
        return { success: true };
      default: {
        const _exhaustive: never = end;
        return _exhaustive;
      }
    }
  }

  return {
    listChats: ({ query }: { query: string }): AskChatSummary[] => {
      const uid = userIdOf(currentUser());
      return uid === null
        ? []
        : repositories.askChats.forUser(uid).list({ query });
    },
    reopenChat,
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
    newChat,
  };
}
