import type { AddressInfo } from "net";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import { FAKE_LEASE_KEYS } from "./fake-whisper-app";

type Stream = keyof typeof FAKE_LEASE_KEYS;

export type SonioxMessage =
  | { kind: "config"; config: Record<string, unknown> }
  | { kind: "audio"; bytes: Buffer }
  | { kind: "keepalive" }
  | { kind: "end" }
  | { kind: "reconnect"; token: string; lastSeq: number };

export type SonioxConnection = {
  stream: Stream | "unknown";
  requests: number;
  pings: number;
  closed: Promise<void>;
  received: SonioxMessage[];
  send: (message: Record<string, unknown>) => void;
  sendRaw: (text: string) => void;
  close: ({ code, reason }: { code: number; reason: string }) => void;
  terminate: () => void;
  holdIncoming: () => void;
  releaseIncoming: () => void;
  loseEverythingSentFromNowOn: () => void;
  goSilent: () => void;
  answerAgain: () => void;
};

export type FakeSoniox = {
  url: string;
  connections: SonioxConnection[];
  latestOf: (stream: Stream) => SonioxConnection;
  partial: ({ stream, text }: { stream: Stream; text: string }) => void;
  endTurn: ({ stream }: { stream: Stream }) => void;
  offerReconnect: ({ stream }: { stream: Stream }) => void;
  refuseReconnects: () => void;
  forgetStreams: () => void;
  holdReconnectAnswers: () => void;
  releaseReconnectAnswers: () => void;
  neverAnswerPings: () => void;
  holdConnections: () => void;
  heldConnections: () => number;
  releaseConnections: () => void;
  refuseConnections: () => void;
  acceptConnections: () => void;
  expireLease: ({ stream }: { stream: Stream }) => void;
  stop: () => Promise<void>;
};

const RECONNECT_PATH = "/reconnect";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const rawBytes = (raw: RawData): Buffer =>
  Buffer.isBuffer(raw)
    ? raw
    : Array.isArray(raw)
      ? Buffer.concat(raw)
      : Buffer.from(raw);

const streamOfKey = (authorization: string | undefined): Stream | "unknown" => {
  if (authorization === `Bearer ${FAKE_LEASE_KEYS.me}`) return "me";
  if (authorization === `Bearer ${FAKE_LEASE_KEYS.them}`) return "them";
  return "unknown";
};

