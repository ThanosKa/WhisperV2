import type { AddressInfo } from "net";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import { z } from "zod";

const rawText = (raw: RawData): string =>
  Buffer.isBuffer(raw)
    ? raw.toString()
    : Array.isArray(raw)
      ? Buffer.concat(raw).toString()
      : Buffer.from(raw).toString();

const ClientMessageSchema = z.looseObject({ type: z.string() });

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export type RelayConnection = {
  headers: Record<string, string | string[] | undefined>;
  closed: Promise<void>;
  received: ClientMessage[];
  send: (message: Record<string, unknown>) => void;
  sendRaw: (text: string) => void;
  close: ({ code, reason }: { code: number; reason: string }) => void;
  terminate: () => void;
  holdIncoming: () => void;
  releaseIncoming: () => void;
};

export type FakeRelay = {
  url: string;
  connections: RelayConnection[];
  onOpen: (connection: RelayConnection) => void;
  latest: () => RelayConnection;
  stop: () => Promise<void>;
};

const connectedAnswer = (connection: RelayConnection) =>
  connection.send({
    type: "CONNECTED",
    provider: "soniox",
    sessionId: "relay-session",
  });

export async function startFakeRelay(): Promise<FakeRelay> {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise<void>((resolve) =>
    server.once("listening", () => resolve()),
  );
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === "string")
    throw new Error("Fake relay has no port");

  const relay: FakeRelay = {
    url: `ws://127.0.0.1:${address.port}`,
    connections: [],
    onOpen: connectedAnswer,
    latest: () => {
      const connection = relay.connections.at(-1);
      if (!connection) throw new Error("No connection to the fake relay yet");
      return connection;
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.clients.forEach((client) => client.terminate());
        server.close(() => resolve());
      }),
  };

  server.on("connection", (socket: WebSocket, request) => {
    const connection: RelayConnection = {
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
    socket.on("message", (raw) => {
      const message = ClientMessageSchema.parse(JSON.parse(rawText(raw)));
      connection.received.push(message);
      if (message.type === "OPEN") relay.onOpen(connection);
    });
  });

  return relay;
}
