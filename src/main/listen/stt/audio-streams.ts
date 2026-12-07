import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import {
  type Lease,
  type LeaseAnswer,
  type LeaseClient,
  type LeaseId,
  type StreamSeconds,
} from "./lease-client";
import { audioStreams, type AudioStream } from "@/shared/audio-stream";
import type { TranscriptionStop } from "@/shared/ipc-channels";
import {
  openSonioxStream,
  type SonioxStream,
  type StreamEnding,
} from "./soniox-stream";
import type { SttTiming } from "./stt-timing";
import {
  assembleUtterance,
  emptyUtterance,
  type Utterance,
  type UtteranceInput,
  type UtteranceOutput,
} from "./utterance-assembler";

const log = logger.child({ module: "AudioStreams" });

type Refusal = Exclude<LeaseAnswer, { kind: "lease" }>;

export type StartResult = { kind: "started" } | { kind: "cancelled" } | Refusal;

export type TranscriptEvent = UtteranceOutput & { stream: AudioStream };

export type AudioStreamsEvents = {
  onTranscript: (event: TranscriptEvent) => void;
  onSystemAudio: (data: string) => void;
  onQuotaExceeded: (reason: TranscriptionStop) => void;
};

export type SystemAudioCapture = {
  start: ({
    onAudio,
    stillWanted,
  }: {
    onAudio: (data: string) => void;
    stillWanted: () => boolean;
  }) => Promise<boolean>;
  stop: () => void;
};

export type AudioStreamsDependencies = {
  leaseClient: Pick<LeaseClient, "request" | "end">;
  sonioxUrl: string;
  timing: SttTiming;
  maxUtteranceChars: number;
  systemAudio: SystemAudioCapture;
  events: AudioStreamsEvents;
};

export type AudioStreams = ReturnType<typeof createAudioStreams>;

type LiveLease = {
  lease: Lease;
  streams: Record<AudioStream, SonioxStream>;
  endsAt: number;
};

type NextLease =
  | { kind: "notAsked" }
  | { kind: "asking" }
  | { kind: "leased"; lease: Lease }
  | { kind: "opening"; lease: Lease }
  | { kind: "ready"; live: LiveLease }
  | { kind: "quotaExceeded"; reason: TranscriptionStop }
  | { kind: "unavailable"; reason: string };

type SwitchPhase = "early" | "openNext" | "switchWindow" | "hardSwitch";

const phaseRank: Record<SwitchPhase, number> = {
  early: 0,
  openNext: 1,
  switchWindow: 2,
  hardSwitch: 3,
};

type SwitchTrigger = "endpoint" | "hard" | "leaseRanOut";

type Session = {
  current: LiveLease;
  next: NextLease;
  phase: SwitchPhase;
  timers: NodeJS.Timeout[];
};

type QueuedEvent = { kind: "text"; text: string } | { kind: "endpoint" };

type Drain = { leaseId: LeaseId; queue: QueuedEvent[] };

const noSeconds: StreamSeconds = { me: 0, them: 0 };

const notListening: Record<AudioStream, string> = {
  me: "User STT session not active",
  them: "Them STT session not active",
};