export async function startFakeSoniox(): Promise<FakeSoniox> {
  let refusingConnections = false;
  let heldConnections: (() => void)[] | null = null;
  const server = new WebSocketServer({
    host: "127.0.0.1",
    port: 0,
    verifyClient: (_info, answer) => {
      const accept = () => answer(!refusingConnections);
      if (heldConnections) heldConnections.push(accept);
      else accept();
    },
  });
  await new Promise<void>((resolve) =>
    server.once("listening", () => resolve()),
  );
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === "string")
    throw new Error("Fake Soniox has no port");

  const url = `ws://127.0.0.1:${address.port}`;
  const reconnectTokens = new Map<string, SonioxConnection>();
  let refusingReconnects = false;
  let forgettingStreams = false;
  let answeringPings = true;
  let heldReconnectAnswers: (() => void)[] | null = null;

  const soniox: FakeSoniox = {
    url,
    connections: [],
    latestOf: (stream) => {
      const connection = soniox.connections.findLast(
        (candidate) => candidate.stream === stream,
      );
      if (!connection)
        throw new Error(`No ${stream} connection to the fake Soniox yet`);
      return connection;
    },
    partial: ({ stream, text }) =>
      soniox.latestOf(stream).send({ tokens: [{ text, is_final: false }] }),
    endTurn: ({ stream }) =>
      soniox
        .latestOf(stream)
        .send({ tokens: [{ text: "<end>", is_final: true }] }),
    offerReconnect: ({ stream }) => {
      const connection = soniox.latestOf(stream);
      const token = `reconnect-${reconnectTokens.size + 1}`;
      reconnectTokens.set(token, connection);
      connection.send({
        type: "reconnect",
        reconnect_token: token,
        reconnect_url: `${url}${RECONNECT_PATH}`,
      });
    },
    refuseReconnects: () => {
      refusingReconnects = true;
    },
    forgetStreams: () => {
      forgettingStreams = true;
    },
    holdReconnectAnswers: () => {
      heldReconnectAnswers = [];
    },
    releaseReconnectAnswers: () => {
      const held = heldReconnectAnswers ?? [];
      heldReconnectAnswers = null;
      held.forEach((answer) => answer());
    },
    neverAnswerPings: () => {
      answeringPings = false;
    },
    holdConnections: () => {
      heldConnections = [];
    },
    heldConnections: () => heldConnections?.length ?? 0,
    releaseConnections: () => {
      const held = heldConnections ?? [];
      heldConnections = null;
      held.forEach((accept) => accept());
    },
    refuseConnections: () => {
      refusingConnections = true;
    },
    acceptConnections: () => {
      refusingConnections = false;
    },
    expireLease: ({ stream }) => {
      const connection = soniox.latestOf(stream);
      connection.send({
        error_code: 408,
        error_type: "temp_api_key_session_expired",
        error_message: "Temporary API key session expired",
      });
      connection.close({ code: 1000, reason: "expired" });
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.clients.forEach((client) => client.terminate());
        server.close(() => resolve());
      }),
  };

  server.on("connection", (socket: WebSocket, request) => {
    let losing = false;
    let unsent: (() => void)[] | null = null;
    let lost = false;
    const whenHeard = (act: () => void) => (unsent ? unsent.push(act) : act());
    const connection: SonioxConnection = {
      stream: streamOfKey(request.headers.authorization),
      requests: 0,
      pings: 0,
      closed: new Promise<void>((resolve) =>
        socket.once("close", () => resolve()),
      ),
      received: [],
      send: (message) =>
        whenHeard(() => {
          if (socket.readyState === socket.OPEN)
            socket.send(JSON.stringify(message));
        }),
      sendRaw: (text) => socket.send(text),
      close: ({ code, reason }) => socket.close(code, reason),
      terminate: () => whenHeard(() => socket.terminate()),
      holdIncoming: () => request.socket.pause(),
      releaseIncoming: () => request.socket.resume(),
      loseEverythingSentFromNowOn: () => {
        losing = true;
      },
      goSilent: () => {
        unsent ??= [];
        request.socket.pause();
      },
      answerAgain: () => {
        const held = unsent ?? [];
        unsent = null;
        if (held.length > 0) lost = true;
        held.forEach((act) => act());
        request.socket.resume();
      },
    };
    soniox.connections.push(connection);
    if (request.url === RECONNECT_PATH && refusingReconnects) {
      socket.close(1011, "reconnect refused");
      return;
    }
    socket.on("message", (raw, isBinary) => {
      if (losing) return;
      if (lost && socket.readyState !== socket.OPEN) return;
      const bytes = rawBytes(raw);
      if (isBinary) {
        connection.requests += 1;
        connection.received.push({ kind: "audio", bytes });
        return;
      }
      const text = bytes.toString();
      if (text === "") {
        connection.requests += 1;
        connection.received.push({ kind: "end" });
        socket.send(JSON.stringify({ tokens: [], finished: true }));
        socket.close(1000, "finished");
        return;
      }
      const message: unknown = JSON.parse(text);
      if (isObject(message) && message.type === "keepalive") {
        connection.requests += 1;
        connection.received.push({ kind: "keepalive" });
        return;
      }
      if (isObject(message) && message.type === "ping") {
        connection.pings += 1;
        if (answeringPings) connection.send({ type: "pong" });
        return;
      }
      if (isObject(message) && message.type === "reconnect") {
        const token = String(message.reconnect_token);
        const previous = reconnectTokens.get(token);
        connection.received.push({
          kind: "reconnect",
          token,
          lastSeq: Number(message.last_seq),
        });
        if (!previous) {
          socket.close(1008, "unknown reconnect token");
          return;
        }
        if (forgettingStreams) {
          connection.send({
            error_code: 400,
            error_type: "reconnect_failed",
            error_message: "The stream has ended. Start a new stream.",
          });
          socket.close(1000, "reconnect failed");
          return;
        }
        connection.requests = previous.requests;
        reconnectTokens.set(token, connection);
        previous.send({
          error_code: 400,
          error_type: "connection_replaced",
          error_message: "A newer connection took the stream over",
        });
        previous.terminate();
        const answer = () =>
          connection.send({
            type: "reconnected",
            last_request: previous.requests,
          });
        if (heldReconnectAnswers) heldReconnectAnswers.push(answer);
        else answer();
        return;
      }
      connection.received.push({
        kind: "config",
        config: typeof message === "object" && message ? { ...message } : {},
      });
    });
  });

  return soniox;
}
