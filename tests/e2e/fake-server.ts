import http from "node:http";
import { WebSocketServer, type RawData, type WebSocket } from "ws";

export const FAKE_SESSION_UUID = "e2e-session-0001";

export const FAKE_USER = {
  uid: "e2e-user-0001",
  email: "e2e@example.test",
  displayName: "E2E User",
  plan: "free",
  apiQuota: { limit: 10, used: 0, remaining: 10 },
} as const;

export const FAKE_ANSWER_CHUNKS = [
  "The fake server",
  " answers",
  " this question.",
] as const;
export const FAKE_ANSWER = FAKE_ANSWER_CHUNKS.join("");

export const FAKE_TRANSCRIPT = "This is the fake transcript from the relay.";

export type LlmRequest = { route: "chat" | "stream"; body: unknown };

export type RelayAudio = { me: number; them: number };

export type MicChunk = { bytes: number; mimeType: string };

export type UnknownRequest =
  | { kind: "http"; method: string; url: string }
  | { kind: "websocket"; url: string }
  | { kind: "relay"; message: string }
  | { kind: "failed"; method: string; url: string; error: string };

export type FakeServer = {
  url: string;
  wsUrl: string;
  unknownRequests: UnknownRequest[];
  llmRequests: LlmRequest[];
  relayAudio: RelayAudio;
  micChunks: MicChunk[];
  close: () => Promise<void>;
};

type Reply =
  | { kind: "json"; status: number; body: unknown }
  | { kind: "sse"; events: readonly string[] };

type RouteRequest = {
  match: RegExpMatchArray;
  headers: http.IncomingHttpHeaders;
  body: unknown;
};

type Route = {
  method: "GET" | "POST";
  pattern: RegExp;
  llm?: LlmRequest["route"];
  reply: (request: RouteRequest) => Reply;
};

const json = ({ status, body }: { status: number; body: unknown }): Reply => ({
  kind: "json",
  status,
  body,
});

const sessionReply = ({
  sessionUuid,
  data,
}: {
  sessionUuid: string | undefined;
  data: unknown;
}): Reply =>
  sessionUuid === FAKE_SESSION_UUID
    ? json({ status: 200, body: { success: true, data } })
    : json({
        status: 404,
        body: { success: false, error: "Session not found" },
      });

const isFakeSession = ({ headers }: { headers: http.IncomingHttpHeaders }) =>
  headers["x-session-uuid"] === FAKE_SESSION_UUID;

const unauthorized = json({ status: 401, body: { success: false } });

const FAKE_SUMMARY = {
  title: "E2E meeting",
  summary: "A fixed summary.",
  key_topics: ["e2e"],
  action_items: [],
};

const answerEvents = FAKE_ANSWER_CHUNKS.map((content) =>
  JSON.stringify({ choices: [{ delta: { content } }] }),
).concat("[DONE]");

const ROUTES: Route[] = [
  {
    method: "GET",
    pattern: /^\/api\/auth\/session\/([^/]+)$/,
    reply: ({ match: [, sessionUuid] }) =>
      sessionReply({ sessionUuid, data: { status: "authenticated" } }),
  },
  {
    method: "GET",
    pattern: /^\/api\/auth\/user-by-session\/([^/]+)$/,
    reply: ({ match: [, sessionUuid] }) =>
      sessionReply({ sessionUuid, data: FAKE_USER }),
  },
  {
    method: "POST",
    pattern: /^\/api\/llm\/stream$/,
    llm: "stream",
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? { kind: "sse", events: answerEvents }
        : unauthorized,
  },
  {
    method: "POST",
    pattern: /^\/api\/llm\/chat$/,
    llm: "chat",
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? json({
            status: 200,
            body: { success: true, content: JSON.stringify(FAKE_SUMMARY) },
          })
        : unauthorized,
  },
];

const findRoute = ({
  method,
  pathname,
}: {
  method: string;
  pathname: string;
}) => {
  for (const route of ROUTES) {
    if (route.method !== method) continue;
    const match = pathname.match(route.pattern);
    if (match) return { route, match };
  }
  return undefined;
};

const readJsonBody = async ({
  req,
}: {
  req: http.IncomingMessage;
}): Promise<unknown> => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return text;
  }
};

