import { z } from "zod";
import type { LlmClient, LlmPayload } from "@/main/llm/llm-client";
import { sseData } from "@/main/llm/sse-data";
import type { ListenService } from "@/main/listen/listen-service";
import type { Windows } from "@/main/window/window-manager";
import type { Repositories } from "@/main/db/create-repositories";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { SessionId } from "@/shared/session-id";
import type { Outcome } from "@/shared/ipc-types";
import {
  CitationSchema,
  type AskAnswer,
  type AskState,
  type AskTurn,
  type Citation,
} from "@/shared/ask-thread";
import {
  deriveTitleFromPrompt,
  expandInsightRequest,
  parsePrompt,
  resolveProfileForIntent,
} from "./ask-routing";
import type { ScreenshotResult } from "./screen-capture";

const log = logger.child({ module: "AskService" });

export type AskServiceDependencies = {
  repositories: Pick<Repositories, "session" | "conversations">;
  llm: Pick<LlmClient, "stream">;
  windows: Pick<
    Windows,
    "send" | "broadcast" | "isOpen" | "isVisible" | "setVisibility"
  >;
  currentUser: ReadCurrentUser;
  listenHistory: Pick<
    ListenService,
    "getConversationHistory" | "getCurrentSessionData" | "getAnalysisContext"
  >;
  captureScreen: () => Promise<ScreenshotResult>;
};

export type AskService = ReturnType<typeof createAskService>;

const StreamEventSchema = z.object({
  status: z.string().optional(),
  query: z.string().optional().catch(undefined),
  citations: z.array(z.unknown()).optional(),
  choices: z
    .array(
      z.object({
        delta: z.object({ content: z.string().nullish() }).nullish(),
      }),
    )
    .optional(),
});
type StreamEvent = z.infer<typeof StreamEventSchema>;

const EMPTY_HISTORY_MARKER = "No conversation history available.";

export const initialAskState = ({
  useScreenCapture,
}: Pick<AskState, "useScreenCapture">): AskState => ({
  thread: [],
  showTextInput: true,
  useScreenCapture,
});

type Question = {
  userPrompt: string;
  useScreenCapture: boolean;
  webSearchEnabled: boolean;
  manual: boolean;
};

type Request = {
  profile: string;
  text: string;
  context: { transcript: string; previousItems: string[] } | null;
  forceSearch: boolean;
  role: string | null;
};

function buildPayload({
  request: { profile, text, context, forceSearch, role },
  screenshotBase64,
}: {
  request: Request;
  screenshotBase64: string | null;
}): LlmPayload {
  return {
    profile,
    userContent:
      screenshotBase64 === null
        ? text
        : [
            { type: "text", text },
            {
              type: "image_url",
              image_url: { url: `data:image/jpeg;base64,${screenshotBase64}` },
            },
          ],
    context,
    ...(forceSearch ? { forceSearch: true } : {}),
    ...(role === null ? {} : { role }),
  };
}

