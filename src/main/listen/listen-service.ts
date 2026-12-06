import type {
  AudioStreams,
  AudioStreamsEvents,
  StartResult,
  TranscriptEvent,
} from "./stt/audio-streams";
import type {
  AnalysisContext,
  InsightsService,
} from "./summary/insights-service";
import { createSessionSummary } from "./summary/session-summary";
import { productionSttTiming } from "./stt/stt-timing";
import {
  sessionIdOf,
  step,
  type ListenAction,
  type ListenEffect,
  type ListenEvent,
  type ListenSession,
  type StrandedSession,
} from "./listen-session";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type { Repositories } from "@/main/db/create-repositories";
import type { Speaker } from "@/main/db/conversations";
import type { SessionRow } from "@/main/db/repositories/session";
import type { AudioStream } from "@/shared/audio-stream";
import type { LlmClient } from "@/main/llm/llm-client";
import type { Presets } from "@/main/presets/presets";
import type { Windows } from "@/main/window/window-manager";
import { logger } from "@/main/logger/logger";
import type {
  EventArgs,
  EventChannel,
  RecoveryAction,
} from "@/shared/ipc-channels";
import type { ListenResult, StrandedSessionInfo } from "@/shared/ipc-types";
import { errorMessage } from "@/main/logger/errors";
import type { SessionId } from "@/shared/session-id";

export type { StrandedSession } from "./listen-session";

const log = logger.child({ module: "ListenService" });

const STT_MAX_RETRY = 10;
const STT_RETRY_DELAY_MS = 300;
const QUIT_WAIT_MS = productionSttTiming.finishTimeoutMs;

type AudioContent = { data: string; mimeType?: string | undefined };

type LeaseOutcome = Extract<
  ListenEvent,
  { kind: "leaseStarted" | "leaseRefused" | "cancelled" | "quotaExceeded" }
>;

const startRefusal = (
  result: Exclude<StartResult, { kind: "started" | "cancelled" }>,
) => {
  switch (result.kind) {
    case "quotaExceeded":
      return `STT audio quota exceeded until ${result.resetAt}`;
    case "leaseLimit":
      return "STT lease refused: too many open leases";
    case "signedOut":
      return "STT lease refused: missing or expired session";
    case "failed":
      return `STT lease failed: ${result.reason}`;
  }
};

export type ListenServiceDependencies = {
  createAudioStreams: (events: AudioStreamsEvents) => AudioStreams;
  insightsService: InsightsService;
  repositories: {
    session: Pick<
      Repositories["session"],
      | "findLatestUnfinishedListen"
      | "getOrCreateActive"
      | "create"
      | "touch"
      | "end"
      | "updateTitle"
    >;
    conversations: Pick<Repositories["conversations"], "record" | "of">;
  };
  presets: Pick<Presets, "selected">;
  llm: Pick<LlmClient, "chat">;
  windows: Pick<Windows, "send" | "setVisibility" | "isOpen">;
  currentUser: ReadCurrentUser;
};

export type ListenService = ReturnType<typeof createListenService>;

