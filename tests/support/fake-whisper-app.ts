import type { ClientVersions } from "@/main/whisper-app/whisper-app-fetch";
import {
  AiSettingsSchema,
  type AgentRequest,
  type AiSettings,
} from "@/shared/agent-contract";
import { doneEvent } from "@/tests/support/agent-events";
import {
  invalidSessionAnswer,
  leaseAnswer,
  leaseEndedAnswer,
  leaseIdOf,
  profileAnswer,
  sessionStatusAnswer,
  unknownSessionAnswer,
} from "@/tests/support/whisper-app-answers";

export type FakeProfile = {
  uid: string;
  email?: string;
  displayName?: string;
  plan?: string;
};

type FakeSession = {
  status: "pending" | "authenticated" | "expired";
  profile: FakeProfile | null;
};

export type ReceivedRequest = {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
};

export type StreamChunk = string | Uint8Array | (() => void);

export type FakeWhisperApp = {
  baseUrl: string;
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  requests: string[];
  received: ReceivedRequest[];
  agentBodies: string[];
  signInInBrowser: ({
    sessionUuid,
    profile,
  }: {
    sessionUuid: string;
    profile: FakeProfile;
  }) => void;
  expire: ({ sessionUuid }: { sessionUuid: string }) => void;
  answerOnceWith: ({
    path,
    status,
    body,
  }: {
    path: string;
    status?: number;
    body: unknown;
  }) => void;
  answerAgentWith: ({
    chunks,
    end,
  }: {
    chunks: StreamChunk[];
    end?: "close" | "hold" | "break";
  }) => void;
  agentRequests: () => AgentRequest[];
  aiSettings: AiSettings;
  credits: WireCredits;
  holdLeases: () => () => void;
  grantLeases: () => void;
  refuseLeasesWith: ({
    status,
    body,
  }: {
    status: number;
    body: unknown;
  }) => void;
};

export const FAKE_LEASE_KEYS = { me: "key-me", them: "key-them" } as const;

export const CLIENT_VERSIONS: ClientVersions = {
  appVersion: "1.2.3",
  osVersion: "14.5.0",
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  ask: { model: "claude-opus-5-6", effort: "medium" },
  listen: { model: "claude-haiku-5-5", effort: "medium" },
  allowedModels: [
    "claude-fable-5-2",
    "claude-opus-5-6",
    "claude-sonnet-5-6",
    "claude-haiku-5-5",
  ],
};

type WireCredits = {
  balance: number;
  balanceMc: number;
  heldMc: number;
  plan: string;
  grants: {
    source: "plan" | "pack" | "free" | "gift";
    remaining: number;
    remainingMc: number;
    expiresAt: string | null;
  }[];
};

export const DEFAULT_CREDITS: WireCredits = {
  balance: 1240,
  balanceMc: 1_240_400,
  heldMc: 0,
  plan: "pro",
  grants: [
    {
      source: "plan",
      remaining: 840,
      remainingMc: 840_400,
      expiresAt: "2027-01-01T00:00:00.000Z",
    },
    { source: "pack", remaining: 400, remainingMc: 400_000, expiresAt: null },
  ],
};

const json = ({ status, body }: { status: number; body: unknown }) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const encoder = new TextEncoder();

type AgentReply = { chunks: StreamChunk[]; end: "close" | "hold" | "break" };

const EMPTY_ANSWER: AgentReply = {
  chunks: [doneEvent({ assistantContent: [] })],
  end: "close",
};

const eventStream = ({
  reply: { chunks, end },
  signal,
}: {
  reply: AgentReply;
  signal: AbortSignal | null | undefined;
}) => {
  const queued = [...chunks];
  return new Response(
    new ReadableStream<Uint8Array>({
      async pull(controller) {
        let chunk = queued.shift();
        while (typeof chunk === "function") {
          await new Promise((resolve) => setTimeout(resolve, 0));
          chunk();
          chunk = queued.shift();
        }
        if (typeof chunk === "string")
          return controller.enqueue(encoder.encode(chunk));
        if (chunk !== undefined) return controller.enqueue(chunk);
        if (end === "close") return controller.close();
        if (end === "break")
          return controller.error(new TypeError("terminated"));
        return new Promise<void>((resolve) => {
          const stop = () => {
            controller.error(signal?.reason);
            resolve();
          };
          if (signal?.aborted) stop();
          else signal?.addEventListener("abort", stop, { once: true });
        });
      },
    }),
    {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      },
    },
  );
};

const bodyOf = (body: RequestInit["body"]): unknown =>
  typeof body === "string" ? JSON.parse(body) : body;

