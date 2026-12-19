import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type { ListenAgent } from "@/main/agent/listen-agent";
import { speakerOf } from "@/main/db/conversations";
import type { Repositories } from "@/main/db/create-repositories";
import type { SessionRow } from "@/main/db/repositories/session";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Presets } from "@/main/presets/presets";
import type { Windows } from "@/main/window/window-manager";
import type { AudioStream } from "@/shared/audio-stream";
import type { RecoveryAction } from "@/shared/ipc-channels";
import type { ListenResult, StrandedSessionInfo } from "@/shared/ipc-types";
import type { SessionId } from "@/shared/session-id";
import {
  sessionIdOf,
  step,
  type ListenAction,
  type ListenEffect,
  type ListenEvent,
  type ListenSession,
  type StrandedSession,
} from "./listen-session";
import type {
  AudioStreams,
  AudioStreamsEvents,
  StartResult,
  TranscriptEvent,
} from "./stt/audio-streams";
import { productionSttTiming } from "./stt/stt-timing";
import type { InsightsService } from "./summary/insights-service";
import { createSessionSummary } from "./summary/session-summary";

export type { StrandedSession } from "./listen-session";

export type ListenServiceDependencies = {
  createAudioStreams: (events: AudioStreamsEvents) => AudioStreams;
  insightsService: InsightsService;
  repositories: {
    session: Pick<
      Repositories["session"],
      | "findLatestUnfinishedListen"
      | "endOtherListens"
      | "getById"
      | "create"
      | "touch"
      | "end"
      | "endAtLastLine"
      | "updateTitle"
    >;
    conversations: Pick<Repositories["conversations"], "record" | "of">;
  };
  presets: Pick<Presets, "selected" | "list">;
  listenAgent: Pick<ListenAgent, "answer">;
  windows: Pick<Windows, "send" | "setVisibility" | "isOpen">;
  currentUser: ReadCurrentUser;
};

export type ListenService = ReturnType<typeof createListenService>;

type AnalysisContext = {
  analysisProfile: string | null;
  selectedPresetId: string | null;
  roleText: string;
};

type LeaseEvent = Extract<
  ListenEvent,
  { kind: "leaseStarted" | "leaseRefused" | "cancelled" | "quotaExceeded" }
>;

const log = logger.child({ module: "ListenService" });

const LEASE_ATTEMPTS = 10;
const BETWEEN_LEASE_ATTEMPTS_MS = 300;
const QUIT_BUDGET_MS = productionSttTiming.finishTimeoutMs;
const SHORTEST_KEPT_LINE = 3;
const SYNC_HISTORY_AFTER_MS = 100;
const RECALC_HEIGHT_AFTER_MS = 200;
const UNTITLED = "Untitled Session";
const MACOS_ONLY = "macOS audio capture only available on macOS";

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const offeredAs = (
  row: Pick<SessionRow, "id" | "title" | "started_at">,
): StrandedSessionInfo => ({
  id: row.id,
  title: row.title || UNTITLED,
  started_at: row.started_at,
});

const strandedEvent = ({
  action,
  sessionId,
}: {
  action: RecoveryAction;
  sessionId: string;
}): ListenEvent => {
  switch (action) {
    case "resume":
      return { kind: "resumeStranded", sessionId };
    case "finalize":
      return { kind: "finalizeStranded", sessionId };
    default: {
      const unknownAction: never = action;
      return unknownAction;
    }
  }
};

