import type { AgentClient } from "@/main/agent/agent-client";
import type { AiSettingsStore } from "@/main/agent/ai-settings";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type { Repositories } from "@/main/db/create-repositories";
import type { ListenService } from "@/main/listen/listen-service";
import { logger } from "@/main/logger/logger";
import type { CurrentPreset, Presets } from "@/main/presets/presets";
import type { Windows } from "@/main/window/window-manager";
import {
  type AiChoice,
  PROMPT_VERSION_OF,
  type AgentFailure,
  type AgentQuestion,
  type Effort,
} from "@/shared/agent-contract";
import { NO_CONTENT, type AskChat, type AskState } from "@/shared/ask-thread";
import type { Outcome } from "@/shared/ipc-types";
import type { SessionId } from "@/shared/session-id";
import {
  contextSize,
  createAskLoop,
  effortInForce,
  type AskLoopChat,
  type AskLoopEnd,
  type Instructions,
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
  windows: Pick<Windows, "send" | "isOpen" | "isVisible" | "setVisibility">;
  currentUser: ReadCurrentUser;
  listenHistory: Pick<ListenService, "getCurrentSessionData">;
  presets: Pick<Presets, "current" | "selected">;
  captureScreen: CaptureScreen;
};

export type AskService = ReturnType<typeof createAskService>;

const ASSIST_ME = "Assist me";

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
  heard: { listenSessionId: SessionId | null; lines: number };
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

const WITHOUT_PRESET: Instructions = { presetId: "whisper", role: null };

function instructionsUnder({
  intent,
  preset,
}: {
  intent: Intent;
  preset: CurrentPreset;
}): Instructions {
  const resolved =
    resolveProfileForIntent({ intent, presetId: preset.id }) ??
    resolveProfileForIntent({ intent: "question", presetId: preset.id });
  if (resolved === null) return WITHOUT_PRESET;
  return {
    presetId: resolved.profile,
    role: resolved.withRole ? preset.role : null,
  };
}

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

  function update(change: PanelChange) {
    const next = panelAfter({ panel, change });
    if (next === panel) return;
    panel = next;
    windows.send({ window: "ask", channel: "ask:state-update", args: [panel] });
  }

  const chatEffort = (chat: AskLoopChat): Effort =>
    effortInForce({
      ai: chat.ai,
      messages: repositories.askChats.toSend(chat.id),
    });

  const shownChat = (chat: AskLoopChat): AskChat => ({
    ai: { model: chat.ai.model, effort: chatEffort(chat) },
    context: contextSize({
      ai: chat.ai,
      messages: repositories.askChats.toSend(chat.id),
    }),
  });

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
    update({ kind: "cleared" });
    latestTurn?.stop({ reason: "New chat" });
  }

  function useModel({ model }: Pick<AiChoice, "model">) {
    if (open === null || open.ai.model === model)
      return { startedNewChat: false };
    newChat({ why: "Ask chat ended: another model" });
    return { startedNewChat: true };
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
    title,
    intent,
    ai,
  }: {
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
        intent,
        ai,
        containerId: null,
        heard: { listenSessionId: null, lines: 0 },
        tools: createConversationTools({
          conversations: repositories.conversations,
          askChats: repositories.askChats,
          uid,
        }),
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
    if (lines.length > 0)
      chat.heard = {
        listenSessionId: sessionId,
        lines: conversationHistory.length,
      };
    return lines;
  }

  async function runTurn({
    turnId,
    turn,
    prompt,
    question,
    from,
  }: {
    turnId: number;
    turn: Turn;
    prompt: ReturnType<typeof parsePrompt>;
    question: string;
    from: AskedFrom;
  }): Promise<AskLoopEnd> {
    const { signal } = turn;
    const intent = prompt.intent || intentFromText({ prompt: question }).mode;

    const settings = await aiSettings.get();
    if (signal.aborted) return { kind: "cancelled" };

    if (open !== null && open.uid !== userIdOf(currentUser()))
      endChat({ why: "Ask chat ended: another user" });
    if (open !== null && repositories.askChats.get(open.id) === null)
      endChat({ why: "Ask chat ended: its Conversation was deleted" });
    if (open === null) {
      if (settings.kind === "failed") return failedWith(settings.failure);
      const opened = openChat({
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
      open = opened.chat;
      update({ kind: "chat", chat: shownChat(open) });
    }
    const chat = open;
    const effort =
      settings.kind === "loaded"
        ? settings.settings.ask.effort
        : chatEffort(chat);

    repositories.conversations.record.askTurn({
      sessionId: chat.sessionId,
      role: "user",
      content: question.trim(),
    });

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

    if (!windows.isOpen({ window: "ask" })) return failedWith(WINDOW_GONE);

    const instructions =
      chat.intent === null
        ? WITHOUT_PRESET
        : instructionsUnder({
            intent: chat.intent,
            preset: presets.current(),
          });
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
      onProgress: turn.progress,
      onSummarized: () => {
        if (!signal.aborted) update({ kind: "summarized", turnId });
      },
    });
    if (end.kind !== "cancelled" && end.content.text !== "")
      repositories.conversations.record.askTurn({
        sessionId: chat.sessionId,
        role: "assistant",
        content: end.content.text,
      });
    if (end.kind === "failed" && end.failure.code === "model_not_allowed")
      endChat({ why: "Ask chat ended: model not allowed" });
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

    latestTurn?.stop({ reason: "New request received." });
    const turnId = ++lastTurnId;
    const turn = startTurn({
      turnId,
      show: (answer) => update({ kind: "answered", turnId, answer }),
    });
    latestTurn = turn;
    windows.setVisibility({ window: "ask", visible: true });
    update({ kind: "asked", turnId, question });

    const outcome = await turn.settle(
      runTurn({ turnId, turn, prompt: parsed, question, from }),
    );
    refreshChat();
    return outcome;
  }

  return {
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
    newChat: () => newChat(),
    useModel,
  };
}
