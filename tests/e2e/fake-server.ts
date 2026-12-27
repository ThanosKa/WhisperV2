import http from "node:http";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import {
  invalidSessionAnswer,
  leaseAnswer,
  leaseEndedAnswer,
  leaseIdOf,
  leaseSessionNotFoundAnswer,
  profileAnswer,
  sessionStatusAnswer,
  unknownSessionAnswer,
  type WhisperAppAnswer,
} from "@/tests/support/whisper-app-answers";

export const FAKE_SESSION_UUID = "e2e-session-0001";

export const FAKE_USER = {
  uid: "e2e-user-0001",
  email: "e2e@example.test",
  displayName: "E2E User",
  plan: "free",
} as const;

export const FAKE_CREDITS = {
  balance: 430,
  balanceMc: 430_000,
  heldMc: 0,
  plan: "free",
  grants: [
    { source: "free", remaining: 30, remainingMc: 30_000, expiresAt: null },
    { source: "pack", remaining: 400, remainingMc: 400_000, expiresAt: null },
  ],
} as const;

export const OUT_OF_CREDITS_QUESTION = "e2e: out of Credits";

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

export const FAKE_LEASE_ID = leaseIdOf(1);

const SONIOX_PATH = "/soniox";

export type AgentRequest = { kind: string; body: unknown };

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
  agentRequests: AgentRequest[];
  leaseRequests: LeaseRequest[];
  leaseEnds: LeaseEnd[];
  sonioxAudio: SonioxAudio;
  micChunks: MicChunk[];
  close: () => Promise<void>;
};

type Reply =
  | { kind: "json"; status: number; body: unknown }
  | { kind: "sse"; events: readonly { event: string; data: unknown }[] };

type RouteRequest = {
  match: RegExpMatchArray;
  headers: http.IncomingHttpHeaders;
  body: unknown;
};

type Route = {
  method: "GET" | "POST" | "PUT";
  pattern: RegExp;
  agent?: true;
  lease?: "request" | "end";
  reply: (request: RouteRequest) => Reply;
};

const json = ({ status, body }: WhisperAppAnswer): Reply => ({
  kind: "json",
  status,
  body,
});

const isFakeSession = ({ headers }: { headers: http.IncomingHttpHeaders }) =>
  headers["x-session-uuid"] === FAKE_SESSION_UUID;

const FAKE_SUMMARY = {
  title: "E2E meeting",
  summary: "A fixed summary.",
  key_topics: ["e2e"],
  action_items: [],
};

const CREDITS = {
  creditsCharged: 1,
  chargedMc: 1000,
  balance: FAKE_CREDITS.balance - 1,
  balanceMc: FAKE_CREDITS.balanceMc - 1000,
};

const doneWith = (text: string) => ({
  event: "done",
  data: {
    stopReason: "end_turn",
    assistantContent: [{ type: "text", text }],
    containerId: null,
    ...CREDITS,
  },
});

const kindOf = (body: unknown): string =>
  isRecord(body) && typeof body.kind === "string" ? body.kind : "";

const asksOutOfCredits = (body: unknown): boolean =>
  isRecord(body) &&
  Array.isArray(body.messages) &&
  JSON.stringify(body.messages.at(-1)).includes(OUT_OF_CREDITS_QUESTION);

const agentEvents = (body: unknown) => {
  switch (kindOf(body)) {
    case "ask":
      if (asksOutOfCredits(body))
        return [
          {
            event: "error",
            data: { code: "out_of_credits", message: "Out of Credits" },
          },
        ];
      return [
        ...FAKE_ANSWER_CHUNKS.map((delta) => ({
          event: "text",
          data: { delta },
        })),
        doneWith(FAKE_ANSWER),
      ];
    case "summary":
      return [doneWith(JSON.stringify(FAKE_SUMMARY))];
    default:
      return [doneWith("{}")];
  }
};

const AI_SETTINGS = {
  ask: { model: "claude-haiku-5-5", effort: "low" },
  listen: { model: "claude-haiku-5-5", effort: "low" },
  allowedModels: ["claude-haiku-5-5"],
};

const ROUTES: Route[] = [
  {
    method: "GET",
    pattern: /^\/api\/auth\/session\/([^/]+)$/,
    reply: ({ match: [, sessionUuid] }) =>
      json(
        sessionUuid === FAKE_SESSION_UUID
          ? sessionStatusAnswer("authenticated")
          : unknownSessionAnswer,
      ),
  },
  {
    method: "GET",
    pattern: /^\/api\/auth\/user-by-session\/([^/]+)$/,
    reply: ({ match: [, sessionUuid] }) =>
      json(
        sessionUuid === FAKE_SESSION_UUID
          ? profileAnswer(FAKE_USER)
          : invalidSessionAnswer,
      ),
  },
  {
    method: "POST",
    pattern: /^\/api\/agent$/,
    agent: true,
    reply: ({ headers, body }) =>
      isFakeSession({ headers })
        ? { kind: "sse", events: agentEvents(body) }
        : json(invalidSessionAnswer),
  },
  {
    method: "GET",
    pattern: /^\/api\/settings\/ai$/,
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? json({ status: 200, body: { success: true, data: AI_SETTINGS } })
        : json(invalidSessionAnswer),
  },
  {
    method: "PUT",
    pattern: /^\/api\/settings\/ai$/,
    reply: ({ headers, body }) =>
      isFakeSession({ headers })
        ? json({
            status: 200,
            body: {
              success: true,
              data: {
                ...AI_SETTINGS,
                ...(isRecord(body) ? body : {}),
              },
            },
          })
        : json(invalidSessionAnswer),
  },
  {
    method: "GET",
    pattern: /^\/api\/credits$/,
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? json({ status: 200, body: { success: true, data: FAKE_CREDITS } })
        : json(invalidSessionAnswer),
  },
  {
    method: "POST",
    pattern: /^\/api\/stt\/lease$/,
    lease: "request",
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? json(
            leaseAnswer({
              leaseId: FAKE_LEASE_ID,
              leaseSeconds: FAKE_LEASE_SECONDS,
              keys: FAKE_LEASE_KEYS,
            }),
          )
        : json(leaseSessionNotFoundAnswer),
  },
  {
    method: "POST",
    pattern: /^\/api\/stt\/lease\/([^/]+)\/end$/,
    lease: "end",
    reply: ({ headers }) =>
      isFakeSession({ headers })
        ? json(leaseEndedAnswer({ givenBackSeconds: 0 }))
        : json(leaseSessionNotFoundAnswer),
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
      for (const { event, data } of reply.events) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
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
    if (isRecord(parsed) && parsed.type === "ping") {
      send({ type: "pong" });
      return;
    }
    unknownRequests.push({ kind: "soniox", message: text.slice(0, 80) });
  });
};

export async function startFakeServer(): Promise<FakeServer> {
  const unknownRequests: UnknownRequest[] = [];
  const agentRequests: AgentRequest[] = [];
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
    if (found.route.agent) agentRequests.push({ kind: kindOf(body), body });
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
    agentRequests,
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
