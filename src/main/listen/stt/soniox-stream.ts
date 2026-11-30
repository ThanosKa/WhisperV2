import WebSocket from "ws";
import { z } from "zod";
import { logger } from "@/main/logger/logger";
import type { SttTiming } from "./stt-timing";

const log = logger.child({ module: "SonioxStream" });

const END_TOKEN = "<end>";
const LEASE_EXPIRED_ERROR = "temp_api_key_session_expired";

const sonioxConfig = {
  model: "stt-rt-v6",
  audio_format: "pcm_s16le",
  sample_rate: 16_000,
  num_channels: 1,
  enable_speaker_diarization: false,
  enable_language_identification: true,
  language_hints: ["en", "es", "it", "de", "fr", "el", "pt", "nl"],
  enable_endpoint_detection: true,
  enable_reconnect: true,
};

const TokenSchema = z.object({
  text: z.string(),
  is_final: z.boolean().optional(),
});

const SonioxMessageSchema = z.object({
  tokens: z.array(TokenSchema).optional(),
  finished: z.boolean().optional(),
  error_code: z.number().optional(),
  error_type: z.string().optional(),
  error_message: z.string().optional(),
});

/** Why a Soniox stream closed. */
export type StreamEnding =
  | { kind: "finished" }
  | { kind: "leaseExpired" }
  | {
      kind: "refused";
      errorCode: number;
      errorType: string | undefined;
      message: string | undefined;
    }
  | { kind: "dropped"; closeCode: number; reason: string };

/** What a Soniox stream reports to its owner. */
export type SonioxStreamEvents = {
  onText: (text: string) => void;
  onEndpoint: () => void;
  onEnded: (ending: StreamEnding) => void;
};

/** One open WebSocket to Soniox for one audio stream. */
export type SonioxStream = {
  sendAudio: (audio: Buffer) => void;
  finish: () => Promise<void>;
  close: () => void;
  isOpen: () => boolean;
  secondsOpen: () => number;
};

function rawDataText({ raw }: { raw: WebSocket.RawData }): string {
  if (Buffer.isBuffer(raw)) return raw.toString();
  if (Array.isArray(raw)) return Buffer.concat(raw).toString();
  return Buffer.from(raw).toString();
}

function endingOfError({
  errorCode,
  errorType,
  errorMessage,
}: {
  errorCode: number;
  errorType: string | undefined;
  errorMessage: string | undefined;
}): StreamEnding {
  if (errorType === LEASE_EXPIRED_ERROR) return { kind: "leaseExpired" };
  return { kind: "refused", errorCode, errorType, message: errorMessage };
}

function createTranscript({
  onText,
  onEndpoint,
}: Pick<SonioxStreamEvents, "onText" | "onEndpoint">) {
  let finalText = "";
  let shown = "";

  const show = (text: string) => {
    if (!text.trim() || text === shown) return;
    shown = text;
    onText(text);
  };

  return (tokens: z.infer<typeof TokenSchema>[]) => {
    let pending = "";
    for (const token of tokens) {
      if (token.text === END_TOKEN) {
        if (!token.is_final) continue;
        show(finalText);
        onEndpoint();
        finalText = "";
        shown = "";
        pending = "";
        continue;
      }
      if (token.is_final) finalText += token.text;
      else pending += token.text;
    }
    show(finalText + pending);
  };
}

/**
 * Opens one Soniox stream with a temporary key, sends the relay's config plus `enable_reconnect`,
 * and resolves once the config is sent. The key goes on the upgrade request:
 * https://soniox.com/docs/authentication/migrate-websocket-authentication
 */
