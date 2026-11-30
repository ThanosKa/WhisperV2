import { spawn, type ChildProcessByStdio } from "child_process";
import type { Readable } from "stream";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Windows } from "@/main/window/window-manager";
import {
  audioStreams,
  type AudioStream,
  type Lease,
  type LeaseAnswer,
  type LeaseClient,
  type LeaseId,
  type StreamSeconds,
} from "./lease-client";
import {
  openSonioxStream,
  type SonioxStream,
  type StreamEnding,
} from "./soniox-stream";
import type { SttTiming } from "./stt-timing";

const log = logger.child({ module: "SttService" });

const DB_FALLBACK_MS = 3000;

export type Speaker = "Me" | "Them";

const speakerOf: Record<AudioStream, Speaker> = { me: "Me", them: "Them" };

export type AudioContent = { data: string; mimeType?: string | undefined };

export type SttCallbacks = {
  onTranscriptionComplete: ({
    speaker,
    text,
  }: {
    speaker: Speaker;
    text: string;
  }) => void;
  onQuotaExceeded: (resetAt: string) => void;
};

export type SttServiceDependencies = {
  leaseClient: Pick<LeaseClient, "request" | "end">;
  sonioxUrl: string;
  timing: SttTiming;
  maxUtteranceChars: number;
  languageOverride: string | undefined;
  systemAudioPath: () => string;
  windows: Pick<Windows, "send">;
};

export type SttService = ReturnType<typeof createSttService>;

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
  | { kind: "quotaExceeded"; resetAt: string }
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

type Refusal = Exclude<LeaseAnswer, { kind: "lease" }>;

type Utterance = {
  buffer: string;
  committed: number;
  timer: NodeJS.Timeout | null;
};

type SystemAudioProcess = ChildProcessByStdio<null, Readable, Readable>;

const noSeconds: StreamSeconds = { me: 0, them: 0 };

const freshUtterance = (): Utterance => ({
  buffer: "",
  committed: 0,
  timer: null,
});

function convertStereoToMono(stereoBuffer: Buffer): Buffer {
  const samples = stereoBuffer.length / 4;
  const monoBuffer = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    monoBuffer.writeInt16LE(stereoBuffer.readInt16LE(i * 4), i * 2);
  }
  return monoBuffer;
}

function killExistingSystemAudioDump(): Promise<void> {
  return new Promise((resolve) => {
    log.info("Checking for existing SystemAudioDump processes");
    const killProc = spawn("pkill", ["-f", "SystemAudioDump"], {
      stdio: "ignore",
    });
    killProc.on("close", (code) => {
      log.info(
        code === 0
          ? "Killed existing SystemAudioDump processes"
          : "No existing SystemAudioDump processes found",
      );
      resolve();
    });
    killProc.on("error", (err) => {
      log.info(
        { err },
        "Error checking for existing SystemAudioDump processes (this is normal)",
      );
      resolve();
    });
    setTimeout(() => {
      killProc.kill();
      resolve();
    }, 2000);
  });
}

/**
 * Live transcription straight to Soniox on WhisperAPP leases: the microphone ("Me") and system audio ("Them").
 * Before a lease ends it takes the next one and moves both audio streams to it at a pause (an `<end>` token),
 * or hard just before the end; the old streams finish on their own and their last text lands before the new text.
 */
/** The lease was refused for the audio quota; asking again will not help until `resetAt`. */
export class SttQuotaExceededError extends Error {
  constructor({ resetAt }: { resetAt: string }) {
    super(`STT audio quota exceeded until ${resetAt}`);
    this.name = "SttQuotaExceededError";
  }
}