function parseEvent(data: string): StreamEvent | null {
  let raw: unknown;
  try {
    raw = JSON.parse(data);
  } catch {
    return null;
  }
  const parsed = StreamEventSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function parseCitations(citations: unknown[]): Citation[] {
  return citations.flatMap((citation) => {
    const parsed = CitationSchema.safeParse(citation);
    return parsed.success ? [parsed.data] : [];
  });
}

function readerOf(response: Response): ReadableStreamDefaultReader<Uint8Array> {
  if (!response.body) {
    throw new Error("LLM response has no body");
  }
  return response.body.getReader();
}

function formatConversationForPrompt(conversationTexts: string[]): string {
  return conversationTexts.length === 0
    ? EMPTY_HISTORY_MARKER
    : conversationTexts.join("\n");
}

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

export function createAskService({
  repositories,
  llm,
  windows,
  currentUser,
  listenHistory,
  captureScreen,
}: AskServiceDependencies) {
  let state = initialAskState({ useScreenCapture: true });
  let live: { controller: AbortController; turnId: number } | null = null;
  let nextTurnId = 1;

  const broadcastState = () =>
    windows.send({ window: "ask", channel: "ask:stateUpdate", args: [state] });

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

  function broadcastQuotaUpdateFromResponse(response: Response) {
    try {
      const headers = response.headers;
      const limitHeader = headers.get("x-ratelimit-limit");
      const usedHeader = headers.get("x-ratelimit-used");
      const remainingHeader = headers.get("x-ratelimit-remaining");

      const limit = Number.isFinite(Number(limitHeader))
        ? Number(limitHeader)
        : undefined;
      const used = Number.isFinite(Number(usedHeader))
        ? Number(usedHeader)
        : undefined;
      const remaining = Number.isFinite(Number(remainingHeader))
        ? Number(remainingHeader)
        : undefined;

      if (
        typeof limit === "undefined" &&
        typeof used === "undefined" &&
        typeof remaining === "undefined"
      )
        return;

      windows.broadcast({
        channel: "quota:update",
        args: [{ limit, used, remaining }],
      });
    } catch (e) {
      log.warn({ err: e }, "Failed to broadcast quota headers");
    }
  }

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

  async function toggleAskButton({
    fromShortcut = false,
  }: { fromShortcut?: boolean } = {}): Promise<void> {
    const askVisible = windows.isVisible({ window: "ask" });

    if (fromShortcut && state.showTextInput && askVisible) {
      await ask({
        userPrompt: "Assist me",
        useScreenCapture: state.useScreenCapture,
        webSearchEnabled: false,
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
    if (live !== null) {
      live.controller.abort("Window closed by user");
      live = null;
    }

    state = initialAskState({ useScreenCapture: state.useScreenCapture });
    broadcastState();

    windows.setVisibility({ window: "ask", visible: false });

    return { success: true };
  }

  function closeIfEmpty() {
    if (!hasContent({ answer: latestAnswer() })) void closeAskWindow();
  }

  async function ask({
    userPrompt: rawPrompt,
    useScreenCapture,
    webSearchEnabled,
    manual,
  }: Question): Promise<Outcome> {
    const conversationHistoryRaw = listenHistory.getConversationHistory();

    const parsed = parsePrompt({ prompt: rawPrompt });
    let actualPrompt = parsed.query;
    const searchForce = webSearchEnabled || parsed.forceSearch;

    const originalPrompt = actualPrompt;
    if (!actualPrompt) {
      actualPrompt = "Help me";
    }

    stopLiveTurn({ reason: "New request received." });
    const turnId = nextTurnId++;
    const controller = new AbortController();
    live = { controller, turnId };
    const { signal } = controller;

    windows.setVisibility({ window: "ask", visible: true });
    state = {
      ...state,
      showTextInput: false,
      thread: [
        ...state.thread,
        {
          id: turnId,
          question: actualPrompt,
          answer: { kind: "waiting" },
        },
      ],
    };
    broadcastState();

    let sessionId: SessionId | null = null;

    try {
      log.info(
        {
          promptPreview: actualPrompt.substring(0, 50),
          historyItems: conversationHistoryRaw.length,
        },
        "Processing message",
      );

      const isInMeeting = Boolean(
        listenHistory.getCurrentSessionData().sessionId,
      );
      const analysisContext = listenHistory.getAnalysisContext();
      const userId = userIdOf(currentUser());

      if (isInMeeting) {
        sessionId = repositories.session.getOrCreateActive({
          userId,
          requestedType: "listen",
        });
        log.info({ sessionId }, "Using meeting session for ask question");
      } else {
        sessionId = repositories.session.create({ userId, type: "ask" });
        log.info({ sessionId }, "Created new question session");
        const derived = deriveTitleFromPrompt({ prompt: originalPrompt });
        if (derived && sessionId) {
          try {
            repositories.session.updateTitle({ id: sessionId, title: derived });
            log.info({ sessionId, title: derived }, "Titled question session");
          } catch (e) {
            log.warn(
              { err: e, sessionId },
              "Failed to update session title for ask session",
            );
          }
        }
      }
      if (!sessionId) throw new Error("No session to save the question in");
      repositories.conversations.record.askTurn({
        sessionId,
        role: "user",
        content: actualPrompt.trim(),
      });
      log.info({ sessionId }, "Saved user prompt");

      const isAssistMe = actualPrompt.trim().toLowerCase() === "assist me";
      const shouldCaptureScreenshot =
        useScreenCapture && (manual || isAssistMe);
      let screenshotBase64: string | null = null;
      if (shouldCaptureScreenshot) {
        const screenshotResult = await captureScreen();
        screenshotBase64 = screenshotResult.success
          ? screenshotResult.base64
          : null;
      }
      if (screenshotBase64 !== null) {
        windows.send({
          window: "ask",
          channel: "ask:screenshot",
          args: [
            {
              turnId,
              screenshot: { base64: screenshotBase64, timestamp: Date.now() },
            },
          ],
        });
        log.info(
          {
            b64Len: screenshotBase64.length,
            head: screenshotBase64.slice(0, 32),
          },
          "Screenshot present",
        );
      }

      const conversationHistory = formatConversationForPrompt(
        conversationHistoryRaw,
      );
      log.info(
        {
          clickLen: actualPrompt.trim().length,
          historyChars: conversationHistory.length,
          screenshot: screenshotBase64 ? 1 : 0,
        },
        "What the LLM sees",
      );
      const expansion = expandInsightRequest({ prompt: actualPrompt });
      log.info({ mode: expansion.mode }, "Expanded intent (heuristic)");

      const explicitIntent = parsed.intent || expansion.mode;
      const activePreset = analysisContext.selectedPresetId || null;

      log.info({ intent: explicitIntent, preset: activePreset }, "Routing");

      const resolved = resolveProfileForIntent({
        intent: explicitIntent,
        presetId: activePreset,
      });
      const { useConversationContext, shouldIncludeRole } = resolved;
      const profile = manual ? "whisper" : resolved.profileToUse;
      if (manual)
        log.info("Manual Ask detected, forcing default profile: whisper");

      const roleContext = analysisContext.roleText;
      const includeRole =
        shouldIncludeRole && roleContext !== "" && profile !== "whisper";
      log.info(
        {
          intent: explicitIntent,
          roleChars: roleContext.length,
          includeRole,
          forceSearch: searchForce,
        },
        "Request options",
      );

      const request: Request = {
        profile,
        text: actualPrompt.trim(),
        context: useConversationContext
          ? { transcript: conversationHistory, previousItems: [] }
          : null,
        forceSearch: searchForce,
        role: includeRole ? roleContext : null,
      };

      log.info(
        {
          profile,
          hasImage: screenshotBase64 !== null,
          hasContext: request.context !== null,
          hasRole: request.role !== null,
        },
        "Sending request to LLM",
      );

      try {
        const streamed = await streamAnswer({
          payload: buildPayload({ request, screenshotBase64 }),
          turnId,
          sessionId,
          signal,
        });
        if (streamed.kind === "noWindow")
          return { success: false, error: streamed.error };
        log.info(
          { screenshot: screenshotBase64 !== null },
          "LLM stream finished",
        );
        return { success: true };
      } catch (multimodalError) {
        if (screenshotBase64 === null || signal.aborted) throw multimodalError;

        log.info(
          { reason: errorMessage(multimodalError) },
          "Multimodal request failed, retrying with text-only",
        );

        const streamed = await streamAnswer({
          payload: buildPayload({ request, screenshotBase64: null }),
          turnId,
          sessionId,
          signal,
        });
        if (streamed.kind === "noWindow")
          return { success: false, error: streamed.error };
        log.info("LLM stream finished (fallback)");
        return { success: true };
      }
    } catch (error) {
      const message = errorMessage(error);
      if (signal.aborted) {
        log.info({ reason: signal.reason, sessionId }, "Request was cancelled");
        return { success: false, error: message };
      }
      log.error({ err: error, sessionId }, "Error during message processing");
      if (live?.turnId === turnId) live = null;
      state = { ...state, showTextInput: true };
      setAnswer({
        id: turnId,
        answer: {
          kind: "failed",
          text: "",
          citations: [],
          error: message || "Unknown error occurred",
        },
      });
      return { success: false, error: message };
    }
  }

  async function streamAnswer({
    payload,
    turnId,
    sessionId,
    signal,
  }: {
    payload: LlmPayload;
    turnId: number;
    sessionId: SessionId | null;
    signal: AbortSignal;
  }): Promise<{ kind: "streamed" } | { kind: "noWindow"; error: string }> {
    const response = await llm.stream({ payload, signal });

    broadcastQuotaUpdateFromResponse(response);
    log.info("LLM responded, starting to process stream");

    if (!windows.isOpen({ window: "ask" })) {
      log.error("Ask window is not available to send stream to");
      void response.body?.getReader().cancel();
      return { kind: "noWindow", error: "Ask window is not available." };
    }

    const reader = readerOf(response);
    signal.addEventListener("abort", () => {
      log.info({ reason: signal.reason }, "Aborting stream reader");
      reader
        .cancel(signal.reason)
        .catch((err) =>
          log.debug({ err }, "Stream reader was already cancelled"),
        );
    });

    await processStream({ reader, turnId, sessionId, signal });
    return { kind: "streamed" };
  }

  async function processStream({
    reader,
    turnId,
    sessionId,
    signal,
  }: {
    reader: ReadableStreamDefaultReader<Uint8Array>;
    turnId: number;
    sessionId: SessionId | null;
    signal: AbortSignal;
  }): Promise<void> {
    let answer: Extract<AskAnswer, { kind: "streaming" }> = {
      kind: "streaming",
      text: "",
      citations: [],
      searching: false,
      searchQueries: [],
    };
    let tokenCount = 0;
    const show = () => {
      if (!signal.aborted) setAnswer({ id: turnId, answer });
    };

    try {
      show();
      log.info("Starting to process LLM response stream");

      for await (const data of sseData(reader)) {
        if (data === "[DONE]") {
          log.info("LLM stream completed with [DONE] signal");
          break;
        }
        const event = parseEvent(data);
        if (event === null) continue;

        if (event.status === "searching") {
          const query = event.query?.trim() ?? "";
          answer = {
            ...answer,
            searching: true,
            searchQueries:
              query === "" || answer.searchQueries.includes(query)
                ? answer.searchQueries
                : [...answer.searchQueries, query],
          };
          show();
          continue;
        }

        if (event.citations) {
          answer = {
            ...answer,
            citations: parseCitations(event.citations),
            searching: false,
          };
          show();
          continue;
        }

        const token = event.choices?.[0]?.delta?.content || "";
        if (token) {
          tokenCount++;
          answer = { ...answer, text: answer.text + token, searching: false };
          show();
        }
      }

      log.info(
        { tokenCount, responseChars: answer.text.length },
        "Stream processing completed",
      );
      if (!signal.aborted) {
        if (live?.turnId === turnId) live = null;
        setAnswer({
          id: turnId,
          answer: {
            kind: "done",
            text: answer.text,
            citations: answer.citations,
          },
        });
      }
    } catch (streamError) {
      if (signal.aborted) {
        log.info(
          { reason: signal.reason },
          "Stream reading was intentionally cancelled",
        );
      } else {
        log.error(
          { err: streamError, sessionId },
          "Error while processing stream",
        );
        if (live?.turnId === turnId) live = null;
        state = { ...state, showTextInput: true };
        setAnswer({
          id: turnId,
          answer: {
            kind: "failed",
            text: answer.text,
            citations: answer.citations,
            error: errorMessage(streamError),
          },
        });
      }
    } finally {
      if (answer.text && sessionId) {
        try {
          repositories.conversations.record.askTurn({
            sessionId,
            role: "assistant",
            content: answer.text,
          });
          log.info(
            { sessionId },
            "Saved partial or full assistant response after stream ended",
          );
        } catch (dbError) {
          log.error(
            { err: dbError, sessionId },
            "Failed to save assistant response after stream ended",
          );
        }
      }
    }
  }

  return {
    getState: (): Readonly<AskState> => state,
    setUseScreenCapture,
    toggleAskButton,
    closeAskWindow,
    closeIfEmpty,
    interruptStream,

    sendMessageManual: ({
      userPrompt,
      useScreenCapture,
      webSearchEnabled,
    }: {
      userPrompt: string;
      useScreenCapture: boolean;
      webSearchEnabled: boolean;
    }) => ask({ userPrompt, useScreenCapture, webSearchEnabled, manual: true }),

    sendMessage: ({ userPrompt }: { userPrompt: string }) =>
      ask({
        userPrompt,
        useScreenCapture: true,
        webSearchEnabled: false,
        manual: false,
      }),
  };
}
