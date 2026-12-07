import { z } from "zod";
import type { AgentClient, AgentProgress } from "@/main/agent/agent-client";
import type { AiSettingsStore } from "@/main/agent/ai-settings";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type { AskChat } from "@/main/db/ask-chats";
import type { Repositories } from "@/main/db/create-repositories";
import type { ListenService } from "@/main/listen/listen-service";
import { logger } from "@/main/logger/logger";
import type { Windows } from "@/main/window/window-manager";
import {
  PROMPT_VERSION_OF,
  type AgentContentBlock,
  type AgentFailure,
  type AgentMessage,
  type AgentRequest,
  type AiChoice,
} from "@/shared/agent-contract";
import {
  CitationSchema,
  type AskActivity,
  type AskAnswer,
  type AskState,
  type AskTurn,
  type Citation,
} from "@/shared/ask-thread";
import type { Outcome } from "@/shared/ipc-types";
import type { SessionId } from "@/shared/session-id";
import {
  createConversationTools,
  type ConversationTools,
} from "./conversation-tools";
import {
  deriveTitleFromPrompt,
  intentFromText,
  parsePrompt,
  resolveProfileForIntent,
} from "./ask-prompt";
import type { ScreenshotResult } from "./screen-capture";

const log = logger.child({ module: "AskService" });

export type AskServiceDependencies = {
  repositories: Pick<Repositories, "session" | "conversations" | "askChats">;
  agent: Pick<AgentClient, "call">;
  aiSettings: Pick<AiSettingsStore, "get">;
  windows: Pick<Windows, "send" | "isOpen" | "isVisible" | "setVisibility">;
  currentUser: ReadCurrentUser;
  listenHistory: Pick<
    ListenService,
    "getCurrentSessionData" | "getAnalysisContext"
  >;
  captureScreen: () => Promise<ScreenshotResult>;
};

export type AskService = ReturnType<typeof createAskService>;

export const COMPACT_AT_TOKENS = 150_000;
export const COMPACT_AT_TOKENS_HAIKU = 95_000;
const IMAGE_TOKENS = 1_600;

const compactAt = ({ model }: AiChoice): number =>
  model === "claude-haiku-5-5" ? COMPACT_AT_TOKENS_HAIKU : COMPACT_AT_TOKENS;

export function estimateTokens(messages: AgentMessage[]): number {
  let images = 0;
  const json = JSON.stringify(messages, (key, value: unknown) => {
    if (key === "type" && value === "image") images += 1;
    return key === "data" || key === "signature" ? undefined : value;
  });
  return Math.ceil(Buffer.byteLength(json, "utf8") / 3) + images * IMAGE_TOKENS;
}

export const initialAskState = ({
  useScreenCapture,
}: Pick<AskState, "useScreenCapture">): AskState => ({
  thread: [],
  showTextInput: true,
  useScreenCapture,
});

const CANCELLED: Outcome = {
  success: false,
  error: "The answer was stopped.",
};

const PAUSED_WITHOUT_PROGRESS: AgentFailure = {
  code: "bad_response",
  message: "The answer paused without going on.",
};

const dateLine = (): string =>
  `Current Date: ${new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })}`;

type OpenChat = {
  uid: string;
  chat: AskChat;
  ai: AiChoice;
  presetId: string;
  role: string | null;
  containerId: string | null;
  heard: { listenSessionId: SessionId | null; lines: number };
  tools: ConversationTools;
};

type Question = {
  userPrompt: string;
  useScreenCapture: boolean;
  manual: boolean;
};

function hasContent({ answer }: { answer: AskAnswer | undefined }): boolean {
  switch (answer?.kind) {
    case undefined:
      return false;
    case "waiting":
    case "streaming":
      return true;
    case "done":
    case "interrupted":
    case "failed":
      return answer.text !== "";
  }
}

function interrupted({ answer }: { answer: AskAnswer }): AskAnswer {
  switch (answer.kind) {
    case "waiting":
      return { kind: "interrupted", text: "", citations: [] };
    case "streaming":
      return {
        kind: "interrupted",
        text: answer.text,
        citations: answer.citations,
      };
    case "done":
    case "interrupted":
    case "failed":
      return answer;
  }
}