export function createSttService({
  leaseClient,
  sonioxUrl,
  timing,
  maxUtteranceChars,
  languageOverride,
  systemAudioPath,
  windows,
}: SttServiceDependencies) {
  let callbacks: SttCallbacks | null = null;
  let session: Session | null = null;
  let generation = 0;
  let endingLease: Promise<void> = Promise.resolve();
  let systemAudioProc: SystemAudioProcess | null = null;
  const utterances: Record<Speaker, Utterance> = {
    Me: freshUtterance(),
    Them: freshUtterance(),
  };
  const draining: Record<Speaker, Drain | null> = { Me: null, Them: null };
  const drainsInFlight = new Set<Promise<void>>();

  const isSessionActive = (): boolean => session !== null;

  const currentLeaseId = (): LeaseId | null =>
    session?.current.lease.leaseId ?? null;

  const emitFinalUtterance = ({
    speaker,
    text,
    sendToUI,
  }: {
    speaker: Speaker;
    text: string;
    sendToUI: boolean;
  }) => {
    const finalText = text.trim();
    if (!finalText) return;
    callbacks?.onTranscriptionComplete({ speaker, text: finalText });
    if (sendToUI) {
      windows.send({
        window: "listen",
        channel: "stt-update",
        args: [
          {
            speaker,
            text: finalText,
            isPartial: false,
            isFinal: true,
            timestamp: Date.now(),
          },
        ],
      });
    }
  };

  const flushCompletion = ({
    speaker,
    sendToUI,
  }: {
    speaker: Speaker;
    sendToUI: boolean;
  }) => {
    const utterance = utterances[speaker];
    const finalText = utterance.buffer.slice(utterance.committed).trim();
    if (!finalText) return;
    emitFinalUtterance({ speaker, text: finalText, sendToUI });
    utterances[speaker] = freshUtterance();
  };

  const findSplitIndex = ({
    text,
    startIdx,
  }: {
    text: string;
    startIdx: number;
  }): number => {
    const hardLimit = Math.min(text.length, startIdx + maxUtteranceChars);
    if (hardLimit <= startIdx) return startIdx;

    const window = text.slice(startIdx, hardLimit);
    const preferredMarkers = ["\n", ". ", "? ", "! ", "; ", ": ", ", ", " "];
    const minSplitOffset = Math.floor(maxUtteranceChars * 0.3);
    for (const marker of preferredMarkers) {
      const relativeIdx = window.lastIndexOf(marker);
      if (relativeIdx !== -1 && relativeIdx >= minSplitOffset) {
        return startIdx + relativeIdx + marker.length;
      }
    }
    return hardLimit;
  };

  const splitLongPartial = ({
    speaker,
    textChunk,
  }: {
    speaker: Speaker;
    textChunk: string;
  }): string => {
    const utterance = utterances[speaker];
    if (!maxUtteranceChars) {
      utterance.committed = 0;
      return textChunk;
    }

    let committedLength = Math.max(
      0,
      Math.min(utterance.committed, textChunk.length),
    );
    while (textChunk.length - committedLength > maxUtteranceChars) {
      const splitIndex = findSplitIndex({
        text: textChunk,
        startIdx: committedLength,
      });
      if (splitIndex <= committedLength) {
        committedLength = Math.min(
          textChunk.length,
          committedLength + maxUtteranceChars,
        );
      } else {
        const segment = textChunk.slice(committedLength, splitIndex).trim();
        committedLength = splitIndex;
        if (segment) {
          log.info(
            {
              leaseId: currentLeaseId(),
              speaker,
              chars: segment.length,
              limit: maxUtteranceChars,
            },
            "Forced utterance split",
          );
          emitFinalUtterance({ speaker, text: segment, sendToUI: true });
        }
      }
    }

    utterance.committed = committedLength;
    return textChunk.slice(committedLength);
  };

  const onPartial = ({
    speaker,
    textChunk,
  }: {
    speaker: Speaker;
    textChunk: string;
  }) => {
    const trimmed = textChunk.trim();
    if (!trimmed || trimmed === "<noise>" || trimmed === "<end>") return;

    const utterance = utterances[speaker];
    utterance.buffer = textChunk;
    const remainder = splitLongPartial({ speaker, textChunk });
    if (remainder) {
      windows.send({
        window: "listen",
        channel: "stt-update",
        args: [
          {
            speaker,
            text: remainder,
            isPartial: true,
            isFinal: false,
            timestamp: Date.now(),
          },
        ],
      });
    }

    if (utterance.timer) clearTimeout(utterance.timer);
    utterance.timer = setTimeout(
      () => flushCompletion({ speaker, sendToUI: false }),
      DB_FALLBACK_MS,
    );
  };

  const onTurnComplete = (speaker: Speaker) => {
    const { timer } = utterances[speaker];
    if (!timer) return;
    clearTimeout(timer);
    flushCompletion({ speaker, sendToUI: true });
  };

  const resetCommitted = () => {
    utterances.Me.committed = 0;
    utterances.Them.committed = 0;
  };

  const flushSpeaker = ({ speaker }: { speaker: Speaker }) => {
    const { timer } = utterances[speaker];
    if (timer) clearTimeout(timer);
    flushCompletion({ speaker, sendToUI: true });
    utterances[speaker] = freshUtterance();
  };

  const flushBoth = () => {
    for (const speaker of Object.values(speakerOf)) flushSpeaker({ speaker });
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
        if (answer.kind === "ended") {
          log.info({ leaseId, seconds, reason }, "Lease ended early");
        } else {
          log.warn({ leaseId, seconds, reason, answer }, "Lease end refused");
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

  const refusalError = ({ refusal }: { refusal: Refusal }): Error => {
    switch (refusal.kind) {
      case "quotaExceeded":
        return new SttQuotaExceededError({ resetAt: refusal.resetAt });
      case "leaseLimit":
        return new Error("STT lease refused: too many open leases");
      case "signedOut":
        return new Error("STT lease refused: missing or expired session");
      case "failed":
        return new Error(`STT lease failed: ${refusal.reason}`);
    }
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
    speaker,
    drain,
  }: {
    speaker: Speaker;
    drain: Drain;
  }): void => {
    if (draining[speaker] !== drain) return;
    draining[speaker] = null;
    flushSpeaker({ speaker });
    for (const event of drain.queue) {
      switch (event.kind) {
        case "text":
          onPartial({ speaker, textChunk: event.text });
          break;
        case "endpoint":
          onTurnComplete(speaker);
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
    const speaker = speakerOf[stream];
    const earlier = draining[speaker];
    if (earlier) releaseDrain({ speaker, drain: earlier });
    const drain: Drain = { leaseId: old.lease.leaseId, queue: [] };
    draining[speaker] = drain;
    const done: Promise<void> = old.streams[stream].finish().then(() => {
      releaseDrain({ speaker, drain });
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
        s.next = { kind: "quotaExceeded", resetAt: answer.resetAt };
        log.info(
          { leaseId: s.current.lease.leaseId, resetAt: answer.resetAt },
          "Next lease refused for quota; the current one runs to its end",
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
    resetCommitted();
    closeLive({ live: s.current, reason });
    log.warn({ leaseId: s.current.lease.leaseId, reason }, "STT disconnected");
  };

  const stopForQuota = async ({
    s,
    resetAt,
  }: {
    s: Session;
    resetAt: string;
  }): Promise<void> => {
    const started = generation;
    endSession({ s, reason: "quota exceeded" });
    log.info(
      { leaseId: s.current.lease.leaseId, resetAt },
      "Lease ran out and the quota is used up",
    );
    await finishAll({ live: s.current });
    flushBoth();
    if (started !== generation) return;
    callbacks?.onQuotaExceeded(resetAt);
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
      callbacks?.onQuotaExceeded(answer.resetAt);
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
      resetCommitted();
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
        await stopForQuota({ s, resetAt: s.next.resetAt });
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
    const speaker = speakerOf[stream];
    const drain = draining[speaker];
    if (drain?.leaseId === leaseId) {
      onPartial({ speaker, textChunk: text });
      return;
    }
    if (currentLeaseId() !== leaseId) return;
    if (drain) {
      drain.queue.push({ kind: "text", text });
      return;
    }
    onPartial({ speaker, textChunk: text });
  };

  const onStreamEndpoint = ({
    leaseId,
    stream,
  }: {
    leaseId: LeaseId;
    stream: AudioStream;
  }): void => {
    const speaker = speakerOf[stream];
    const drain = draining[speaker];
    if (drain?.leaseId === leaseId) {
      onTurnComplete(speaker);
      return;
    }
    const s = session;
    if (!s || s.current.lease.leaseId !== leaseId) return;
    if (drain) {
      drain.queue.push({ kind: "endpoint" });
      return;
    }
    onTurnComplete(speaker);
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
  }) => {
    const current = session?.current;
    if (!current) throw new Error("STT session not active");
    if (!data) throw new Error("Invalid audio payload");
    current.streams[stream].sendAudio(Buffer.from(data, "base64"));
  };

  const stopMacOSAudioCapture = (): void => {
    if (!systemAudioProc) return;
    log.info("Stopping SystemAudioDump");
    systemAudioProc.kill("SIGTERM");
    systemAudioProc = null;
  };

  return {
    setCallbacks(next: SttCallbacks): void {
      callbacks = next;
    },

    async initializeSttSessions({
      language,
    }: {
      language: string;
    }): Promise<void> {
      const effectiveLanguage = languageOverride || language || "en";
      generation += 1;
      const started = generation;
      if (session || drainsInFlight.size > 0) {
        await finishLive();
        flushBoth();
      }
      log.info({ language: effectiveLanguage }, "Starting STT on a new lease");
      const answer = await requestLease();
      if (answer.kind === "quotaExceeded") {
        callbacks?.onQuotaExceeded(answer.resetAt);
      }
      if (answer.kind !== "lease") throw refusalError({ refusal: answer });
      const next = await openLease({ lease: answer.lease });
      if (started !== generation) {
        closeLive({ live: next, reason: "closed while starting" });
        throw new Error("STT start was cancelled by a stop");
      }
      session = startSession({ current: next });
      resetCommitted();
      log.info({ leaseId: next.lease.leaseId }, "STT connected to Soniox");
    },

    async sendMicAudioContent({ data }: AudioContent): Promise<void> {
      if (!isSessionActive()) throw new Error("User STT session not active");
      sendAudio({ stream: "me", data });
    },

    async sendSystemAudioContent({
      data,
    }: AudioContent): Promise<{ success: true }> {
      if (!isSessionActive()) throw new Error("Them STT session not active");
      sendAudio({ stream: "them", data });
      return { success: true };
    },

    async startMacOSAudioCapture(): Promise<boolean> {
      if (process.platform !== "darwin" || !isSessionActive()) return false;

      await killExistingSystemAudioDump();
      log.info(
        { leaseId: currentLeaseId() },
        'Starting macOS audio capture for "Them"',
      );

      const path = systemAudioPath();
      log.info({ systemAudioPath: path }, "SystemAudioDump path");
      const proc = spawn(path, [], { stdio: ["ignore", "pipe", "pipe"] });
      systemAudioProc = proc;

      if (!proc.pid) {
        log.error({ systemAudioPath: path }, "Failed to start SystemAudioDump");
        return false;
      }
      log.info({ pid: proc.pid }, "SystemAudioDump started");

      const CHUNK_DURATION = 0.1;
      const SAMPLE_RATE = 16000;
      const BYTES_PER_SAMPLE = 2;
      const CHANNELS = 2;
      const CHUNK_SIZE =
        SAMPLE_RATE * BYTES_PER_SAMPLE * CHANNELS * CHUNK_DURATION;
      let audioBuffer = Buffer.alloc(0);

      proc.stdout.on("data", (data: Buffer) => {
        audioBuffer = Buffer.concat([audioBuffer, data]);
        while (audioBuffer.length >= CHUNK_SIZE) {
          const chunk = audioBuffer.subarray(0, CHUNK_SIZE);
          audioBuffer = audioBuffer.subarray(CHUNK_SIZE);
          const base64Data = convertStereoToMono(chunk).toString("base64");

          windows.send({
            window: "listen",
            channel: "system-audio-data",
            args: [{ data: base64Data }],
          });
          if (isSessionActive()) {
            try {
              sendAudio({ stream: "them", data: base64Data });
            } catch (err) {
              log.error(
                { err, leaseId: currentLeaseId() },
                "Error sending system audio",
              );
            }
          }
        }
      });
      proc.stderr.on("data", (data: Buffer) => {
        log.error({ stderr: data.toString() }, "SystemAudioDump stderr");
      });
      proc.on("close", (code) => {
        log.info({ code }, "SystemAudioDump process closed");
        systemAudioProc = null;
      });
      proc.on("error", (err) => {
        log.error({ err }, "SystemAudioDump process error");
        systemAudioProc = null;
      });
      return true;
    },

    stopMacOSAudioCapture,

    isSessionActive,

    async closeSessions(): Promise<void> {
      generation += 1;
      stopMacOSAudioCapture();
      await finishLive();
      flushBoth();
      resetCommitted();
      log.info("All STT sessions closed");
    },
  };
}
