import { spawn, type ChildProcessByStdio } from "child_process";
import type { Readable } from "stream";
import { logger } from "@/main/logger/logger";
import type { Windows } from "@/main/window/window-manager";
import {
  audioStreams,
  type AudioStream,
  type Lease,
  type LeaseAnswer,
  type LeaseClient,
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
};

type Refusal = Exclude<LeaseAnswer, { kind: "lease" }>;

type Utterance = {
  buffer: string;
  committed: number;
  timer: NodeJS.Timeout | null;
};

type SystemAudioProcess = ChildProcessByStdio<null, Readable, Readable>;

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

/** Live transcription straight to Soniox on WhisperAPP leases: the microphone ("Me") and system audio ("Them"). */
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
  let live: LiveLease | null = null;
  let generation = 0;
  let endingLease: Promise<void> = Promise.resolve();
  let systemAudioProc: SystemAudioProcess | null = null;
  const utterances: Record<Speaker, Utterance> = {
    Me: freshUtterance(),
    Them: freshUtterance(),
  };

  const isSessionActive = (): boolean => live !== null;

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
              leaseId: live?.lease.leaseId ?? null,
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

  const flushBoth = () => {
    for (const speaker of Object.values(speakerOf)) {
      const { timer } = utterances[speaker];
      if (timer) clearTimeout(timer);
      flushCompletion({ speaker, sendToUI: true });
      utterances[speaker] = freshUtterance();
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

  const refusalError = ({ refusal }: { refusal: Refusal }): Error => {
    switch (refusal.kind) {
      case "quotaExceeded":
        return new Error(`STT audio quota exceeded until ${refusal.resetAt}`);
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
    if (answer.kind === "quotaExceeded") {
      callbacks?.onQuotaExceeded(answer.resetAt);
    }
    return answer;
  };

  const disconnect = ({
    current,
    reason,
  }: {
    current: LiveLease;
    reason: string;
  }): void => {
    if (live !== current) return;
    live = null;
    resetCommitted();
    const seconds = secondsUsed(current);
    audioStreams.forEach((stream) => current.streams[stream].close());
    log.warn({ leaseId: current.lease.leaseId, reason }, "STT disconnected");
    endLease({ lease: current.lease, seconds, reason });
  };

  const renewLease = async ({
    current,
  }: {
    current: LiveLease;
  }): Promise<void> => {
    if (live !== current) return;
    live = null;
    const started = generation;
    log.info({ leaseId: current.lease.leaseId }, "Lease ran out");
    await Promise.all(
      audioStreams.map((stream) => current.streams[stream].finish()),
    );
    flushBoth();
    if (started !== generation) return;

    const answer = await requestLease();
    if (started !== generation) {
      if (answer.kind === "lease") {
        endLease({
          lease: answer.lease,
          seconds: { me: 0, them: 0 },
          reason: "closed while renewing",
        });
      }
      return;
    }
    if (answer.kind !== "lease") return;
    try {
      const next = await openLease({ lease: answer.lease });
      if (started !== generation) {
        audioStreams.forEach((stream) => next.streams[stream].close());
        endLease({
          lease: answer.lease,
          seconds: secondsUsed(next),
          reason: "closed while renewing",
        });
        return;
      }
      live = next;
    } catch (err) {
      log.error({ err }, "STT could not continue on a new lease");
    }
  };

  const onStreamEnded = ({
    lease,
    stream,
    ending,
  }: {
    lease: Lease;
    stream: AudioStream;
    ending: StreamEnding;
  }): void => {
    const current = live;
    if (!current || current.lease.leaseId !== lease.leaseId) return;
    switch (ending.kind) {
      case "leaseExpired":
        void renewLease({ current });
        return;
      case "finished":
        disconnect({ current, reason: `${stream} finished unexpectedly` });
        return;
      case "refused":
        disconnect({
          current,
          reason: `${stream} refused: ${ending.errorCode} ${ending.errorType ?? ""}`,
        });
        return;
      case "dropped":
        disconnect({
          current,
          reason: `${stream} dropped: ${ending.closeCode} ${ending.reason}`,
        });
        return;
    }
  };

  const openLease = async ({ lease }: { lease: Lease }): Promise<LiveLease> => {
    const opening = await Promise.allSettled(
      audioStreams.map((stream) =>
        openSonioxStream({
          url: sonioxUrl,
          apiKey: lease.keys[stream],
          label: `${lease.leaseId}:${stream}`,
          timing,
          events: {
            onText: (text) =>
              onPartial({ speaker: speakerOf[stream], textChunk: text }),
            onEndpoint: () => onTurnComplete(speakerOf[stream]),
            onEnded: (ending) => onStreamEnded({ lease, stream, ending }),
          },
        }),
      ),
    );
    const [me, them] = opening;
    if (me?.status === "fulfilled" && them?.status === "fulfilled") {
      const streams = { me: me.value, them: them.value };
      if (streams.me.isOpen() && streams.them.isOpen()) {
        return { lease, streams };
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
  };

  const finishLive = async (): Promise<void> => {
    const current = live;
    live = null;
    if (!current) return;
    await Promise.all(
      audioStreams.map((stream) => current.streams[stream].finish()),
    );
    endLease({
      lease: current.lease,
      seconds: secondsUsed(current),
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
    const current = live;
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
      if (live) {
        await finishLive();
        flushBoth();
      }
      log.info({ language: effectiveLanguage }, "Starting STT on a new lease");
      const answer = await requestLease();
      if (answer.kind !== "lease") throw refusalError({ refusal: answer });
      const next = await openLease({ lease: answer.lease });
      if (started !== generation) {
        audioStreams.forEach((stream) => next.streams[stream].close());
        endLease({
          lease: answer.lease,
          seconds: secondsUsed(next),
          reason: "closed while starting",
        });
        throw new Error("STT start was cancelled by a stop");
      }
      live = next;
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
        { leaseId: live?.lease.leaseId ?? null },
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
                { err, leaseId: live?.lease.leaseId ?? null },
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
