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
  type: z.string().optional(),
  seq: z.number().optional(),
  reconnect_token: z.string().optional(),
  reconnect_url: z.string().optional(),
  last_request: z.number().optional(),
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

type ReconnectInfo = { token: string; url: string };

type ReconnectAttempt = {
  socket: WebSocket;
  succeed: (lastRequest: number) => void;
  fail: (err: Error) => void;
};

type Reconnecting = { startedAt: number; timer: NodeJS.Timeout | null };

type SentMessage = string | Buffer;

/**
 * Opens one Soniox stream with a temporary key, sends the relay's config plus `enable_reconnect`,
 * and resolves once the config is sent. The key goes on the upgrade request:
 * https://soniox.com/docs/authentication/migrate-websocket-authentication
 *
 * After a drop it reconnects to the `reconnect_url` Soniox sent, with the same key, retrying every
 * `reconnectRetryMs` inside `reconnectWindowMs`, then resends the audio Soniox had not received
 * (everything after its `last_request`). Audio sent during the drop is kept and resent too.
 * Only when the window passes does it report `dropped`.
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
    | "pingIntervalMs"
    | "handshakeTimeoutMs"
    | "finishTimeoutMs"
    | "reconnectRetryMs"
    | "reconnectWindowMs"
  >;
  events: SonioxStreamEvents;
}): Promise<SonioxStream> {
  return new Promise((resolve, reject) => {
    const headers = { Authorization: `Bearer ${apiKey}` };
    let socket = new WebSocket(url, {
      handshakeTimeout: timing.handshakeTimeoutMs,
      headers,
    });
    const onTokens = createTranscript(events);
    let opened = false;
    let openedAt = 0;
    let closedAt: number | null = null;
    let lastAudioAt = 0;
    let ending: StreamEnding | null = null;
    let keepalive: NodeJS.Timeout | null = null;
    let concluded = false;
    let closing = false;
    let finishing = false;
    let reconnectInfo: ReconnectInfo | null = null;
    let reconnecting: Reconnecting | null = null;
    let attempt: ReconnectAttempt | null = null;
    let lastSeq = 0;
    let sentBase = 0;
    const sent: SentMessage[] = [];
    const closeWaiters: (() => void)[] = [];

    const stopKeepalive = () => {
      if (keepalive) clearInterval(keepalive);
      keepalive = null;
    };

    const isOpen = () =>
      !concluded && !reconnecting && socket.readyState === WebSocket.OPEN;

    const send = (data: SentMessage) => {
      if (!isOpen()) return;
      try {
        socket.send(data);
      } catch (err) {
        log.warn({ err, label }, "Failed to send to Soniox");
      }
    };

    const conclude = (final: StreamEnding) => {
      if (concluded) return;
      concluded = true;
      stopKeepalive();
      if (reconnecting?.timer) clearTimeout(reconnecting.timer);
      reconnecting = null;
      attempt?.socket.terminate();
      attempt = null;
      closedAt = Date.now();
      log.info({ label, ending: final.kind }, "Soniox stream closed");
      closeWaiters.splice(0).forEach((waiter) => waiter());
      events.onEnded(final);
    };

    const resume = ({ lastRequest }: { lastRequest: number }) => {
      reconnecting = null;
      const acked = Math.min(Math.max(lastRequest - sentBase, 0), sent.length);
      const missed = sent.slice(acked);
      sent.splice(0, acked);
      sentBase += acked;
      lastAudioAt = Date.now();
      missed.forEach((message) => send(message));
      log.info(
        { label, lastRequest, resent: missed.length },
        "Soniox stream reconnected",
      );
    };

    const reconnectOnce = ({
      info,
      timeoutMs,
    }: {
      info: ReconnectInfo;
      timeoutMs: number;
    }) =>
      new Promise<number>((done, failed) => {
        const candidate = new WebSocket(info.url, {
          handshakeTimeout: timing.handshakeTimeoutMs,
          headers,
        });
        let timer: NodeJS.Timeout | null = null;
        const clear = () => {
          if (timer) clearTimeout(timer);
          timer = null;
        };
        const fail = (err: Error) => {
          clear();
          if (attempt?.socket === candidate) attempt = null;
          candidate.terminate();
          failed(err);
        };
        attempt = {
          socket: candidate,
          succeed: (lastRequest) => {
            clear();
            attempt = null;
            socket = candidate;
            done(lastRequest);
          },
          fail,
        };
        timer = setTimeout(
          () => fail(new Error("Soniox did not confirm the reconnect")),
          timeoutMs,
        );
        candidate.on("open", () => {
          candidate.send(
            JSON.stringify({
              type: "reconnect",
              reconnect_token: info.token,
              last_seq: lastSeq,
            }),
          );
        });
        watch(candidate);
      });

    const keepTrying = async ({
      startedAt,
      dropped,
    }: {
      startedAt: number;
      dropped: StreamEnding;
    }): Promise<void> => {
      const info = reconnectInfo;
      if (!reconnecting || concluded || !info) return;
      const left = timing.reconnectWindowMs - (Date.now() - startedAt);
      try {
        const lastRequest = await reconnectOnce({
          info,
          timeoutMs: Math.max(1, Math.min(timing.handshakeTimeoutMs, left)),
        });
        if (concluded) return;
        resume({ lastRequest });
      } catch (err) {
        if (!reconnecting || concluded) return;
        log.warn({ err, label }, "Soniox reconnect attempt failed");
        const nextAt = Date.now() + timing.reconnectRetryMs;
        if (nextAt - startedAt >= timing.reconnectWindowMs) {
          conclude(dropped);
          return;
        }
        reconnecting.timer = setTimeout(
          () => void keepTrying({ startedAt, dropped }),
          timing.reconnectRetryMs,
        );
      }
    };

    const onSocketClosed = ({
      code,
      reason,
    }: {
      code: number;
      reason: string;
    }) => {
      if (concluded) return;
      if (!opened) {
        concluded = true;
        closedAt = Date.now();
        reject(new Error(`Soniox stream closed before it opened (${code})`));
        return;
      }
      const dropped: StreamEnding = ending ?? {
        kind: "dropped",
        closeCode: code,
        reason,
      };
      if (ending || closing || finishing || !reconnectInfo) {
        conclude(dropped);
        return;
      }
      const startedAt = Date.now();
      reconnecting = { startedAt, timer: null };
      log.warn(
        { label, code, reason },
        "Soniox stream dropped; trying to reconnect",
      );
      void keepTrying({ startedAt, dropped });
    };

    const onMessage = ({
      raw,
      from,
    }: {
      raw: WebSocket.RawData;
      from: WebSocket;
    }) => {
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
      const candidateAttempt = attempt?.socket === from ? attempt : null;
      if (message.type === "reconnect") {
        if (message.reconnect_token && message.reconnect_url) {
          reconnectInfo = {
            token: message.reconnect_token,
            url: message.reconnect_url,
          };
        }
        return;
      }
      if (message.type === "reconnected") {
        if (message.reconnect_token && reconnectInfo) {
          reconnectInfo = { ...reconnectInfo, token: message.reconnect_token };
        }
        candidateAttempt?.succeed(message.last_request ?? sentBase);
        return;
      }
      if (message.error_code !== undefined) {
        const errorEnding = endingOfError({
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
        if (candidateAttempt) {
          if (errorEnding.kind === "leaseExpired") {
            ending = errorEnding;
            conclude(errorEnding);
          } else {
            candidateAttempt.fail(
              new Error(`Soniox refused the reconnect (${message.error_code})`),
            );
          }
          return;
        }
        if (from === socket) ending = errorEnding;
        return;
      }
      if (from !== socket) return;
      if (message.seq !== undefined) {
        if (message.seq <= lastSeq) return;
        lastSeq = message.seq;
      }
      if (message.tokens?.length) onTokens(message.tokens);
      if (message.finished === true) ending ??= { kind: "finished" };
    };

    function watch(watched: WebSocket) {
      watched.on("message", (raw: WebSocket.RawData) =>
        onMessage({ raw, from: watched }),
      );
      watched.on("error", (err: Error) => {
        log.warn({ err, label, opened }, "Soniox socket error");
        if (attempt?.socket === watched) attempt.fail(err);
        else if (!opened) reject(err);
      });
      watched.on("close", (code: number, reason: Buffer) => {
        if (attempt?.socket === watched) {
          attempt.fail(new Error(`Soniox closed the reconnect (${code})`));
          return;
        }
        if (watched !== socket) return;
        onSocketClosed({ code, reason: reason.toString() });
      });
    }

    const stream: SonioxStream = {
      sendAudio: (audio) => {
        if (audio.length === 0 || concluded) return;
        lastAudioAt = Date.now();
        sent.push(audio);
        send(audio);
      },
      finish: () =>
        new Promise<void>((done) => {
          if (concluded) {
            done();
            return;
          }
          finishing = true;
          stopKeepalive();
          const timer = setTimeout(() => {
            log.warn({ label }, "Soniox did not finish in time; closing");
            socket.terminate();
          }, timing.finishTimeoutMs);
          closeWaiters.push(() => {
            clearTimeout(timer);
            done();
          });
          if (reconnecting) {
            conclude({
              kind: "dropped",
              closeCode: 1006,
              reason: "stopped while reconnecting",
            });
            return;
          }
          sent.push("");
          send("");
        }),
      close: () => {
        closing = true;
        conclude({ kind: "dropped", closeCode: 1000, reason: "closed" });
        socket.terminate();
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

    watch(socket);
  });
}