export function createListenService({
  createAudioStreams,
  insightsService: insights,
  repositories,
  presets,
  listenAgent,
  windows,
  currentUser,
}: ListenServiceDependencies) {
  let session: ListenSession = { kind: "idle" };
  let lastOpened: SessionId | null = null;
  const summaries = createSessionSummary({
    listenAgent,
    presets,
    repositories,
  });
  const summarizing = new Set<SessionId>();
  const unsettled = new Set<Promise<void>>();

  const openSessionId = () => sessionIdOf(session);

  const outlive = (work: Promise<void>): void => {
    unsettled.add(work);
    void work.finally(() => unsettled.delete(work));
  };

  const streams = createAudioStreams({
    onTranscript: (event) => hear(event),
    onSystemAudio: (data) =>
      windows.send({
        window: "listen",
        channel: "audio:system-audio-data",
        args: [{ data }],
      }),
    onQuotaExceeded: (reason) => {
      log.info({ sessionId: openSessionId(), reason }, "STT stopped");
      void feed({ kind: "quotaExceeded", reason });
    },
  });

  function showLine({
    event,
    final,
  }: {
    event: TranscriptEvent;
    final: boolean;
  }): void {
    windows.send({
      window: "listen",
      channel: "listen:stt-update",
      args: [
        {
          speaker: speakerOf[event.stream],
          text: event.text,
          isPartial: !final,
          isFinal: final,
          timestamp: Date.now(),
        },
      ],
    });
  }

  function keepLine({ stream, text }: { stream: AudioStream; text: string }) {
    const line = text.trim();
    const sessionId = openSessionId();
    if (line.length < SHORTEST_KEPT_LINE) {
      log.info(
        { sessionId, stream, chars: line.length },
        "Line too short to keep",
      );
      return;
    }
    if (sessionId === null) {
      log.error({ stream }, "Line heard with no session open; not saved");
    } else {
      try {
        repositories.session.touch(sessionId);
        repositories.conversations.record.transcript({
          sessionId,
          stream,
          text: line,
        });
        log.info({ sessionId, stream, chars: line.length }, "Line saved");
      } catch (err) {
        log.error({ err, sessionId, stream }, "Line not saved");
      }
    }
    void insights.hear({ stream, text: line });
  }

  function hear(event: TranscriptEvent): void {
    switch (event.kind) {
      case "partial":
        showLine({ event, final: false });
        return;
      case "final":
        keepLine({ stream: event.stream, text: event.text });
        if (event.shown) showLine({ event, final: true });
        return;
      default: {
        const unknownEvent: never = event;
        return unknownEvent;
      }
    }
  }

  function findStranded(): StrandedSession | null {
    try {
      const userId = userIdOf(currentUser());
      if (userId === null) {
        log.info("Recovery: signed out, nothing to offer");
        return null;
      }
      const row = repositories.session.findLatestUnfinishedListen({ userId });
      if (!row) {
        log.info("Recovery: no unfinished sessions");
        return null;
      }
      const saved = repositories.conversations.of(row.id);
      const transcripts = saved.transcripts();
      if (transcripts.length === 0) {
        log.info(
          { sessionId: row.id },
          "Recovery: session found but no transcripts",
        );
        return null;
      }
      const rounds = saved.insights();
      log.info(
        {
          sessionId: row.id,
          transcripts: transcripts.length,
          insightRounds: rounds.length,
        },
        "Recovery: found stranded session",
      );
      return { session: row, transcripts, insights: rounds };
    } catch (err) {
      log.error({ err }, "Recovery: looking for a stranded session failed");
      return null;
    }
  }

  function leftOpenByThisRun(userId: string | null): SessionId | null {
    if (lastOpened === null || summarizing.has(lastOpened)) return null;
    const row = repositories.session.getById(lastOpened);
    return row !== undefined && row.uid === userId && row.ended_at === null
      ? row.id
      : null;
  }

  function endOtherListens({
    userId,
    keep,
  }: {
    userId: string | null;
    keep: SessionId | null;
  }): void {
    try {
      repositories.session.endOtherListens({ userId, keep });
    } catch (err) {
      log.error({ err, keep }, "Listen sessions left open could not be ended");
    }
  }

  function openSession(): ListenEvent {
    try {
      const userId = userIdOf(currentUser());
      const sessionId =
        leftOpenByThisRun(userId) ??
        repositories.session.create({ userId, type: "listen" });
      if (sessionId === null) {
        log.error("No listen session opened: nobody is signed in");
        return { kind: "openFailed" };
      }
      endOtherListens({ userId, keep: sessionId });
      insights.start({ sessionId });
      insights.usePreset({ presetId: presets.selected() });
      log.info({ sessionId }, "Listen session open");
      return { kind: "sessionOpened", sessionId };
    } catch (err) {
      log.error({ err }, "Listen session could not be opened");
      return { kind: "openFailed" };
    }
  }

  function restore({
    session: row,
    transcripts,
    insights: rounds,
  }: StrandedSession): void {
    insights.resume({
      sessionId: row.id,
      transcripts,
      latest: rounds.at(-1)?.payload ?? null,
    });
    const said = transcripts.map(({ speaker, text }) => ({ speaker, text }));
    if (said.length > 0) {
      if (windows.isOpen({ window: "listen" })) {
        for (const line of said)
          windows.send({
            window: "listen",
            channel: "listen:stt-update",
            args: [{ ...line, isFinal: true, isPartial: false }],
          });
        setTimeout(
          () =>
            windows.send({
              window: "listen",
              channel: "listen:force-height-recalc",
              args: [],
            }),
          RECALC_HEIGHT_AFTER_MS,
        );
      }
      windows.send({
        window: "listen",
        channel: "listen:sync-conversation-history",
        args: [said],
      });
    }
    log.info(
      {
        sessionId: row.id,
        transcripts: transcripts.length,
        insightRounds: rounds.length,
      },
      "Recovery: stranded session restored",
    );
  }

  async function leaseFrom(attempt: number): Promise<LeaseEvent> {
    if (session.kind !== "starting") return { kind: "cancelled" };
    const result: StartResult = await streams.start();
    switch (result.kind) {
      case "started":
        return { kind: "leaseStarted" };
      case "cancelled":
        return { kind: "cancelled" };
      case "quotaExceeded":
        log.info(
          { sessionId: openSessionId(), reason: result.reason },
          "STT lease refused",
        );
        return { kind: "quotaExceeded", reason: result.reason };
      case "leaseLimit":
      case "signedOut":
      case "failed":
        log.warn(
          {
            refusal: result.kind,
            ...(result.kind === "failed" ? { reason: result.reason } : {}),
            attempt,
            sessionId: openSessionId(),
          },
          "STT lease attempt failed",
        );
        if (attempt >= LEASE_ATTEMPTS) return { kind: "leaseRefused" };
        await wait(BETWEEN_LEASE_ATTEMPTS_MS);
        return leaseFrom(attempt + 1);
      default: {
        const unknownResult: never = result;
        return unknownResult;
      }
    }
  }

  async function closeStreams(): Promise<ListenEvent> {
    try {
      await streams.stop();
    } catch (err) {
      log.error(
        { err, sessionId: openSessionId() },
        "Soniox streams did not close cleanly",
      );
    }
    return { kind: "streamsClosed" };
  }

  async function endSession({
    sessionId,
    endsAt,
  }: {
    sessionId: SessionId;
    endsAt: "now" | "lastLine";
  }): Promise<void> {
    summarizing.add(sessionId);
    try {
      await summaries.write({
        sessionId,
        presetId: insights.preset().presetId,
      });
      switch (endsAt) {
        case "now":
          repositories.session.end(sessionId);
          break;
        case "lastLine":
          repositories.session.endAtLastLine(sessionId);
          break;
        default: {
          const _exhaustive: never = endsAt;
          return _exhaustive;
        }
      }
      log.info({ sessionId }, "Session summarized and ended");
    } catch (err) {
      log.error({ err, sessionId }, "Session could not be marked as ended");
    } finally {
      summarizing.delete(sessionId);
    }
  }

  function replay(rounds: StrandedSession["insights"]): void {
    if (!windows.isOpen({ window: "listen" })) return;
    const { presetId } = insights.preset();
    for (const { payload } of rounds)
      windows.send({
        window: "listen",
        channel: "listen:insights",
        args: [{ ...payload, presetId }],
      });
  }

  async function perform(effect: ListenEffect): Promise<ListenEvent | null> {
    switch (effect.kind) {
      case "openSession":
        return openSession();
      case "restore":
        restore(effect.stranded);
        return null;
      case "askLease":
        return leaseFrom(1);
      case "closeLease":
        return closeStreams();
      case "capture":
        windows.send({
          window: "listen",
          channel: "listen:change-capture-state",
          args: [{ status: effect.status }],
        });
        return null;
      case "stopSystemAudio":
        streams.stopSystemAudio();
        return null;
      case "finalize":
        await endSession({
          sessionId: effect.sessionId,
          endsAt: effect.endsAt,
        });
        return null;
      case "showWindow":
        windows.setVisibility({ window: "listen", visible: effect.visible });
        return null;
      case "syncHistory":
        setTimeout(
          () =>
            windows.send({
              window: "listen",
              channel: "listen:sync-conversation-history",
              args: [insights.lines()],
            }),
          SYNC_HISTORY_AFTER_MS,
        );
        return null;
      case "replayInsights":
        replay(effect.insights);
        return null;
      case "tellWindow":
        windows.send({
          window: "listen",
          channel: "listen:session-state-changed",
          args: [effect.state],
        });
        return null;
      case "tellHeader":
        windows.send({
          window: "header",
          channel: "listen:change-session-result",
          args: [effect.result],
        });
        return null;
      case "tellTranscriptionStopped":
        windows.send({
          window: "listen",
          channel: "listen:transcription-stopped",
          args: [effect.reason],
        });
        return null;
      case "offerStranded":
        windows.send({
          window: "header",
          channel: "listen:stranded-session-detected",
          args: [offeredAs(effect.stranded.session)],
        });
        return null;
      case "resetConversation":
        insights.clear();
        return null;
      default: {
        const unknownEffect: never = effect;
        return unknownEffect;
      }
    }
  }

  async function carryOut(effect: ListenEffect): Promise<void> {
    try {
      const followUp = await perform(effect);
      if (followUp !== null) await feed(followUp);
    } catch (err) {
      log.error(
        { err, effect: effect.kind, sessionId: openSessionId() },
        "Listen effect failed",
      );
    }
  }

  async function feed(event: ListenEvent): Promise<boolean> {
    const next = step({ session, event });
    if (next === null) {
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
        sessionId: sessionIdOf(next.session) ?? openSessionId(),
      },
      "Listen session step",
    );
    session = next.session;
    lastOpened = sessionIdOf(session) ?? lastOpened;
    const effects = runEffects(next.effects);
    outlive(effects);
    await effects;
    return true;
  }

  async function runEffects(effects: ListenEffect[]): Promise<void> {
    for (const effect of effects) {
      const work = carryOut(effect);
      if (effect.kind === "finalize") outlive(work);
      else await work;
    }
  }

  async function quitAndDrain(): Promise<"drained"> {
    await feed({ kind: "quit" });
    while (unsettled.size > 0) await Promise.allSettled(unsettled);
    return "drained";
  }

  async function answerFor({
    work,
    done,
    failed,
  }: {
    work: () => Promise<ListenResult | void>;
    done: string | null;
    failed: string;
  }): Promise<ListenResult> {
    try {
      const result = await work();
      if (done !== null) log.info({ sessionId: openSessionId() }, done);
      return result ?? { success: true };
    } catch (err) {
      log.error({ err, sessionId: openSessionId() }, failed);
      return { success: false, error: errorMessage(err) };
    }
  }

  log.info("Service created");

  return {
    async bootstrapRecovery(): Promise<void> {
      log.info("Recovery: looking for a stranded session");
      const stranded = findStranded();
      endOtherListens({
        userId: userIdOf(currentUser()),
        keep: stranded?.session.id ?? null,
      });
      if (stranded !== null) await feed({ kind: "found", stranded });
    },

    getStrandedSessionInfo(): StrandedSessionInfo | null {
      return session.kind === "stranded"
        ? offeredAs(session.stranded.session)
        : null;
    },

    async handleRecoveryAction({
      action,
      sessionId,
    }: {
      action: RecoveryAction;
      sessionId: string;
    }): Promise<ListenResult> {
      if (!(await feed(strandedEvent({ action, sessionId })))) {
        log.warn(
          { state: session.kind, sessionId, action },
          "Recovery action for a session that is not the stranded one",
        );
        return { success: false, error: "Session mismatch" };
      }
      if (action === "resume" && openSessionId() !== sessionId)
        return { success: false, error: "STT resume failed after retries" };
      return { success: true };
    },

    async act({ action }: { action: ListenAction }): Promise<void> {
      log.info({ action, state: session.kind }, "Listen action");
      await feed({ kind: "act", action });
    },

    sendAudio({
      stream,
      data,
    }: {
      stream: AudioStream;
      data: string;
      mimeType?: string | undefined;
    }): Promise<ListenResult> {
      return answerFor({
        work: async () => {
          streams.sendAudio({ stream, data });
          if (stream === "them")
            windows.send({
              window: "listen",
              channel: "audio:system-audio-data",
              args: [{ data }],
            });
        },
        done: null,
        failed: "Audio not sent",
      });
    },

    startSystemAudio(): Promise<ListenResult> {
      return answerFor({
        work: async () => {
          if (process.platform !== "darwin")
            return { success: false, error: MACOS_ONLY };
          await streams.startSystemAudio();
          return { success: true, error: null };
        },
        done: "macOS audio capture started",
        failed: "macOS audio capture did not start",
      });
    },

    stopSystemAudio(): Promise<ListenResult> {
      return answerFor({
        work: async () => streams.stopSystemAudio(),
        done: "macOS audio capture stopped",
        failed: "macOS audio capture did not stop",
      });
    },

    isListening(): boolean {
      return streams.isListening();
    },

    setAnalysisPreset({ presetId }: { presetId: string | null }) {
      return Promise.resolve(insights.usePreset({ presetId }));
    },

    async stopAudioCapture(): Promise<void> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const outOfTime = new Promise<"outOfTime">((resolve) => {
        timer = setTimeout(() => resolve("outOfTime"), QUIT_BUDGET_MS);
      });
      const outcome = await Promise.race([quitAndDrain(), outOfTime]);
      clearTimeout(timer);
      if (outcome === "outOfTime")
        log.warn(
          { pending: unsettled.size },
          "Quit did not wait for unfinished Listen work",
        );
    },

    getCurrentSessionData() {
      const lines = insights.lines();
      return {
        sessionId: openSessionId(),
        conversationHistory: lines,
        totalTexts: lines.length,
        analysisData: {
          previousResult: insights.latest(),
          conversationLength: lines.length,
        },
      };
    },

    getAnalysisContext(): AnalysisContext {
      const { presetId, profile, role } = insights.preset();
      return {
        analysisProfile: profile,
        selectedPresetId: presetId,
        roleText: role,
      };
    },
  };
}
