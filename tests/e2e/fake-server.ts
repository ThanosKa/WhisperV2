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

export const FAKE_TRANSCRIPT = "This is the fake transcript from Soniox.";

export const FAKE_LEASE_KEYS = {
  me: "e2e-soniox-key-me",
  them: "e2e-soniox-key-them",
} as const;

export const FAKE_LEASE_SECONDS = 300;

const SONIOX_PATH = "/soniox";

export type LlmRequest = { route: "chat" | "stream"; body: unknown };

export type AudioStream = keyof typeof FAKE_LEASE_KEYS;

export type SonioxAudio = Record<AudioStream, number>;

export type MicChunk = { bytes: number };

export type LeaseRequest = { headers: http.IncomingHttpHeaders };

export type LeaseEnd = { leaseId: string; body: unknown };

export type UnknownRequest =
  | { kind: "http"; method: string; url: string }
  | { kind: "websocket"; url: string }
  | { kind: "soniox"; message: string }
  | { kind: "failed"; method: string; url: string; error: string };

export type FakeServer = {
  url: string;
  sonioxUrl: string;
  unknownRequests: UnknownRequest[];
  llmRequests: LlmRequest[];
  leaseRequests: LeaseRequest[];
  leaseEnds: LeaseEnd[];
  sonioxAudio: SonioxAudio;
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
  lease?: "request" | "end";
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
  {
    method: "POST",
    pattern: /^\/api\/stt\/lease$/,
    lease: "request",
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? json({
            status: 200,
            body: {
              leaseId: "e2e-lease-1",
              leaseSeconds: FAKE_LEASE_SECONDS,
              expiresAt: new Date(
                Date.now() + FAKE_LEASE_SECONDS * 1000,
              ).toISOString(),
              keys: FAKE_LEASE_KEYS,
              quotaStatus: {
                audioSecondsUsed: 0,
                audioSecondsRemaining: 180,
                audioSecondsLimit: 180,
                resetAt: new Date(Date.now() + 86_400_000).toISOString(),
              },
            },
          })
        : unauthorized,
  },
  {
    method: "POST",
    pattern: /^\/api\/stt\/lease\/([^/]+)\/end$/,
    lease: "end",
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? json({ status: 200, body: { success: true } })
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

const isAudioStream = (value: string): value is AudioStream =>
  value === "me" || value === "them";

const streamOfKey = ({
  headers,
}: {
  headers: http.IncomingHttpHeaders;
}): AudioStream | undefined => {
  const stream = Object.entries(FAKE_LEASE_KEYS).find(
    ([, key]) => headers.authorization === `Bearer ${key}`,
  )?.[0];
  return stream !== undefined && isAudioStream(stream) ? stream : undefined;
};

const rawDataBuffer = ({ raw }: { raw: RawData }): Buffer =>
  Buffer.isBuffer(raw)
    ? raw
    : Array.isArray(raw)
      ? Buffer.concat(raw)
      : Buffer.from(raw);

const serveSoniox = ({
  socket,
  stream,
  sonioxAudio,
  micChunks,
  unknownRequests,
}: {
  socket: WebSocket;
  stream: AudioStream;
  sonioxAudio: SonioxAudio;
  micChunks: MicChunk[];
  unknownRequests: UnknownRequest[];
}) => {
  let configured = false;
  let transcriptSent = false;
  const send = (message: Record<string, unknown>) =>
    socket.send(JSON.stringify(message));

  socket.on("message", (raw: RawData, isBinary: boolean) => {
    const data = rawDataBuffer({ raw });
    if (isBinary) {
      sonioxAudio[stream] += 1;
      if (stream === "me") micChunks.push({ bytes: data.length });
      if (stream === "me" && !transcriptSent) {
        transcriptSent = true;
        send({
          tokens: [
            { text: FAKE_TRANSCRIPT, is_final: true },
            { text: "<end>", is_final: true },
          ],
        });
      }
      return;
    }
    const text = data.toString();
    if (text === "") {
      send({ tokens: [], finished: true });
      socket.close(1000);
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
    if (isRecord(parsed) && !configured && typeof parsed.model === "string") {
      configured = true;
      return;
    }
    if (isRecord(parsed) && parsed.type === "keepalive") return;
    unknownRequests.push({ kind: "soniox", message: text.slice(0, 80) });
  });
};

export async function startFakeServer(): Promise<FakeServer> {
  const unknownRequests: UnknownRequest[] = [];
  const llmRequests: LlmRequest[] = [];
  const leaseRequests: LeaseRequest[] = [];
  const leaseEnds: LeaseEnd[] = [];
  const sonioxAudio: SonioxAudio = { me: 0, them: 0 };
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
    switch (found.route.lease) {
      case "request":
        leaseRequests.push({ headers: req.headers });
        break;
      case "end":
        leaseEnds.push({ leaseId: found.match[1] ?? "", body });
        break;
      case undefined:
        break;
    }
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

  const soniox = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    const stream = streamOfKey({ headers: req.headers });
    if (req.url !== SONIOX_PATH || stream === undefined) {
      unknownRequests.push({ kind: "websocket", url: req.url ?? "" });
      socket.destroy();
      return;
    }
    soniox.handleUpgrade(req, socket, head, (ws: WebSocket) =>
      serveSoniox({
        socket: ws,
        stream,
        sonioxAudio,
        micChunks,
        unknownRequests,
      }),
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
    sonioxUrl: `ws://127.0.0.1:${port}${SONIOX_PATH}`,
    unknownRequests,
    llmRequests,
    leaseRequests,
    leaseEnds,
    sonioxAudio,
    micChunks,
    close: () =>
      new Promise<void>((resolve, reject) => {
        for (const client of soniox.clients) client.terminate();
        soniox.close();
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