const WebCitationSchema = z.object({
  url: CitationSchema.shape.url,
  title: z.string().nullish(),
});

function citationsOf(content: AgentContentBlock[]): Citation[] {
  return content.flatMap((block) =>
    block.type === "text" && Array.isArray(block.citations)
      ? block.citations.flatMap((raw: unknown) => {
          const parsed = WebCitationSchema.safeParse(raw);
          if (!parsed.success) return [];
          const { url, title } = parsed.data;
          return [{ url, title: title || new URL(url).hostname }];
        })
      : [],
  );
}

const withCitations = ({
  citations,
  content,
}: {
  citations: Citation[];
  content: AgentContentBlock[];
}): Citation[] => {
  const added = citationsOf(content).filter(
    (citation, index, all) =>
      !citations.some(({ url }) => url === citation.url) &&
      all.findIndex(({ url }) => url === citation.url) === index,
  );
  return added.length === 0 ? citations : [...citations, ...added];
};

export function createAskService({
  repositories,
  agent,
  aiSettings,
  windows,
  currentUser,
  listenHistory,
  captureScreen,
}: AskServiceDependencies) {
  let state = initialAskState({ useScreenCapture: true });
  let live: { controller: AbortController; turnId: number } | null = null;
  let open: OpenChat | null = null;
  let nextTurnId = 1;

  const broadcastState = () =>
    windows.send({ window: "ask", channel: "ask:state-update", args: [state] });

  const latestAnswer = () => state.thread.at(-1)?.answer;

  const changeTurn = ({
    id,
    change,
  }: {
    id: number;
    change: (turn: AskTurn) => AskTurn;
  }) => {
    if (!state.thread.some((turn) => turn.id === id)) return;
    state = {
      ...state,
      thread: state.thread.map((turn) =>
        turn.id === id ? change(turn) : turn,
      ),
    };
    broadcastState();
  };

  const setAnswer = ({ id, answer }: { id: number; answer: AskAnswer }) =>
    changeTurn({ id, change: (turn) => ({ ...turn, answer }) });

  const stopLiveTurn = ({ reason }: { reason: string }) => {
    if (live === null) return;
    const { controller, turnId } = live;
    live = null;
    controller.abort(reason);
    changeTurn({
      id: turnId,
      change: (turn) => ({ ...turn, answer: interrupted(turn) }),
    });
  };

  function interruptStream() {
    if (state.thread.length === 0) return;
    log.info("User interrupted the stream");
    stopLiveTurn({ reason: "User interrupted" });
    state = { ...state, showTextInput: true };
    broadcastState();
  }

  function setUseScreenCapture({
    useScreenCapture,
  }: Pick<AskState, "useScreenCapture">) {
    state = { ...state, useScreenCapture };
  }

  function newChat() {
    if (live !== null) {
      live.controller.abort("New chat");
      live = null;
    }
    if (open !== null) log.info({ chatId: open.chat.id }, "Ask chat ended");
    open = null;
    state = initialAskState({ useScreenCapture: state.useScreenCapture });
    broadcastState();
  }

  async function toggleAskWindow({
    fromShortcut = false,
  }: { fromShortcut?: boolean } = {}): Promise<void> {
    const askVisible = windows.isVisible({ window: "ask" });

    if (fromShortcut && state.showTextInput && askVisible) {
      await ask({
        userPrompt: "Assist me",
        useScreenCapture: state.useScreenCapture,
        manual: false,
      });
      return;
    }

    if (askVisible && hasContent({ answer: latestAnswer() })) {
      state = { ...state, showTextInput: !state.showTextInput };
      broadcastState();
      return;
    }
    if (askVisible) {
      windows.setVisibility({ window: "ask", visible: false });
    } else {
      log.info("Showing hidden Ask window");
      windows.setVisibility({ window: "ask", visible: true });
      state = { ...state, showTextInput: true };
      broadcastState();
    }
  }

  async function closeAskWindow(): Promise<{ success: true }> {
    newChat();
    windows.setVisibility({ window: "ask", visible: false });
    return { success: true };
  }

  function closeIfEmpty() {
    if (!hasContent({ answer: latestAnswer() })) void closeAskWindow();
  }

  async function openChat({
    title,
    presetId,
    role,
  }: {
    title: string;
    presetId: string;
    role: string | null;
  }): Promise<
    | { kind: "opened"; chat: OpenChat }
    | { kind: "failed"; failure: AgentFailure }
  > {
    const loaded = await aiSettings.get();
    if (loaded.kind === "failed") return loaded;
    const uid = userIdOf(currentUser());
    if (uid === null) {
      return {
        kind: "failed",
        failure: { code: "signed_out", message: "Sign in to use Whisper." },
      };
    }
    const ai = loaded.settings.ask;
    const meetingSessionId = listenHistory.getCurrentSessionData().sessionId;
    const sessionId =
      meetingSessionId ??
      repositories.session.create({ userId: uid, type: "ask" });
    if (sessionId === null) {
      return {
        kind: "failed",
        failure: {
          code: "rejected",
          message: "Whisper could not save this question.",
        },
      };
    }
    if (meetingSessionId === null && title !== "")
      repositories.session.updateTitle({ id: sessionId, title });
    const chat = repositories.askChats.start({
      sessionId,
      model: ai.model,
      effort: ai.effort,
      promptVersion: PROMPT_VERSION_OF.ask,
    });
    log.info(
      {
        chatId: chat.id,
        sessionId,
        model: ai.model,
        effort: ai.effort,
        presetId,
      },
      "Ask chat started",
    );
    return {
      kind: "opened",
      chat: {
        uid,
        chat,
        ai,
        presetId,
        role,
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

  function unheardLines(chat: OpenChat): {
    listenSessionId: SessionId | null;
    lines: string[];
    total: number;
  } {
    const { sessionId, conversationHistory } =
      listenHistory.getCurrentSessionData();
    const from =
      sessionId === chat.heard.listenSessionId &&
      conversationHistory.length >= chat.heard.lines
        ? chat.heard.lines
        : 0;
    return {
      listenSessionId: sessionId,
      lines: conversationHistory.slice(from),
      total: conversationHistory.length,
    };
  }

  async function ask({
    userPrompt,
    useScreenCapture,
    manual,
  }: Question): Promise<Outcome> {
    const parsed = parsePrompt({ prompt: userPrompt });
    const question = parsed.query || "Help me";

    stopLiveTurn({ reason: "New request received." });
    const turnId = nextTurnId++;
    const controller = new AbortController();
    live = { controller, turnId };
    const { signal } = controller;
    const isLive = () => live?.turnId === turnId;

    windows.setVisibility({ window: "ask", visible: true });
    state = {
      ...state,
      showTextInput: false,
      thread: [
        ...state.thread,
        { id: turnId, question, answer: { kind: "waiting" } },
      ],
    };
    broadcastState();

    let text = "";
    let citations: Citation[] = [];
    let activity: AskActivity | null = null;

    const fail = (failure: AgentFailure): Outcome => {
      if (failure.code === "model_not_allowed" && open !== null) {
        log.info({ chatId: open.chat.id }, "Ask chat ended: model not allowed");
        open = null;
      }
      if (!isLive()) return CANCELLED;
      live = null;
      log.warn({ chatId: open?.chat.id, code: failure.code }, "Ask failed");
      state = { ...state, showTextInput: true };
      setAnswer({
        id: turnId,
        answer: {
          kind: "failed",
          text,
          citations,
          code: failure.code,
          error: failure.message,
        },
      });
      return { success: false, error: failure.message };
    };

    const intent = parsed.intent || intentFromText({ prompt: question }).mode;
    const context = listenHistory.getAnalysisContext();
    const routed = resolveProfileForIntent({
      intent,
      presetId: context.selectedPresetId || null,
    });

    if (open !== null && open.uid !== userIdOf(currentUser())) {
      log.info({ chatId: open.chat.id }, "Ask chat ended: another user");
      open = null;
    }
    let chat = open;
    if (chat === null) {
      const presetId = manual ? "whisper" : routed.profileToUse;
      const opened = await openChat({
        title: deriveTitleFromPrompt({ prompt: parsed.query }),
        presetId,
        role:
          routed.shouldIncludeRole &&
          context.roleText !== "" &&
          presetId !== "whisper"
            ? context.roleText
            : null,
      });
      if (opened.kind === "failed") return fail(opened.failure);
      if (!isLive()) return CANCELLED;
      chat = opened.chat;
      open = chat;
    }
    const { id: chatId, sessionId } = chat.chat;

    repositories.conversations.record.askTurn({
      sessionId,
      role: "user",
      content: question.trim(),
    });

    const isAssistMe = question.trim().toLowerCase() === "assist me";
    let screenshot: string | null = null;
    if (useScreenCapture && (manual || isAssistMe)) {
      const captured = await captureScreen();
      screenshot = captured.success ? captured.base64 : null;
      if (!isLive()) return CANCELLED;
    }
    if (screenshot !== null) {
      windows.send({
        window: "ask",
        channel: "ask:screenshot",
        args: [
          { turnId, screenshot: { base64: screenshot, timestamp: Date.now() } },
        ],
      });
    }

    if (!windows.isOpen({ window: "ask" })) {
      log.error({ chatId }, "Ask window is not available for the answer");
      if (isLive()) live = null;
      return { success: false, error: "Ask window is not available." };
    }

    const requestOf = ({
      messages,
      compact,
    }: {
      messages: AgentMessage[];
      compact: boolean;
    }): AgentRequest => ({
      conversationId: chatId,
      kind: "ask",
      presetId: chat.presetId,
      role: chat.role,
      model: chat.ai.model,
      effort: chat.ai.effort,
      promptVersion: PROMPT_VERSION_OF.ask,
      messages,
      containerId: chat.containerId,
      ...(compact ? { compact: true } : {}),
    });

    const compactChat = async (): Promise<
      | { kind: "compacted" }
      | { kind: "no_summary" }
      | { kind: "failed"; failure: AgentFailure }
      | { kind: "aborted" }
    > => {
      const history = repositories.askChats.toSend(chatId);
      log.info({ chatId, messages: history.length }, "Compacting Ask chat");
      const compacted = await agent.call({
        request: requestOf({ messages: history, compact: true }),
        signal,
      });
      switch (compacted.kind) {
        case "aborted":
        case "failed":
          return compacted;
        case "tool_call":
        case "done":
          chat.containerId = compacted.containerId;
          if (
            !compacted.assistantContent.some(
              ({ type }) => type === "compaction",
            )
          ) {
            log.warn({ chatId }, "Compaction returned no summary");
            return { kind: "no_summary" };
          }
          repositories.askChats.append({
            chatId,
            message: { role: "assistant", content: compacted.assistantContent },
          });
          return { kind: "compacted" };
        default: {
          const _exhaustive: never = compacted;
          return _exhaustive;
        }
      }
    };

    const history = repositories.askChats.toSend(chatId);
    if (history.length > 0 && estimateTokens(history) > compactAt(chat.ai)) {
      const compacted = await compactChat();
      if (compacted.kind === "aborted") return CANCELLED;
      if (compacted.kind === "failed") return fail(compacted.failure);
    }

    const unheard = routed.useConversationContext ? unheardLines(chat) : null;
    const transcript =
      unheard !== null && unheard.lines.length > 0
        ? `<transcription>\n${unheard.lines.join("\n")}\n</transcription>`
        : null;
    if (unheard !== null && transcript !== null)
      chat.heard = {
        listenSessionId: unheard.listenSessionId,
        lines: unheard.total,
      };
    const questionMessage: AgentMessage = {
      role: "user",
      content: [
        ...(screenshot === null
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
            ]),
        {
          type: "text",
          text: [dateLine(), transcript, question.trim()]
            .filter((part) => part !== null)
            .join("\n\n"),
        },
      ],
    };
    repositories.askChats.append({ chatId, message: questionMessage });
    log.info(
      {
        chatId,
        screenshot: screenshot !== null,
        transcriptLines: transcript === null ? 0 : (unheard?.lines.length ?? 0),
      },
      "Ask question sent",
    );

    const show = () => {
      if (isLive())
        setAnswer({
          id: turnId,
          answer: { kind: "streaming", text, citations, activity },
        });
    };
    let roundText = "";
    const onEvent = (event: AgentProgress) => {
      switch (event.event) {
        case "text":
          if (roundText === "" && text !== "") text += "\n\n";
          roundText += event.data.delta;
          text += event.data.delta;
          activity = null;
          break;
        case "thinking":
          activity = { kind: "thinking" };
          break;
        case "server_tool":
          activity = { kind: event.data.name };
          break;
        default: {
          const _exhaustive: never = event;
          return _exhaustive;
        }
      }
      show();
    };

    const keepPartialRound = () => {
      if (roundText !== "")
        repositories.askChats.append({
          chatId,
          message: {
            role: "assistant",
            content: [{ type: "text", text: roundText }],
          },
        });
    };
    const saveAnswer = () => {
      if (text !== "")
        repositories.conversations.record.askTurn({
          sessionId,
          role: "assistant",
          content: text,
        });
    };

    show();
    let retriedAfterCompaction = false;
    while (true) {
      roundText = "";
      const result = await agent.call({
        request: requestOf({
          messages: repositories.askChats.toSend(chatId),
          compact: false,
        }),
        signal,
        onEvent,
      });
      switch (result.kind) {
        case "aborted":
          saveAnswer();
          log.info({ chatId }, "Ask answer stopped");
          return { success: true };
        case "failed": {
          if (
            result.failure.code === "context_full" &&
            !retriedAfterCompaction &&
            text === ""
          ) {
            retriedAfterCompaction = true;
            const compacted = await compactChat();
            if (compacted.kind === "aborted") {
              saveAnswer();
              return { success: true };
            }
            if (compacted.kind === "compacted") {
              repositories.askChats.append({
                chatId,
                message: questionMessage,
              });
              log.info({ chatId }, "Ask retried after compaction");
              break;
            }
            saveAnswer();
            return fail(
              compacted.kind === "failed" ? compacted.failure : result.failure,
            );
          }
          if (isLive()) keepPartialRound();
          saveAnswer();
          return fail(result.failure);
        }
        case "tool_call": {
          chat.containerId = result.containerId;
          citations = withCitations({
            citations,
            content: result.assistantContent,
          });
          const results = result.calls.map((call) => {
            const outcome = chat.tools.run({
              name: call.name,
              input: call.input,
              currentChatId: chatId,
            });
            return {
              type: "tool_result",
              tool_use_id: call.id,
              content: outcome.content,
              is_error: outcome.isError,
            };
          });
          repositories.askChats.append({
            chatId,
            message: { role: "assistant", content: result.assistantContent },
          });
          repositories.askChats.append({
            chatId,
            message: { role: "user", content: results },
          });
          const last = result.calls.at(-1);
          activity =
            last?.name === "read_conversation"
              ? {
                  kind: "reading_conversation",
                  title: chat.tools.titleOf(last.input),
                }
              : { kind: "searching_conversations" };
          log.info(
            { chatId, tools: result.calls.map(({ name }) => name) },
            "Ask tools ran",
          );
          show();
          break;
        }
        case "done":
          chat.containerId = result.containerId;
          citations = withCitations({
            citations,
            content: result.assistantContent,
          });
          if (result.assistantContent.length > 0)
            repositories.askChats.append({
              chatId,
              message: { role: "assistant", content: result.assistantContent },
            });
          if (result.stopReason === "pause_turn") {
            if (result.assistantContent.length === 0) {
              saveAnswer();
              return fail(PAUSED_WITHOUT_PROGRESS);
            }
            show();
            break;
          }
          saveAnswer();
          if (isLive()) {
            live = null;
            setAnswer({
              id: turnId,
              answer: { kind: "done", text, citations },
            });
          }
          log.info({ chatId, stopReason: result.stopReason }, "Ask answered");
          return { success: true };
        default: {
          const _exhaustive: never = result;
          return _exhaustive;
        }
      }
    }
  }

  return {
    getState: (): Readonly<AskState> => state,
    setUseScreenCapture,
    toggleAskWindow,
    closeAskWindow,
    closeIfEmpty,
    interruptStream,
    newChat,

    askFromAskWindow: ({
      userPrompt,
      useScreenCapture,
    }: {
      userPrompt: string;
      useScreenCapture: boolean;
    }) => ask({ userPrompt, useScreenCapture, manual: true }),

    askFromSummary: ({ userPrompt }: { userPrompt: string }) =>
      ask({ userPrompt, useScreenCapture: true, manual: false }),
  };
}
