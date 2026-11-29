import { spawn, type ChildProcessByStdio } from "child_process";
import { randomUUID } from "crypto";
import type { Readable } from "stream";
import WebSocket from "ws";
import { z } from "zod";
import type { ReadCurrentUser } from "@/main/db/current-user";
import { logger } from "@/main/logger/logger";
import type { Windows } from "@/main/window/window-manager";

const log = logger.child({ module: "SttService" });

const DB_FALLBACK_MS = 3000;
const DEFAULT_MIME_TYPE = "audio/pcm;rate=16000";
const QUOTA_CLOSE_CODE = 4429;

function rawDataText({ raw }: { raw: WebSocket.RawData }): string {
  if (Buffer.isBuffer(raw)) return raw.toString();
  if (Array.isArray(raw)) return Buffer.concat(raw).toString();
  return Buffer.from(raw).toString();
}

export type Speaker = "Me" | "Them";
type RelayStream = "me" | "them";

const RelayMessageSchema = z.object({
  type: z.string().optional(),
  stream: z.string().optional(),
  speaker: z.string().optional(),
  text: z.string().optional(),
  promptTokens: z.number().optional(),
  candidateTokens: z.number().optional(),
  message: z.string().optional(),
  code: z.string().optional(),
});

export type RelayMessage = z.infer<typeof RelayMessageSchema>;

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
  relayUrl: string;
  maxUtteranceChars: number;
  languageOverride: string | undefined;
  systemAudioPath: () => string;
  currentUser: ReadCurrentUser;
  windows: Pick<Windows, "send">;
};

export type SttService = ReturnType<typeof createSttService>;

type RelayConnection = {
  socket: WebSocket;
  relaySessionId: string | null;
  ready: boolean;
};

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