export function createFakeWhisperApp({
  leaseSeconds = 300,
}: { leaseSeconds?: number } = {}): FakeWhisperApp {
  const baseUrl = "https://whisper-app.test";
  const sessions = new Map<string, FakeSession>();
  const overrides = new Map<string, { status: number; body: unknown }[]>();
  const agentReplies: AgentReply[] = [];
  const settings = { current: structuredClone(DEFAULT_AI_SETTINGS) };
  let credits = structuredClone(DEFAULT_CREDITS);
  const requests: string[] = [];
  const received: ReceivedRequest[] = [];
  const agentBodies: string[] = [];
  let created = 0;
  let leases = 0;
  let leaseRefusal: { status: number; body: unknown } | null = null;
  let leaseGate: Promise<void> | null = null;

  const answer = ({
    method,
    path,
    headers,
    body,
    signal,
  }: {
    method: string;
    path: string;
    headers: Headers;
    body: unknown;
    signal: AbortSignal | null | undefined;
  }): Response => {
    const override = overrides.get(path)?.shift();
    if (override !== undefined) return json(override);

    if (method === "POST" && path === "/api/auth/session/init") {
      created += 1;
      const sessionUuid = `session-${created}-0000-0000`;
      sessions.set(sessionUuid, { status: "pending", profile: null });
      return json({
        status: 200,
        body: {
          success: true,
          data: { session_uuid: sessionUuid },
          message: "Session created successfully",
        },
      });
    }

    const status = /^\/api\/auth\/session\/([^/]+)$/.exec(path);
    if (method === "GET" && status?.[1]) {
      const session = sessions.get(status[1]);
      if (!session) return json(unknownSessionAnswer);
      return json(sessionStatusAnswer(session.status));
    }

    const user = /^\/api\/auth\/user-by-session\/([^/]+)$/.exec(path);
    if (method === "GET" && user?.[1]) {
      const session = sessions.get(user[1]);
      if (!session) return json(invalidSessionAnswer);
      if (!session.profile || session.status !== "authenticated")
        return json({
          status: 401,
          body: {
            success: false,
            error: `Session not authenticated. Status: ${session.status}`,
            code: 401,
          },
        });
      return json(profileAnswer(session.profile));
    }

    const desktopSession = headers.get("X-Session-UUID");
    const signedOut = json({
      status: 401,
      body: { success: false, error: "Unauthorized", code: 401 },
    });

    if (method === "POST" && path === "/api/agent") {
      if (!desktopSession) return signedOut;
      return eventStream({
        reply: agentReplies.shift() ?? EMPTY_ANSWER,
        signal,
      });
    }

    if (path === "/api/settings/ai" && (method === "GET" || method === "PUT")) {
      if (!desktopSession) return signedOut;
      if (method === "PUT") {
        const change = AiSettingsSchema.pick({ ask: true, listen: true })
          .strict()
          .safeParse(body);
        if (!change.success)
          return json({
            status: 400,
            body: { success: false, error: "Invalid settings" },
          });
        const allowed = settings.current.allowedModels;
        if (
          !allowed.includes(change.data.ask.model) ||
          !allowed.includes(change.data.listen.model)
        )
          return json({ status: 403, body: { error: "model_not_allowed" } });
        settings.current = { ...settings.current, ...change.data };
      }
      return json({
        status: 200,
        body: { success: true, data: settings.current },
      });
    }

    if (method === "GET" && path === "/api/credits") {
      if (!desktopSession) return signedOut;
      return json({ status: 200, body: { success: true, data: credits } });
    }

    if (method === "POST" && path === "/api/stt/lease") {
      if (leaseRefusal) return json(leaseRefusal);
      leases += 1;
      return json(
        leaseAnswer({
          leaseId: leaseIdOf(leases),
          leaseSeconds,
          keys: FAKE_LEASE_KEYS,
        }),
      );
    }

    if (method === "POST" && /^\/api\/stt\/lease\/[^/]+\/end$/.test(path)) {
      return json(leaseEndedAnswer({ givenBackSeconds: 0 }));
    }

    return json({ status: 404, body: { success: false, error: "Not found" } });
  };

  return {
    baseUrl,
    requests,
    received,
    agentBodies,
    fetch: async (input, init) => {
      const url = new URL(input);
      const method = init?.method ?? "GET";
      requests.push(`${method} ${url.pathname}`);
      received.push({
        method,
        path: url.pathname,
        headers: Object.fromEntries(new Headers(init?.headers)),
        body: bodyOf(init?.body),
      });
      if (url.pathname === "/api/agent" && typeof init?.body === "string")
        agentBodies.push(init.body);
      if (url.origin !== baseUrl)
        throw new TypeError(`fetch failed: ${url.origin} is not WhisperAPP`);
      if (url.pathname === "/api/stt/lease" && leaseGate) await leaseGate;
      init?.signal?.throwIfAborted();
      return answer({
        method,
        path: url.pathname,
        headers: new Headers(init?.headers),
        body: bodyOf(init?.body),
        signal: init?.signal,
      });
    },
    signInInBrowser: ({ sessionUuid, profile }) => {
      sessions.set(sessionUuid, { status: "authenticated", profile });
    },
    expire: ({ sessionUuid }) => {
      const session = sessions.get(sessionUuid);
      if (session) session.status = "expired";
    },
    answerOnceWith: ({ path, status = 200, body }) => {
      overrides.set(path, [...(overrides.get(path) ?? []), { status, body }]);
    },
    answerAgentWith: ({ chunks, end = "close" }) => {
      agentReplies.push({ chunks, end });
    },
    agentRequests: () =>
      received.flatMap(({ method, path, body }) =>
        method === "POST" && path === "/api/agent"
          ? [body as AgentRequest]
          : [],
      ),
    get aiSettings() {
      return settings.current;
    },
    set aiSettings(next) {
      settings.current = next;
    },
    get credits() {
      return credits;
    },
    set credits(next) {
      credits = next;
    },
    holdLeases: () => {
      let release = () => {};
      leaseGate = new Promise((resolve) => {
        release = () => {
          leaseGate = null;
          resolve();
        };
      });
      return release;
    },
    grantLeases: () => {
      leaseRefusal = null;
    },
    refuseLeasesWith: (refusal) => {
      leaseRefusal = refusal;
    },
  };
}