const speakerOf: Record<AudioStream, Speaker> = { me: "Me", them: "Them" };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createListenService({
  createAudioStreams,
  insightsService,
  repositories,
  presets,
  llm,
  windows,
  currentUser,
}: ListenServiceDependencies) {
  let session: ListenSession = { kind: "idle" };
  const currentSessionId = () => sessionIdOf(session);
  const sessionSummary = createSessionSummary({ llm, repositories });
  const inFlight = new Set<Promise<void>>();
  const finalizing = new Set<SessionId>();
  const track = (work: Promise<void>): Promise<void> => {
    const forget = () => inFlight.delete(work);
    inFlight.add(work);
    work.then(forget, forget);
    return work;
  };

  const sendToListen = <C extends EventChannel>({
    channel,
    args,
  }: {
    channel: C;
    args: EventArgs[C];
  }): void => {
    windows.send({ window: "listen", channel, args });
  };

  async function findStrandedSession(): Promise<StrandedSession | null> {
    try {
      const uid = userIdOf(currentUser());
      if (!uid) {
        log.info("Recovery: no user, skipping check");
        return null;
      }

      const found = repositories.session.findLatestUnfinishedListen({
        userId: uid,
      });
      if (!found) {
        log.info("Recovery: no unfinished sessions");
        return null;
      }

      const transcripts = repositories.conversations.of(found.id).transcripts();
      if (transcripts.length === 0) {
        log.info(
          { sessionId: found.id },
          "Recovery: session found but no transcripts",
        );
        return null;
      }

      const insights = repositories.conversations.of(found.id).insights();

      log.info(
        {
          sessionId: found.id,
          transcripts: transcripts.length,
          insightRounds: insights.length,
        },
        "Recovery: found stranded session",
      );
      return { session: found, transcripts, insights };
    } catch (err) {
      log.error({ err }, "Recovery: failed to look for a stranded session");
      return null;
    }
  }

  function notifyHeaderOfStrandedSession(stranded: SessionRow): void {
    windows.send({
      window: "header",
      channel: "listen:stranded-session-detected",
      args: [
        {
          id: stranded.id,
          title: stranded.title || "Untitled Session",
          started_at: stranded.started_at,
        },
      ],
    });
  }

  async function handleTranscriptionComplete({
    speaker,
    text,
  }: {
    speaker: Speaker;
    text: string;
  }): Promise<void> {
    const trimmedText = text.trim();
    const sessionId = currentSessionId();
    if (trimmedText.length < 3) {
      log.info(
        { sessionId, speaker, chars: trimmedText.length },
        "Skipping very short transcription",
      );
      return;
    }

    log.info(
      { sessionId, speaker, chars: trimmedText.length },
      "Forwarding meaningful utterance",
    );
    saveConversationTurn({ speaker, transcription: trimmedText });
    void insightsService.addConversationTurn({ speaker, text: trimmedText });
  }

  function saveConversationTurn({
    speaker,
    transcription,
  }: {
    speaker: Speaker;
    transcription: string;
  }): void {
    const sessionId = currentSessionId();
    if (!sessionId) {
      log.error({ speaker }, "Cannot save turn: no active session id");
      return;
    }
    if (transcription.trim() === "") return;

    try {
      repositories.session.touch(sessionId);
      repositories.conversations.record.transcript({
        sessionId,
        speaker,
        text: transcription.trim(),
      });
      log.info({ sessionId, speaker }, "Saved transcript");
    } catch (error) {
      log.error({ err: error, sessionId }, "Failed to save transcript");
    }
  }

  async function askLease(): Promise<LeaseOutcome> {
    for (let attempt = 1; attempt <= STT_MAX_RETRY; attempt++) {
      if (session.kind !== "starting") return { kind: "cancelled" };
      const result = await audioStreams.start();
      switch (result.kind) {
        case "started":
          return { kind: "leaseStarted" };
        case "cancelled":
          return { kind: "cancelled" };
        case "quotaExceeded":
          log.info(
            { sessionId: currentSessionId(), resetAt: result.resetAt },
            "STT quota exceeded",
          );
          return { kind: "quotaExceeded", resetAt: result.resetAt };
        case "leaseLimit":
        case "signedOut":
        case "failed":
          log.warn(
            {
              refusal: startRefusal(result),
              attempt,
              sessionId: currentSessionId(),
            },
            "STT connection attempt failed",
          );
          if (attempt < STT_MAX_RETRY) await sleep(STT_RETRY_DELAY_MS);
      }
    }
    return { kind: "leaseRefused" };
  }

  async function openSession(): Promise<ListenEvent> {
    try {
      const userId = userIdOf(currentUser());
      const active = repositories.session.getOrCreateActive({
        userId,
        requestedType: "listen",
      });
      const sessionId =
        active && finalizing.has(active)
          ? repositories.session.create({ userId, type: "listen" })
          : active;
      if (!sessionId) {
        log.error("No listen session opened: nobody is signed in");
        return { kind: "openFailed" };
      }
      log.info({ sessionId }, "Listen session ensured");
      insightsService.setSessionId({ sessionId });
      insightsService.resetConversationHistory();
      try {
        await insightsService.setAnalysisPreset({
          presetId: presets.selected(),
        });
      } catch (err) {
        log.warn({ err, sessionId }, "Failed to apply saved analysis preset");
      }
      return { kind: "sessionOpened", sessionId };
    } catch (err) {
      log.error({ err }, "Failed to open a listen session in the database");
      return { kind: "openFailed" };
    }
  }

  function restore({ session: row, transcripts, insights }: StrandedSession) {
    insightsService.setSessionId({ sessionId: row.id });
    insightsService.hydrateConversation({ transcripts });

    const latestInsight = insights.at(-1);
    if (latestInsight) {
      log.info(
        {
          sessionId: row.id,
          summaryPoints: latestInsight.payload.summary.length,
          actions: latestInsight.payload.actions.length,
        },
        "Recovery: hydrating insights",
      );
      insightsService.hydrateInsights({ payload: latestInsight.payload });
    }

    if (transcripts.length > 0 && windows.isOpen({ window: "listen" })) {
      transcripts.forEach((t) => {
        sendToListen({
          channel: "listen:stt-update",
          args: [
            {
              speaker: t.speaker,
              text: t.text,
              isFinal: true,
              isPartial: false,
            },
          ],
        });
      });
      setTimeout(
        () => sendToListen({ channel: "listen:force-height-recalc", args: [] }),
        200,
      );
    }

    if (transcripts.length > 0) {
      sendToListen({
        channel: "listen:sync-conversation-history",
        args: [transcripts.map((t) => ({ speaker: t.speaker, text: t.text }))],
      });
    }
    log.info(
      {
        sessionId: row.id,
        transcripts: transcripts.length,
        insightRounds: insights.length,
      },
      "Recovery: restored stranded session",
    );
  }

  async function finalize(sessionId: SessionId): Promise<void> {
    finalizing.add(sessionId);
    await sessionSummary.write({ sessionId });
    try {
      repositories.session.end(sessionId);
      log.info({ sessionId }, "Session summarized and ended");
    } catch (err) {
      log.error({ err, sessionId }, "Failed to mark the session as ended");
    } finally {
      finalizing.delete(sessionId);
    }
  }

  async function closeStreams(): Promise<void> {
    try {
      await audioStreams.stop();
    } catch (err) {
      log.error(
        { err, sessionId: currentSessionId() },
        "Failed to close the Soniox streams",
      );
    }
    await dispatch({ kind: "streamsClosed" });
  }

  async function quitAndSettle(): Promise<"settled"> {
    await dispatch({ kind: "quit" });
    while (inFlight.size > 0) await Promise.allSettled(inFlight);
    return "settled";
  }

  async function run(effect: ListenEffect): Promise<void> {
    switch (effect.kind) {
      case "openSession":
        return dispatch(await openSession()).then(() => undefined);
      case "restore":
        return restore(effect.stranded);
      case "askLease":
        return dispatch(await askLease()).then(() => undefined);
      case "closeLease":
        return track(closeStreams());
      case "capture":
        return sendToListen({
          channel: "listen:change-capture-state",
          args: [{ status: effect.status }],
        });
      case "stopSystemAudio":
        return audioStreams.stopSystemAudio();
      case "finalize":
        void track(finalize(effect.sessionId));
        return;
      case "showWindow":
        return windows.setVisibility({
          window: "listen",
          visible: effect.visible,
        });
      case "syncHistory":
        setTimeout(
          () =>
            sendToListen({
              channel: "listen:sync-conversation-history",
              args: [insightsService.getConversationHistory()],
            }),
          100,
        );
        return;
      case "replayInsights":
        if (!windows.isOpen({ window: "listen" })) return;
        effect.insights.forEach((insight) => {
          sendToListen({
            channel: "listen:insights",
            args: [
              {
                ...insight.payload,
                presetId: insightsService.getCurrentContext().selectedPresetId,
              },
            ],
          });
        });
        return;
      case "tellWindow":
        return sendToListen({
          channel: "listen:session-state-changed",
          args: [effect.state],
        });
      case "tellHeader":
        return windows.send({
          window: "header",
          channel: "listen:change-session-result",
          args: [effect.result],
        });
      case "tellQuota":
        windows.send({
          window: "header",
          channel: "stt:quota-exceeded",
          args: [{ resetAt: effect.resetAt }],
        });
        windows.send({
          window: "listen",
          channel: "stt:quota-exceeded",
          args: [{ resetAt: effect.resetAt }],
        });
        return;
      case "offerStranded":
        return notifyHeaderOfStrandedSession(effect.stranded.session);
      case "resetConversation":
        return insightsService.resetConversationHistory();
    }
  }

  async function dispatch(event: ListenEvent): Promise<boolean> {
    const next = step({ session, event });
    if (!next) {
      log.info(
        { event: event.kind, state: session.kind },
        "Listen event ignored in this state",
      );
      return false;
    }
    log.info(
      {
        event: event.kind,
        from: session.kind,
        to: next.session.kind,
        sessionId: sessionIdOf(next.session) ?? currentSessionId(),
      },
      "Listen session step",
    );
    session = next.session;
    for (const effect of next.effects) {
      try {
        await run(effect);
      } catch (err) {
        log.error(
          { err, effect: effect.kind, sessionId: currentSessionId() },
          "Listen effect failed",
        );
      }
    }
    return true;
  }

  function outcomeOf<Args extends unknown[]>({
    run,
    successMessage,
    failureMessage,
  }: {
    run: (...args: Args) => Promise<ListenResult | void>;
    successMessage: string | null;
    failureMessage: string;
  }): (...args: Args) => Promise<ListenResult> {
    return async (...args: Args) => {
      try {
        const result = await run(...args);
        if (successMessage)
          log.info({ sessionId: currentSessionId() }, successMessage);
        return result ? result : { success: true };
      } catch (e) {
        log.error({ err: e, sessionId: currentSessionId() }, failureMessage);
        return { success: false, error: errorMessage(e) };
      }
    };
  }

  function handleTranscript(event: TranscriptEvent): void {
    const speaker = speakerOf[event.stream];
    switch (event.kind) {
      case "partial":
        sendToListen({
          channel: "listen:stt-update",
          args: [
            {
              speaker,
              text: event.text,
              isPartial: true,
              isFinal: false,
              timestamp: Date.now(),
            },
          ],
        });
        return;
      case "final":
        void handleTranscriptionComplete({ speaker, text: event.text });
        if (!event.shown) return;
        sendToListen({
          channel: "listen:stt-update",
          args: [
            {
              speaker,
              text: event.text,
              isPartial: false,
              isFinal: true,
              timestamp: Date.now(),
            },
          ],
        });
        return;
    }
  }

  const audioStreams = createAudioStreams({
    onTranscript: handleTranscript,
    onSystemAudio: (data) =>
      sendToListen({ channel: "audio:system-audio-data", args: [{ data }] }),
    onQuotaExceeded: (resetAt) => {
      log.info(
        { sessionId: currentSessionId(), resetAt },
        "STT quota exceeded",
      );
      void dispatch({ kind: "quotaExceeded", resetAt });
    },
  });
  log.info("Service created");

  return {
    async bootstrapRecovery(): Promise<void> {
      log.info("Recovery: bootstrap starting");
      const stranded = await findStrandedSession();
      if (stranded) await dispatch({ kind: "found", stranded });
    },

    getStrandedSessionInfo(): StrandedSessionInfo | null {
      if (session.kind !== "stranded") return null;
      const { id, title, started_at } = session.stranded.session;
      return { id, title: title || "Untitled Session", started_at };
    },

    async handleRecoveryAction({
      action,
      sessionId,
    }: {
      action: RecoveryAction;
      sessionId: string;
    }): Promise<ListenResult> {
      const event: ListenEvent =
        action === "resume"
          ? { kind: "resumeStranded", sessionId }
          : { kind: "finalizeStranded", sessionId };
      if (!(await dispatch(event))) {
        log.warn(
          { state: session.kind, sessionId, action },
          "Recovery action session mismatch",
        );
        return { success: false, error: "Session mismatch" };
      }
      if (action === "finalize" || currentSessionId() === sessionId)
        return { success: true };
      return { success: false, error: "STT resume failed after retries" };
    },

    async act({ action }: { action: ListenAction }): Promise<void> {
      log.info({ action, state: session.kind }, "Listen action");
      await dispatch({ kind: "act", action });
    },

    handleSendMicAudioContent: outcomeOf({
      run: async ({ data }: AudioContent) =>
        audioStreams.sendAudio({ stream: "me", data }),
      successMessage: null,
      failureMessage: "Error sending user audio",
    }),

    async handleSendSystemAudioContent({
      data,
    }: AudioContent): Promise<{ success: true }> {
      audioStreams.sendAudio({ stream: "them", data });
      sendToListen({ channel: "audio:system-audio-data", args: [{ data }] });
      return { success: true };
    },

    handleStartMacosAudio: outcomeOf({
      run: async () => {
        if (process.platform !== "darwin") {
          return {
            success: false,
            error: "macOS audio capture only available on macOS",
          };
        }
        await audioStreams.startSystemAudio();
        return { success: true, error: null };
      },
      successMessage: "macOS audio capture started",
      failureMessage: "Error starting macOS audio capture",
    }),

    handleStopMacosAudio: outcomeOf({
      run: async () => audioStreams.stopSystemAudio(),
      successMessage: "macOS audio capture stopped",
      failureMessage: "Error stopping macOS audio capture",
    }),

    isListening(): boolean {
      return audioStreams.isListening();
    },

    setAnalysisPreset({ presetId }: { presetId: string | null }) {
      return insightsService.setAnalysisPreset({ presetId });
    },

    async stopAudioCapture(): Promise<void> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<"timedOut">((resolve) => {
        timer = setTimeout(() => resolve("timedOut"), QUIT_WAIT_MS);
      });
      const outcome = await Promise.race([quitAndSettle(), timedOut]);
      clearTimeout(timer);
      if (outcome === "timedOut")
        log.warn(
          { pending: inFlight.size },
          "Quit did not wait for unfinished Listen work",
        );
    },

    getCurrentSessionData() {
      return {
        sessionId: currentSessionId(),
        conversationHistory: insightsService.getConversationHistory(),
        totalTexts: insightsService.getConversationHistory().length,
        analysisData: insightsService.getCurrentAnalysisData(),
      };
    },

    getConversationHistory(): string[] {
      return insightsService.getConversationHistory();
    },

    getAnalysisContext(): AnalysisContext {
      return insightsService.getCurrentContext();
    },
  };
}