const sendReply = async ({
  res,
  reply,
}: {
  res: http.ServerResponse;
  reply: Reply;
}) => {
  switch (reply.kind) {
    case "json":
      res.writeHead(reply.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(reply.body));
      return;
    case "sse":
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      });
      for (const event of reply.events) {
        res.write(`data: ${event}\n\n`);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      res.end();
      return;
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

type RelayStream = keyof RelayAudio;

type RelayMessage =
  | { type: "OPEN"; sessionId: string }
  | { type: "AUDIO"; stream: RelayStream; data: string; mimeType: string }
  | { type: "CLOSE" };

const isRelayStream = (value: unknown): value is RelayStream =>
  value === "me" || value === "them";

const parseRelayMessage = ({
  text,
}: {
  text: string;
}): RelayMessage | undefined => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  switch (parsed.type) {
    case "OPEN":
      return typeof parsed.sessionId === "string"
        ? { type: "OPEN", sessionId: parsed.sessionId }
        : undefined;
    case "AUDIO":
      return isRelayStream(parsed.stream)
        ? {
            type: "AUDIO",
            stream: parsed.stream,
            data: typeof parsed.data === "string" ? parsed.data : "",
            mimeType:
              typeof parsed.mimeType === "string" ? parsed.mimeType : "",
          }
        : undefined;
    case "CLOSE":
      return { type: "CLOSE" };
    default:
      return undefined;
  }
};

const serveRelay = ({
  socket,
  relayAudio,
  micChunks,
  unknownRequests,
}: {
  socket: WebSocket;
  relayAudio: RelayAudio;
  micChunks: MicChunk[];
  unknownRequests: UnknownRequest[];
}) => {
  let sessionId: string | null = null;
  let transcriptSent = false;
  const send = (message: Record<string, unknown>) =>
    socket.send(JSON.stringify({ sessionId, ...message }));

  socket.on("message", (raw: RawData) => {
    const text = Buffer.isBuffer(raw)
      ? raw.toString()
      : Array.isArray(raw)
        ? Buffer.concat(raw).toString()
        : Buffer.from(raw).toString();
    const message = parseRelayMessage({ text });
    if (message === undefined) {
      unknownRequests.push({ kind: "relay", message: text.slice(0, 80) });
      return;
    }
    switch (message.type) {
      case "OPEN":
        sessionId = message.sessionId;
        send({
          type: "CONNECTED",
          provider: "soniox",
          sessionUuid: FAKE_SESSION_UUID,
        });
        return;
      case "AUDIO": {
        const { stream } = message;
        relayAudio[stream] += 1;
        if (stream === "me") {
          micChunks.push({
            bytes: Buffer.from(message.data, "base64").length,
            mimeType: message.mimeType,
          });
        }
        if (stream === "me" && !transcriptSent) {
          transcriptSent = true;
          send({
            type: "PARTIAL",
            stream: "me",
            text: FAKE_TRANSCRIPT,
            timestamp: 0,
          });
          send({ type: "TURN_COMPLETE", stream: "me" });
        }
        return;
      }
      case "CLOSE":
        send({ type: "CLOSED" });
        return;
    }
  });
};

export async function startFakeServer(): Promise<FakeServer> {
  const unknownRequests: UnknownRequest[] = [];
  const llmRequests: LlmRequest[] = [];
  const relayAudio: RelayAudio = { me: 0, them: 0 };
  const micChunks: MicChunk[] = [];

  const handle = async (
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ) => {
    const method = req.method ?? "GET";
    const pathname = new URL(req.url ?? "/", "http://fake.local").pathname;
    const found = findRoute({ method, pathname });
    if (!found) {
      unknownRequests.push({ kind: "http", method, url: req.url ?? "" });
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          success: false,
          error: "Unknown request in the e2e fake server",
        }),
      );
      return;
    }
    const body = await readJsonBody({ req });
    if (found.route.llm) llmRequests.push({ route: found.route.llm, body });
    const reply = found.route.reply({
      match: found.match,
      headers: req.headers,
      body,
    });
    await sendReply({ res, reply });
  };

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      unknownRequests.push({
        kind: "failed",
        method: req.method ?? "",
        url: req.url ?? "",
        error: String(error),
      });
      res.destroy();
    });
  });

  const relay = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    if (req.url !== "/" || !isFakeSession({ headers: req.headers })) {
      unknownRequests.push({ kind: "websocket", url: req.url ?? "" });
      socket.destroy();
      return;
    }
    relay.handleUpgrade(req, socket, head, (ws: WebSocket) =>
      serveRelay({ socket: ws, relayAudio, micChunks, unknownRequests }),
    );
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The e2e fake server did not get a TCP port");
  }
  const { port } = address;

  return {
    url: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}`,
    unknownRequests,
    llmRequests,
    relayAudio,
    micChunks,
    close: () =>
      new Promise<void>((resolve, reject) => {
        for (const client of relay.clients) client.terminate();
        relay.close();
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