/** Live transcription through the STT relay: the microphone ("Me") and system audio ("Them"). */
export function createSttService({
  relayUrl,
  maxUtteranceChars,
  languageOverride,
  systemAudioPath,
  currentUser,
  windows,
}: SttServiceDependencies) {
  let callbacks: SttCallbacks | null = null;
  let connection: RelayConnection | null = null;
  let systemAudioProc: SystemAudioProcess | null = null;
  const utterances: Record<Speaker, Utterance> = {
    Me: freshUtterance(),
    Them: freshUtterance(),
  };

  const relaySessionId = () => connection?.relaySessionId ?? null;

  const isSessionActive = (): boolean => connection?.ready === true;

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
              relaySessionId: relaySessionId(),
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

  const teardownConnection = () => {
    connection = null;
    utterances.Me.committed = 0;
    utterances.Them.committed = 0;
  };

  const closeRelayConnection = ({ sendClose }: { sendClose: boolean }) => {
    const current = connection;
    if (!current) return;
    const { socket } = current;

    if (sendClose && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(
          JSON.stringify({ type: "CLOSE", sessionId: current.relaySessionId }),
        );
      } catch (err) {
        log.warn(
          { err, relaySessionId: current.relaySessionId },
          "Failed to notify relay about close",
        );
      }
    }
    try {
      socket.close();
    } catch (err) {
      log.warn(
        { err, relaySessionId: current.relaySessionId },
        "Error while closing relay socket",
      );
    }
    teardownConnection();
  };

  const onRelayMessage = ({
    own,
    message,
    settle,
  }: {
    own: RelayConnection;
    message: RelayMessage;
    settle: (error?: Error) => void;
  }) => {
    const streamId = (message.stream || message.speaker || "").toLowerCase();
    const speaker: Speaker = streamId === "them" ? "Them" : "Me";

    switch (message.type) {
      case "CONNECTED":
        own.ready = true;
        settle();
        break;
      case "PARTIAL":
        if (message.text && message.text !== "<noise>")
          onPartial({ speaker, textChunk: message.text });
        break;
      case "TURN_COMPLETE":
        onTurnComplete(speaker);
        break;
      case "USAGE":
        log.info(
          {
            relaySessionId: own.relaySessionId,
            speaker,
            tokensIn: message.promptTokens,
            tokensOut: message.candidateTokens,
          },
          "Stream usage",
        );
        break;
      case "ERROR":
        log.error(
          {
            relaySessionId: own.relaySessionId,
            code: message.code,
            relayMessage: message.message,
          },
          "Relay error",
        );
        if (!own.ready) settle(new Error(message.message || "Relay error"));
        break;
      case "CLOSED":
        log.info(
          { relaySessionId: own.relaySessionId, stream: streamId || "all" },
          "Relay closed stream",
        );
        break;
      case "ACK":
        break;
      case undefined:
      default:
        log.info(
          { relaySessionId: own.relaySessionId, type: message.type },
          "Relay event",
        );
    }
  };

  const openRelayConnection = ({
    language,
  }: {
    language: string;
  }): Promise<void> => {
    if (connection) closeRelayConnection({ sendClose: false });

    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (error) reject(error);
        else resolve();
      };

      log.info({ relayUrl, language }, "Connecting to STT relay");

      const user = currentUser();
      if (user.kind !== "signedIn") {
        const error = new Error(
          "STT relay connection blocked: missing authenticated session",
        );
        log.error({ err: error }, "STT relay connection blocked");
        settle(error);
        return;
      }

      const socket = new WebSocket(relayUrl, {
        headers: { "X-Session-UUID": user.sessionUuid },
      });
      const own: RelayConnection = {
        socket,
        relaySessionId: null,
        ready: false,
      };
      connection = own;
      const isCurrent = () => connection === own;

      socket.on("open", () => {
        own.relaySessionId = randomUUID();
        try {
          socket.send(
            JSON.stringify({
              type: "OPEN",
              sessionId: own.relaySessionId,
              streams: ["me", "them"],
            }),
          );
        } catch (err) {
          log.error(
            { err, relaySessionId: own.relaySessionId },
            "Failed to send OPEN payload to relay",
          );
          settle(err instanceof Error ? err : new Error(String(err)));
        }
      });

      socket.on("message", (raw: WebSocket.RawData) => {
        if (!isCurrent()) {
          log.debug(
            { relaySessionId: own.relaySessionId },
            "Ignoring a message from an old relay socket",
          );
          return;
        }
        let json: unknown;
        try {
          json = JSON.parse(rawDataText({ raw }));
        } catch (err) {
          log.warn(
            { err, relaySessionId: own.relaySessionId },
            "Failed to parse relay payload",
          );
          return;
        }
        const parsed = RelayMessageSchema.safeParse(json);
        if (!parsed.success) {
          log.warn(
            {
              relaySessionId: own.relaySessionId,
              issues: z.prettifyError(parsed.error),
            },
            "Ignoring relay payload of unexpected shape",
          );
          return;
        }
        onRelayMessage({ own, message: parsed.data, settle });
      });

      socket.on("error", (err: Error) => {
        log.error(
          { err, relaySessionId: own.relaySessionId },
          "Relay socket error",
        );
        if (!own.ready) settle(err);
      });

      socket.on("close", (code: number, reason: Buffer) => {
        const reasonStr = reason.toString() || "";
        log.info(
          {
            relaySessionId: own.relaySessionId,
            code,
            reason: reasonStr,
            current: isCurrent(),
          },
          "Relay socket closed",
        );
        if (!own.ready)
          settle(new Error("Relay connection closed before ready"));
        if (!isCurrent()) return;

        if (code === QUOTA_CLOSE_CODE) {
          const resetAt =
            reasonStr.match(/resetAt=([^\s]+)/)?.[1] ??
            new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
          log.info(
            { relaySessionId: own.relaySessionId, resetAt },
            "STT quota exceeded",
          );
          callbacks?.onQuotaExceeded(resetAt);
        }
        if (isCurrent()) teardownConnection();
      });
    });
  };

  const sendRelayAudio = ({
    stream,
    data,
    mimeType,
  }: {
    stream: RelayStream;
    data: string;
    mimeType: string;
  }) => {
    const current = connection;
    if (!current || current.socket.readyState !== WebSocket.OPEN) {
      throw new Error("Relay connection not ready");
    }
    if (!data) {
      throw new Error("Invalid audio payload");
    }
    try {
      current.socket.send(
        JSON.stringify({
          type: "AUDIO",
          sessionId: current.relaySessionId,
          stream,
          mimeType,
          data,
        }),
      );
    } catch (err) {
      log.error(
        { err, relaySessionId: current.relaySessionId, stream },
        "Failed to send audio to relay",
      );
      throw err;
    }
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
      log.info({ language: effectiveLanguage }, "Initializing STT relay");
      await openRelayConnection({ language: effectiveLanguage });
      log.info({ relaySessionId: relaySessionId() }, "STT relay connected");
    },

    async sendMicAudioContent({ data, mimeType }: AudioContent): Promise<void> {
      if (!isSessionActive()) throw new Error("User STT session not active");
      sendRelayAudio({
        stream: "me",
        data,
        mimeType: mimeType || DEFAULT_MIME_TYPE,
      });
    },

    async sendSystemAudioContent({
      data,
      mimeType,
    }: AudioContent): Promise<{ success: true }> {
      if (!isSessionActive()) throw new Error("Them STT session not active");
      sendRelayAudio({
        stream: "them",
        data,
        mimeType: mimeType || DEFAULT_MIME_TYPE,
      });
      return { success: true };
    },

    async startMacOSAudioCapture(): Promise<boolean> {
      if (process.platform !== "darwin" || !isSessionActive()) return false;

      await killExistingSystemAudioDump();
      log.info(
        { relaySessionId: relaySessionId() },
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
              sendRelayAudio({
                stream: "them",
                data: base64Data,
                mimeType: DEFAULT_MIME_TYPE,
              });
            } catch (err) {
              log.error(
                { err, relaySessionId: relaySessionId() },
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
      stopMacOSAudioCapture();
      for (const speaker of ["Me", "Them"] as const) {
        const { timer } = utterances[speaker];
        if (timer) clearTimeout(timer);
        utterances[speaker] = freshUtterance();
      }
      closeRelayConnection({ sendClose: true });
      log.info("All STT sessions closed");
    },
  };
}