export function createAudioStreams({
  leaseClient,
  sonioxUrl,
  timing,
  maxUtteranceChars,
  systemAudio,
  events,
}: AudioStreamsDependencies) {
  let session: Session | null = null;
  let generation = 0;
  let endingLease: Promise<void> = Promise.resolve();
  const utterances: Record<AudioStream, Utterance> = {
    me: emptyUtterance,
    them: emptyUtterance,
  };
  const silenceTimers: Record<AudioStream, NodeJS.Timeout | null> = {
    me: null,
    them: null,
  };
  const draining: Record<AudioStream, Drain | null> = { me: null, them: null };
  const drainsInFlight = new Set<Promise<void>>();

  const isListening = (): boolean => session !== null;

  const currentLeaseId = (): LeaseId | null =>
    session?.current.lease.leaseId ?? null;

  const stopSilenceTimer = (stream: AudioStream): void => {
    const timer = silenceTimers[stream];
    if (timer) clearTimeout(timer);
    silenceTimers[stream] = null;
  };

  const assemble = ({
    stream,
    input,
  }: {
    stream: AudioStream;
    input: UtteranceInput;
  }): void => {
    const step = assembleUtterance({
      utterance: utterances[stream],
      input,
      maxChars: maxUtteranceChars,
    });
    utterances[stream] = step.utterance;
    switch (step.silenceTimer) {
      case "restart":
        stopSilenceTimer(stream);
        silenceTimers[stream] = setTimeout(() => {
          silenceTimers[stream] = null;
          assemble({ stream, input: { kind: "silence" } });
        }, timing.utteranceFlushAfterMs);
        break;
      case "stop":
        stopSilenceTimer(stream);
        break;
      case "keep":
        break;
    }
    for (const output of step.outputs) {
      if (output.kind === "final" && output.cause === "split") {
        log.info(
          {
            leaseId: currentLeaseId(),
            stream,
            chars: output.text.length,
            limit: maxUtteranceChars,
          },
          "Forced utterance split",
        );
      }
      events.onTranscript({ ...output, stream });
    }
  };

  const forgetSplits = (): void => {
    for (const stream of audioStreams) {
      assemble({ stream, input: { kind: "forgetSplits" } });
    }
  };

  const flushBoth = (): void => {
    for (const stream of audioStreams) {
      assemble({ stream, input: { kind: "flush" } });
    }
  };

  const secondsUsed = ({
    lease,
    streams,
  }: {
    lease: Lease;
    streams: Record<AudioStream, SonioxStream | undefined>;
  }): StreamSeconds => {
    const used = (stream: SonioxStream | undefined) =>
      Math.min(lease.leaseSeconds, Math.ceil(stream?.secondsOpen() ?? 0));
    return { me: used(streams.me), them: used(streams.them) };
  };

  const endLease = ({
    lease,
    seconds,
    reason,
  }: {
    lease: Lease;
    seconds: StreamSeconds;
    reason: string;
  }): void => {
    const { leaseId } = lease;
    const ending = leaseClient.end({ leaseId, seconds }).then(
      (answer) => {
        switch (answer.kind) {
          case "ended":
            log.info({ leaseId, seconds, reason }, "Lease ended early");
            return;
          case "leaseNotFound":
            log.warn(
              { leaseId, seconds, reason },
              "Lease end refused: WhisperAPP has no such lease",
            );
            return;
          case "signedOut":
            log.warn(
              { leaseId, seconds, reason },
              "Lease end refused: the desktop session is signed out",
            );
            return;
          case "failed":
            log.warn(
              { leaseId, seconds, reason, failure: answer.reason },
              "Lease end failed",
            );
            return;
        }
      },
      (err: unknown) => log.error({ err, leaseId }, "Lease end failed"),
    );
    endingLease = endingLease.then(() => ending);
  };

  const closeLive = ({
    live,
    reason,
  }: {
    live: LiveLease;
    reason: string;
  }): void => {
    const seconds = secondsUsed(live);
    audioStreams.forEach((stream) => live.streams[stream].close());
    endLease({ lease: live.lease, seconds, reason });
  };

  const requestLease = async (): Promise<LeaseAnswer> => {
    await endingLease;
    const answer = await leaseClient.request();
    if (answer.kind === "lease") {
      log.info(
        {
          leaseId: answer.lease.leaseId,
          leaseSeconds: answer.lease.leaseSeconds,
          audioSecondsRemaining: answer.lease.quotaStatus.audioSecondsRemaining,
        },
        "Lease granted",
      );
    } else {
      log.warn({ answer }, "Lease refused");
    }
    return answer;
  };

  const releaseDrain = ({
    stream,
    drain,
  }: {
    stream: AudioStream;
    drain: Drain;
  }): void => {
    if (draining[stream] !== drain) return;
    draining[stream] = null;
    assemble({ stream, input: { kind: "flush" } });
    for (const event of drain.queue) {
      switch (event.kind) {
        case "text":
          assemble({ stream, input: { kind: "text", text: event.text } });
          break;
        case "endpoint":
          assemble({ stream, input: { kind: "endpoint" } });
          break;
      }
    }
  };

  const drainStream = ({
    old,
    stream,
  }: {
    old: LiveLease;
    stream: AudioStream;
  }): Promise<void> => {
    const earlier = draining[stream];
    if (earlier) releaseDrain({ stream, drain: earlier });
    const drain: Drain = { leaseId: old.lease.leaseId, queue: [] };
    draining[stream] = drain;
    const done: Promise<void> = old.streams[stream].finish().then(() => {
      releaseDrain({ stream, drain });
      drainsInFlight.delete(done);
    });
    drainsInFlight.add(done);
    return done;
  };

  const finishAll = ({ live }: { live: LiveLease }): Promise<unknown> =>
    Promise.all([
      ...audioStreams.map((stream) => live.streams[stream].finish()),
      ...drainsInFlight,
    ]);

  const clearTimers = ({ s }: { s: Session }): void => {
    s.timers.forEach((timer) => clearTimeout(timer));
    s.timers = [];
  };

  const abandonNext = ({ s, reason }: { s: Session; reason: string }): void => {
    const { next } = s;
    s.next = { kind: "unavailable", reason };
    switch (next.kind) {
      case "leased":
        endLease({ lease: next.lease, seconds: noSeconds, reason });
        return;
      case "ready":
        closeLive({ live: next.live, reason });
        return;
      case "notAsked":
      case "asking":
      case "opening":
      case "quotaExceeded":
      case "unavailable":
        return;
    }
  };

  const endSession = ({ s, reason }: { s: Session; reason: string }): void => {
    if (session === s) session = null;
    clearTimers({ s });
    abandonNext({ s, reason });
  };

  const switchLease = ({
    s,
    trigger,
  }: {
    s: Session;
    trigger: SwitchTrigger;
  }): void => {
    if (session !== s || s.next.kind !== "ready") return;
    const old = s.current;
    const next = s.next.live;
    clearTimers({ s });
    session = startSession({ current: next });
    log.info(
      {
        from: old.lease.leaseId,
        to: next.lease.leaseId,
        trigger,
        msBeforeEnd: old.endsAt - Date.now(),
      },
      "Moved both audio streams to the next lease",
    );
    void Promise.all(
      audioStreams.map((stream) => drainStream({ old, stream })),
    ).then(() =>
      endLease({
        lease: old.lease,
        seconds: secondsUsed(old),
        reason: `switched (${trigger})`,
      }),
    );
  };

  const openNext = async ({ s }: { s: Session }): Promise<void> => {
    if (session !== s || s.next.kind !== "leased") return;
    const { lease } = s.next;
    s.next = { kind: "opening", lease };
    try {
      const next = await openLease({ lease });
      if (session !== s) {
        closeLive({ live: next, reason: "superseded while opening" });
        return;
      }
      s.next = { kind: "ready", live: next };
      log.info(
        { leaseId: s.current.lease.leaseId, nextLeaseId: lease.leaseId },
        "Next lease's streams open",
      );
      if (s.phase === "hardSwitch") switchLease({ s, trigger: "hard" });
    } catch (err) {
      log.warn(
        { err, leaseId: s.current.lease.leaseId, nextLeaseId: lease.leaseId },
        "Next lease's streams failed to open",
      );
      if (session === s) {
        s.next = { kind: "unavailable", reason: errorMessage(err) };
      }
    }
  };

  const askNext = async ({ s }: { s: Session }): Promise<void> => {
    if (session !== s || s.next.kind !== "notAsked") return;
    s.next = { kind: "asking" };
    const answer = await requestLease();
    if (session !== s) {
      if (answer.kind === "lease") {
        endLease({
          lease: answer.lease,
          seconds: noSeconds,
          reason: "superseded while asking",
        });
      }
      return;
    }
    switch (answer.kind) {
      case "lease":
        s.next = { kind: "leased", lease: answer.lease };
        if (phaseRank[s.phase] >= phaseRank.openNext) await openNext({ s });
        return;
      case "quotaExceeded":
        s.next = answer;
        log.info(
          { leaseId: s.current.lease.leaseId, reason: answer.reason },
          "Next lease refused; the current one runs to its end",
        );
        return;
      case "signedOut":
        s.next = { kind: "unavailable", reason: "signed out" };
        return;
      case "leaseLimit":
      case "failed": {
        const lastTry =
          s.current.endsAt -
          timing.hardSwitchBeforeEndMs -
          timing.openBeforeSwitchMs;
        if (Date.now() + timing.reconnectRetryMs >= lastTry) {
          s.next = { kind: "unavailable", reason: answer.kind };
          return;
        }
        s.next = { kind: "notAsked" };
        s.timers.push(
          setTimeout(() => void askNext({ s }), timing.reconnectRetryMs),
        );
        return;
      }
    }
  };

  const enterPhase = ({
    s,
    phase,
  }: {
    s: Session;
    phase: SwitchPhase;
  }): void => {
    if (session !== s) return;
    s.phase = phase;
    switch (phase) {
      case "early":
      case "switchWindow":
        return;
      case "openNext":
        if (s.next.kind === "leased") void openNext({ s });
        return;
      case "hardSwitch":
        if (s.next.kind === "ready") {
          switchLease({ s, trigger: "hard" });
        } else if (s.next.kind !== "quotaExceeded") {
          log.warn(
            { leaseId: s.current.lease.leaseId, next: s.next.kind },
            "No next lease ready at the hard switch",
          );
        }
        return;
    }
  };

  function startSession({ current }: { current: LiveLease }): Session {
    const s: Session = {
      current,
      next: { kind: "notAsked" },
      phase: "early",
      timers: [],
    };
    const at = ({ time, run }: { time: number; run: () => void }) => {
      s.timers.push(setTimeout(run, Math.max(0, time - Date.now())));
    };
    const { endsAt } = current;
    at({
      time: endsAt - timing.nextLeaseBeforeEndMs,
      run: () => void askNext({ s }),
    });
    at({
      time: endsAt - timing.switchWindowMs - timing.openBeforeSwitchMs,
      run: () => enterPhase({ s, phase: "openNext" }),
    });
    at({
      time: endsAt - timing.switchWindowMs,
      run: () => enterPhase({ s, phase: "switchWindow" }),
    });
    at({
      time: endsAt - timing.hardSwitchBeforeEndMs,
      run: () => enterPhase({ s, phase: "hardSwitch" }),
    });
    return s;
  }

  const disconnect = ({ s, reason }: { s: Session; reason: string }): void => {
    if (session !== s) return;
    endSession({ s, reason });
    forgetSplits();
    closeLive({ live: s.current, reason });
    log.warn({ leaseId: s.current.lease.leaseId, reason }, "STT disconnected");
  };

  const stopQuotaExceeded = async ({
    s,
    reason,
  }: {
    s: Session;
    reason: TranscriptionStop;
  }): Promise<void> => {
    const started = generation;
    endSession({ s, reason });
    log.info(
      { leaseId: s.current.lease.leaseId, reason },
      "Lease ran out and no next lease was granted",
    );
    await finishAll({ live: s.current });
    flushBoth();
    if (started !== generation) return;
    events.onQuotaExceeded(reason);
  };

  const restartOnNewLease = async ({
    s,
    reason,
    endOld,
  }: {
    s: Session;
    reason: string;
    endOld: boolean;
  }): Promise<void> => {
    const started = generation;
    endSession({ s, reason });
    log.warn(
      { leaseId: s.current.lease.leaseId, next: s.next.kind, reason },
      "Restarting both audio streams on a new lease",
    );
    await finishAll({ live: s.current });
    if (endOld) {
      endLease({
        lease: s.current.lease,
        seconds: secondsUsed(s.current),
        reason,
      });
    }
    flushBoth();
    if (started !== generation) return;

    const answer = await requestLease();
    if (started !== generation) {
      if (answer.kind === "lease") {
        endLease({
          lease: answer.lease,
          seconds: noSeconds,
          reason: "closed while renewing",
        });
      }
      return;
    }
    if (answer.kind === "quotaExceeded") {
      events.onQuotaExceeded(answer.reason);
      return;
    }
    if (answer.kind !== "lease") return;
    try {
      const next = await openLease({ lease: answer.lease });
      if (started !== generation) {
        closeLive({ live: next, reason: "closed while renewing" });
        return;
      }
      session = startSession({ current: next });
      forgetSplits();
    } catch (err) {
      log.error({ err }, "STT could not continue on a new lease");
    }
  };

  const leaseRanOut = async ({ s }: { s: Session }): Promise<void> => {
    if (session !== s) return;
    switch (s.next.kind) {
      case "ready":
        switchLease({ s, trigger: "leaseRanOut" });
        return;
      case "quotaExceeded":
        await stopQuotaExceeded({ s, reason: s.next.reason });
        return;
      case "notAsked":
      case "asking":
      case "leased":
      case "opening":
      case "unavailable":
        await restartOnNewLease({
          s,
          reason: "lease ran out",
          endOld: false,
        });
        return;
    }
  };

  const onStreamText = ({
    leaseId,
    stream,
    text,
  }: {
    leaseId: LeaseId;
    stream: AudioStream;
    text: string;
  }): void => {
    const drain = draining[stream];
    if (drain?.leaseId === leaseId) {
      assemble({ stream, input: { kind: "text", text } });
      return;
    }
    if (currentLeaseId() !== leaseId) return;
    if (drain) {
      drain.queue.push({ kind: "text", text });
      return;
    }
    assemble({ stream, input: { kind: "text", text } });
  };

  const onStreamEndpoint = ({
    leaseId,
    stream,
  }: {
    leaseId: LeaseId;
    stream: AudioStream;
  }): void => {
    const drain = draining[stream];
    if (drain?.leaseId === leaseId) {
      assemble({ stream, input: { kind: "endpoint" } });
      return;
    }
    const s = session;
    if (!s || s.current.lease.leaseId !== leaseId) return;
    if (drain) {
      drain.queue.push({ kind: "endpoint" });
      return;
    }
    assemble({ stream, input: { kind: "endpoint" } });
    if (phaseRank[s.phase] >= phaseRank.switchWindow) {
      switchLease({ s, trigger: "endpoint" });
    }
  };

  const onStreamEnded = ({
    leaseId,
    stream,
    ending,
  }: {
    leaseId: LeaseId;
    stream: AudioStream;
    ending: StreamEnding;
  }): void => {
    const s = session;
    if (!s) return;
    if (s.next.kind === "ready" && s.next.live.lease.leaseId === leaseId) {
      const reason = `next lease's ${stream} ended before the switch: ${ending.kind}`;
      log.warn(
        { leaseId: s.current.lease.leaseId, nextLeaseId: leaseId },
        reason,
      );
      abandonNext({ s, reason });
      return;
    }
    if (s.current.lease.leaseId !== leaseId) return;
    switch (ending.kind) {
      case "leaseExpired":
        void leaseRanOut({ s });
        return;
      case "finished":
        disconnect({ s, reason: `${stream} finished unexpectedly` });
        return;
      case "refused":
        disconnect({
          s,
          reason: `${stream} refused: ${ending.errorCode} ${ending.errorType ?? ""}`,
        });
        return;
      case "dropped":
        void restartOnNewLease({
          s,
          reason: `${stream} dropped and did not come back: ${ending.closeCode} ${ending.reason}`,
          endOld: true,
        });
        return;
    }
  };

  async function openLease({ lease }: { lease: Lease }): Promise<LiveLease> {
    const { leaseId } = lease;
    const endsAt = Date.now() + lease.leaseSeconds * 1000;
    const opening = await Promise.allSettled(
      audioStreams.map((stream) =>
        openSonioxStream({
          url: sonioxUrl,
          apiKey: lease.keys[stream],
          label: `${leaseId}:${stream}`,
          timing,
          events: {
            onText: (text) => onStreamText({ leaseId, stream, text }),
            onEndpoint: () => onStreamEndpoint({ leaseId, stream }),
            onEnded: (ending) => onStreamEnded({ leaseId, stream, ending }),
          },
        }),
      ),
    );
    const [me, them] = opening;
    if (me?.status === "fulfilled" && them?.status === "fulfilled") {
      const streams = { me: me.value, them: them.value };
      if (streams.me.isOpen() && streams.them.isOpen()) {
        return { lease, streams, endsAt };
      }
    }

    const opened = {
      me: me?.status === "fulfilled" ? me.value : undefined,
      them: them?.status === "fulfilled" ? them.value : undefined,
    };
    const seconds = secondsUsed({ lease, streams: opened });
    opened.me?.close();
    opened.them?.close();
    endLease({ lease, seconds, reason: "streams failed to open" });
    const failure = opening.find((result) => result.status === "rejected");
    throw failure?.reason instanceof Error
      ? failure.reason
      : new Error("Soniox streams closed while opening");
  }

  const finishLive = async (): Promise<void> => {
    const s = session;
    if (!s) {
      await Promise.all(drainsInFlight);
      return;
    }
    endSession({ s, reason: "stopped" });
    await finishAll({ live: s.current });
    endLease({
      lease: s.current.lease,
      seconds: secondsUsed(s.current),
      reason: "stopped",
    });
  };

  const sendAudio = ({
    stream,
    data,
  }: {
    stream: AudioStream;
    data: string;
  }): void => {
    const current = session?.current;
    if (!current) throw new Error(notListening[stream]);
    if (!data) throw new Error("Invalid audio payload");
    current.streams[stream].sendAudio(Buffer.from(data, "base64"));
  };

  const stopSystemAudio = (): void => systemAudio.stop();

  return {
    async start(): Promise<StartResult> {
      generation += 1;
      const started = generation;
      if (session || drainsInFlight.size > 0) {
        await finishLive();
        flushBoth();
      }
      log.info("Starting STT on a new lease");
      const answer = await requestLease();
      if (answer.kind !== "lease") return answer;
      let next: LiveLease;
      try {
        next = await openLease({ lease: answer.lease });
      } catch (err) {
        return { kind: "failed", reason: errorMessage(err) };
      }
      if (started !== generation) {
        closeLive({ live: next, reason: "closed while starting" });
        return { kind: "cancelled" };
      }
      session = startSession({ current: next });
      forgetSplits();
      log.info({ leaseId: next.lease.leaseId }, "STT connected to Soniox");
      return { kind: "started" };
    },

    sendAudio,

    isListening,

    startSystemAudio(): Promise<boolean> {
      if (!isListening()) return Promise.resolve(false);
      return systemAudio.start({
        stillWanted: isListening,
        onAudio: (data) => {
          events.onSystemAudio(data);
          if (!isListening()) return;
          try {
            sendAudio({ stream: "them", data });
          } catch (err) {
            log.error(
              { err, leaseId: currentLeaseId() },
              "Error sending system audio",
            );
          }
        },
      });
    },

    stopSystemAudio,

    async stop(): Promise<void> {
      generation += 1;
      stopSystemAudio();
      await finishLive();
      flushBoth();
      forgetSplits();
      log.info("All STT sessions closed");
    },
  };
}
