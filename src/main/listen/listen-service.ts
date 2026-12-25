import {
  userIdOf,
  type CurrentUser,
  type ReadCurrentUser,
} from "@/main/auth/current-user";
import type { ListenAgent } from "@/main/agent/listen-agent";
import { speakerOf } from "@/main/db/conversations";
import type { Repositories } from "@/main/db/create-repositories";
import type { SessionRow } from "@/main/db/repositories/session";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Presets } from "@/main/presets/presets";
import type { Windows } from "@/main/window/window-manager";
import type { AudioStream } from "@/shared/audio-stream";
import type { ListenAction, RecoveryAction } from "@/shared/ipc-channels";
import type { ListenResult, StrandedSessionInfo } from "@/shared/ipc-types";
import type { SessionId } from "@/shared/session-id";
import {
  sessionIdOf,
  step,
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
import { createTranscript } from "./transcript";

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
  presets: Pick<Presets, "current" | "selected">;
  listenAgent: Pick<ListenAgent, "answer">;
  windows: Pick<
    Windows,
    "send" | "setVisibility" | "isOpen" | "reload" | "hideRecoveryToast"
  >;
  currentUser: ReadCurrentUser;
  onUserChange: (listener: (user: CurrentUser) => void) => void;
};

export type ListenService = ReturnType<typeof createListenService>;

type LeaseEvent = Extract<
  ListenEvent,
  { kind: "leaseStarted" | "leaseRefused" | "quotaExceeded" }
>;

const log = logger.child({ module: "ListenService" });

const LEASE_ATTEMPTS = 10;
const BETWEEN_LEASE_ATTEMPTS_MS = 300;
const QUIT_BUDGET_MS = productionSttTiming.finishTimeoutMs;
const SYNC_HISTORY_AFTER_MS = 100;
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
  onUserChange,
}: ListenServiceDependencies) {
  let session: ListenSession = { kind: "idle" };
  let lastOpened: SessionId | null = null;
  const summaries = createSessionSummary({
    listenAgent,
    presets,
    repositories,
    currentUser,
  });
  const transcript = createTranscript();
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
    if (session.kind === "leaving") return;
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
    const sessionId = openSessionId();
    const line = transcript.hear({ stream, text });
    if (line === null) {
      log.info(
        { sessionId, stream, chars: text.trim().length },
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
          ...line,
        });
        log.info({ sessionId, stream, chars: line.text.length }, "Line saved");
      } catch (err) {
        log.error({ err, sessionId, stream }, "Line not saved");
      }
    }
    if (session.kind !== "leaving") void insights.hear(line);
  }

  function hear(event: TranscriptEvent): void {
    switch (event.kind) {
      case "partial":
        showLine({ event, final: false });
        return;
      case "final":
        keepLine({ stream: event.stream, text: event.text });
        showLine({ event, final: true });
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
      transcript.restore({
        saved: repositories.conversations.of(sessionId).transcripts(),
      });
      insights.start({ sessionId });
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
    transcript.restore({ saved: transcripts });
    insights.resume({
      sessionId: row.id,
      savedLines: transcripts.length,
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
      }
      windows.send({
        window: "listen",
        channel: "listen:sync-conversation-history",
        args: [{ lines: said.length }],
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

  async function leaseFor({
    start,
    attempt,
  }: {
    start: ListenSession;
    attempt: number;
  }): Promise<LeaseEvent | null> {
    if (session !== start) return null;
    const result: StartResult = await streams.start();
    if (session !== start) return null;
    switch (result.kind) {
      case "started":
        return { kind: "leaseStarted" };
      case "cancelled":
        return null;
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
        return leaseFor({ start, attempt: attempt + 1 });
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
      await summaries.write({ sessionId });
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
    const presetId = presets.selected();
    for (const { payload } of rounds)
      windows.send({
        window: "listen",
        channel: "listen:insights",
        args: [{ ...payload, presetId }],
      });
  }

  function resetConversation(): void {
    transcript.clear();
    insights.clear();
  }

  async function perform(effect: ListenEffect): Promise<ListenEvent | null> {
    switch (effect.kind) {
      case "openSession":
        return openSession();
      case "restore":
        restore(effect.stranded);
        return null;
      case "askLease":
        return leaseFor({ start: session, attempt: 1 });
      case "closeLease":
        return closeStreams();
      case "pauseLease":
        streams.pause();
        return null;
      case "resumeLease":
        streams.resume();
        return null;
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
              args: [{ lines: transcript.lines().length }],
            }),
          SYNC_HISTORY_AFTER_MS,
        );
        return null;
      case "replayInsights":
        replay(effect.insights);
        return null;
      case "tellWindows":
        for (const window of ["listen", "header"] as const)
          windows.send({
            window,
            channel: "listen:state-changed",
            args: [effect.state],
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
        resetConversation();
        return null;
      case "forgetUser":
        resetConversation();
        windows.setVisibility({ window: "listen", visible: false });
        windows.reload({ window: "listen" });
        windows.hideRecoveryToast();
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

  onUserChange(() => void feed({ kind: "userChanged" }));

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

    isSessionActive(): boolean {
      return streams.isActive();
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

    getCurrentSessionData(): {
      sessionId: SessionId | null;
      conversationHistory: string[];
    } {
      if (session.kind === "leaving")
        return { sessionId: null, conversationHistory: [] };
      return {
        sessionId: openSessionId(),
        conversationHistory: transcript.lines(),
      };
    },
  };
}