export function openSonioxStream({
  url,
  apiKey,
  label,
  timing,
  events,
}: {
  url: string;
  apiKey: string;
  label: string;
  timing: Pick<
    SttTiming,
    "pingIntervalMs" | "handshakeTimeoutMs" | "finishTimeoutMs"
  >;
  events: SonioxStreamEvents;
}): Promise<SonioxStream> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, {
      handshakeTimeout: timing.handshakeTimeoutMs,
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const onTokens = createTranscript(events);
    let opened = false;
    let openedAt = 0;
    let closedAt: number | null = null;
    let lastAudioAt = 0;
    let ending: StreamEnding | null = null;
    let keepalive: NodeJS.Timeout | null = null;
    const closeWaiters: (() => void)[] = [];

    const stopKeepalive = () => {
      if (keepalive) clearInterval(keepalive);
      keepalive = null;
    };

    const isOpen = () => socket.readyState === WebSocket.OPEN;

    const send = (data: string | Buffer) => {
      if (!isOpen()) return;
      try {
        socket.send(data);
      } catch (err) {
        log.warn({ err, label }, "Failed to send to Soniox");
      }
    };

    const onMessage = (raw: WebSocket.RawData) => {
      let json: unknown;
      try {
        json = JSON.parse(rawDataText({ raw }));
      } catch (err) {
        log.warn({ err, label }, "Ignoring a Soniox message that is not JSON");
        return;
      }
      const parsed = SonioxMessageSchema.safeParse(json);
      if (!parsed.success) {
        log.warn(
          { label, issues: z.prettifyError(parsed.error) },
          "Ignoring a Soniox message of unexpected shape",
        );
        return;
      }
      const message = parsed.data;
      if (message.error_code !== undefined) {
        ending = endingOfError({
          errorCode: message.error_code,
          errorType: message.error_type,
          errorMessage: message.error_message,
        });
        log.warn(
          {
            label,
            errorCode: message.error_code,
            errorType: message.error_type,
            errorMessage: message.error_message,
          },
          "Soniox ended the stream with an error",
        );
        return;
      }
      if (message.tokens?.length) onTokens(message.tokens);
      if (message.finished === true) ending ??= { kind: "finished" };
    };

    const stream: SonioxStream = {
      sendAudio: (audio) => {
        if (audio.length === 0) return;
        lastAudioAt = Date.now();
        send(audio);
      },
      finish: () =>
        new Promise<void>((done) => {
          if (socket.readyState === WebSocket.CLOSED) {
            done();
            return;
          }
          stopKeepalive();
          const timer = setTimeout(() => {
            log.warn({ label }, "Soniox did not finish in time; closing");
            socket.terminate();
          }, timing.finishTimeoutMs);
          closeWaiters.push(() => {
            clearTimeout(timer);
            done();
          });
          send("");
        }),
      close: () => {
        stopKeepalive();
        if (socket.readyState !== WebSocket.CLOSED) socket.terminate();
      },
      isOpen,
      secondsOpen: () =>
        opened ? ((closedAt ?? Date.now()) - openedAt) / 1000 : 0,
    };

    socket.on("open", () => {
      opened = true;
      openedAt = Date.now();
      lastAudioAt = openedAt;
      try {
        socket.send(JSON.stringify(sonioxConfig));
      } catch (err) {
        socket.terminate();
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      keepalive = setInterval(() => {
        if (Date.now() - lastAudioAt >= timing.pingIntervalMs) {
          send(JSON.stringify({ type: "keepalive" }));
        }
      }, timing.pingIntervalMs);
      log.info({ label }, "Soniox stream open");
      resolve(stream);
    });

    socket.on("message", onMessage);

    socket.on("error", (err: Error) => {
      log.warn({ err, label, opened }, "Soniox socket error");
      if (!opened) reject(err);
    });

    socket.on("close", (code: number, reason: Buffer) => {
      stopKeepalive();
      closedAt = Date.now();
      const final: StreamEnding = ending ?? {
        kind: "dropped",
        closeCode: code,
        reason: reason.toString(),
      };
      log.info({ label, code, ending: final.kind }, "Soniox stream closed");
      if (!opened) {
        reject(new Error(`Soniox stream closed before it opened (${code})`));
        return;
      }
      closeWaiters.splice(0).forEach((waiter) => waiter());
      events.onEnded(final);
    });
  });
}
