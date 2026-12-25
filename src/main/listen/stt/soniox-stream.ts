import WebSocket from "ws";
import { z } from "zod";
import { logger } from "@/main/logger/logger";
import { PCM_FORMAT } from "@/shared/pcm-format";
import type { SttTiming } from "./stt-timing";

const log = logger.child({ module: "SonioxStream" });

const END_TOKEN = "<end>";
const LEASE_EXPIRED_ERROR = "temp_api_key_session_expired";
const IDLE_TIMEOUT_ERROR = "request_timeout";
const RECONNECT_REFUSED_ERROR = "reconnect_failed";
const REPLACED_ERROR = "connection_replaced";

const sonioxConfig = {
  model: "stt-rt-v6",
  audio_format: PCM_FORMAT.encoding,
  sample_rate: PCM_FORMAT.sampleRate,
  num_channels: PCM_FORMAT.channels,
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

export type StreamEnding =
  | { kind: "finished" }
  | { kind: "leaseExpired" }
  | {
      kind: "refused";
      errorCode: number;
      errorType: string | undefined;
    }
  | { kind: "dropped"; closeCode: number; reason: string };

export type SonioxStreamEvents = {
  onText: (text: string) => void;
  onEndpoint: () => void;
  onEnded: (ending: StreamEnding) => void;
};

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
}: {
  errorCode: number;
  errorType: string | undefined;
}): StreamEnding {
  if (errorType === LEASE_EXPIRED_ERROR) return { kind: "leaseExpired" };
  if (errorType === IDLE_TIMEOUT_ERROR)
    return { kind: "dropped", closeCode: errorCode, reason: errorType };
  return { kind: "refused", errorCode, errorType };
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
  mayHaveMovedStream: boolean;
  succeed: (lastRequest: number) => void;
  fail: (err: Error) => void;
};

type Reconnecting = { startedAt: number; dropped: StreamEnding };

type SentMessage = string | Buffer;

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
    | "silentAfterMs"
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
    let retry: NodeJS.Timeout | null = null;
    let silence: NodeJS.Timeout | null = null;
    let silent = false;
    let lastSeq = 0;
    let sentBase = 0;
    const sent: SentMessage[] = [];
    const closeWaiters: (() => void)[] = [];

    const stopKeepalive = () => {
      if (keepalive) clearInterval(keepalive);
      keepalive = null;
      stopSilenceTimer();
    };

    const stopSilenceTimer = () => {
      if (silence) clearTimeout(silence);
      silence = null;
    };

    const stopRetrying = () => {
      if (retry) clearTimeout(retry);
      retry = null;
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

    const ping = () => send(JSON.stringify({ type: "ping" }));

    const conclude = (final: StreamEnding) => {
      if (concluded) return;
      concluded = true;
      stopKeepalive();
      stopRetrying();
      reconnecting = null;
      silent = false;
      attempt?.fail(new Error("the stream ended"));
      socket.terminate();
      closedAt = Date.now();
      log.info({ label, ending: final.kind }, "Soniox stream closed");
      closeWaiters.splice(0).forEach((waiter) => waiter());
      events.onEnded(final);
    };

    const resume = ({ lastRequest }: { lastRequest: number }) => {
      reconnecting = null;
      silent = false;
      stopRetrying();
      stopSilenceTimer();
      const acked = Math.min(Math.max(lastRequest - sentBase, 0), sent.length);
      const missed = sent.slice(acked);
      sent.splice(0, acked);
      sentBase += acked;
      lastAudioAt = Date.now();
      missed.forEach((message) => send(message));
      ping();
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
          mayHaveMovedStream: false,
          succeed: (lastRequest) => {
            clear();
            attempt = null;
            const old = socket;
            socket = candidate;
            old.terminate();
            done(lastRequest);
          },
          fail,
        };
        timer = setTimeout(
          () => fail(new Error("Soniox did not confirm the reconnect")),
          timeoutMs,
        );
        candidate.on("open", () => {
          if (attempt?.socket !== candidate) return;
          attempt.mayHaveMovedStream = true;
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

    const tryReconnect = async (): Promise<void> => {
      const info = reconnectInfo;
      if (concluded || attempt || !info || !(reconnecting || silent)) return;
      const left = reconnecting
        ? timing.reconnectWindowMs - (Date.now() - reconnecting.startedAt)
        : timing.handshakeTimeoutMs;
      try {
        const lastRequest = await reconnectOnce({
          info,
          timeoutMs: Math.max(1, Math.min(timing.handshakeTimeoutMs, left)),
        });
        if (concluded) return;
        resume({ lastRequest });
      } catch (err) {
        if (concluded || attempt || !(reconnecting || silent)) return;
        log.warn({ err, label }, "Soniox reconnect attempt failed");
        const nextAt = Date.now() + timing.reconnectRetryMs;
        if (
          reconnecting &&
          nextAt - reconnecting.startedAt >= timing.reconnectWindowMs
        ) {
          conclude(reconnecting.dropped);
          return;
        }
        retry = setTimeout(() => void tryReconnect(), timing.reconnectRetryMs);
      }
    };

    const onSilence = () => {
      if (concluded || reconnecting) return;
      silent = true;
      log.warn({ label }, "Soniox went silent; reconnecting beside the socket");
      void tryReconnect();
    };

    const heard = () => {
      silence?.refresh();
      if (!silent) return;
      silent = false;
      stopRetrying();
      if (attempt && !attempt.mayHaveMovedStream)
        attempt.fail(new Error("the silent socket answered again"));
      log.info({ label }, "The silent Soniox socket answered again");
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
      const takingOver = attempt?.mayHaveMovedStream === true;
      if (ending || closing || (finishing && !takingOver) || !reconnectInfo) {
        conclude(dropped);
        return;
      }
      stopRetrying();
      stopSilenceTimer();
      reconnecting = { startedAt: Date.now(), dropped };
      log.warn(
        { label, code, reason },
        "Soniox stream dropped; trying to reconnect",
      );
      if (takingOver) return;
      attempt?.fail(new Error("the silent socket closed"));
      void tryReconnect();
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
      if (from === socket && message.error_code === undefined) heard();
      if (message.type === "pong") {
        if (from === socket && !concluded)
          silence ??= setTimeout(onSilence, timing.silentAfterMs);
        return;
      }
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
          } else if (silent && message.error_type === RECONNECT_REFUSED_ERROR) {
            conclude({
              kind: "dropped",
              closeCode: message.error_code,
              reason: "went silent and Soniox no longer has the stream",
            });
          } else {
            candidateAttempt.fail(
              new Error(`Soniox refused the reconnect (${message.error_code})`),
            );
          }
          return;
        }
        if (from === socket && message.error_type !== REPLACED_ERROR)
          ending = errorEnding;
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
          const timer = setTimeout(() => {
            log.warn({ label }, "Soniox did not finish in time; closing");
            conclude({
              kind: "dropped",
              closeCode: 1006,
              reason: "did not finish in time",
            });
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
        if (!finishing && Date.now() - lastAudioAt >= timing.pingIntervalMs) {
          send(JSON.stringify({ type: "keepalive" }));
        }
        ping();
      }, timing.pingIntervalMs);
      ping();
      log.info({ label }, "Soniox stream open");
      resolve(stream);
    });

    watch(socket);
  });
}
