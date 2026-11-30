import type { AddressInfo } from "net";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import { FAKE_LEASE_KEYS } from "./fake-whisper-app";

type Stream = keyof typeof FAKE_LEASE_KEYS;

/** What the app sent to the fake Soniox on one socket. */
export type SonioxMessage =
  | { kind: "config"; config: Record<string, unknown> }
  | { kind: "audio"; bytes: Buffer }
  | { kind: "keepalive" }
  | { kind: "end" };

export type SonioxConnection = {
  stream: Stream | "unknown";
  headers: Record<string, string | string[] | undefined>;
  closed: Promise<void>;
  received: SonioxMessage[];
  send: (message: Record<string, unknown>) => void;
  sendRaw: (text: string) => void;
  close: ({ code, reason }: { code: number; reason: string }) => void;
  terminate: () => void;
  holdIncoming: () => void;
  releaseIncoming: () => void;
};

/** A Soniox stand-in: one socket per audio stream, told apart by the temporary key on the upgrade request. */
export type FakeRelay = {
  url: string;
  connections: SonioxConnection[];
  latest: () => SonioxConnection;
  latestOf: (stream: Stream) => SonioxConnection;
  partial: ({ stream, text }: { stream: Stream; text: string }) => void;
  endTurn: ({ stream }: { stream: Stream }) => void;
  stop: () => Promise<void>;
};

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

export async function startFakeRelay(): Promise<FakeRelay> {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise<void>((resolve) =>
    server.once("listening", () => resolve()),
  );
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === "string")
    throw new Error("Fake Soniox has no port");

  const relay: FakeRelay = {
    url: `ws://127.0.0.1:${address.port}`,
    connections: [],
    latest: () => {
      const connection = relay.connections.at(-1);
      if (!connection) throw new Error("No connection to the fake Soniox yet");
      return connection;
    },
    latestOf: (stream) => {
      const connection = relay.connections.findLast(
        (candidate) => candidate.stream === stream,
      );
      if (!connection)
        throw new Error(`No ${stream} connection to the fake Soniox yet`);
      return connection;
    },
    partial: ({ stream, text }) =>
      relay.latestOf(stream).send({ tokens: [{ text, is_final: false }] }),
    endTurn: ({ stream }) =>
      relay
        .latestOf(stream)
        .send({ tokens: [{ text: "<end>", is_final: true }] }),
    stop: () =>
      new Promise<void>((resolve) => {
        server.clients.forEach((client) => client.terminate());
        server.close(() => resolve());
      }),
  };

  server.on("connection", (socket: WebSocket, request) => {
    const connection: SonioxConnection = {
      stream: streamOfKey(request.headers.authorization),
      headers: request.headers,
      closed: new Promise<void>((resolve) =>
        socket.once("close", () => resolve()),
      ),
      received: [],
      send: (message) => socket.send(JSON.stringify(message)),
      sendRaw: (text) => socket.send(text),
      close: ({ code, reason }) => socket.close(code, reason),
      terminate: () => socket.terminate(),
      holdIncoming: () => request.socket.pause(),
      releaseIncoming: () => request.socket.resume(),
    };
    relay.connections.push(connection);
    socket.on("message", (raw, isBinary) => {
      const bytes = rawBytes(raw);
      if (isBinary) {
        connection.received.push({ kind: "audio", bytes });
        return;
      }
      const text = bytes.toString();
      if (text === "") {
        connection.received.push({ kind: "end" });
        socket.send(JSON.stringify({ tokens: [], finished: true }));
        socket.close(1000, "finished");
        return;
      }
      const message: unknown = JSON.parse(text);
      if (
        typeof message === "object" &&
        message !== null &&
        "type" in message &&
        message.type === "keepalive"
      ) {
        connection.received.push({ kind: "keepalive" });
        return;
      }
      connection.received.push({
        kind: "config",
        config: typeof message === "object" && message ? { ...message } : {},
      });
    });
  });

  return relay;
}
