import type { ClientVersions } from "@/main/whisper-app/whisper-app-fetch";

export type FakeProfile = {
  uid: string;
  email?: string;
  displayName?: string;
  plan?: string;
  apiQuota?: Record<string, unknown>;
  sttQuota?: Record<string, unknown>;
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

export type FakeWhisperApp = {
  baseUrl: string;
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  requests: string[];
  received: ReceivedRequest[];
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
  streamOnceWith: ({ chunks }: { chunks: string[] }) => void;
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

export const STREAM_QUOTA = { limit: 5, used: 1, remaining: 4 } as const;

const json = ({ status, body }: { status: number; body: unknown }) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const encoder = new TextEncoder();

const eventStream = ({ chunks }: { chunks: string[] }) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    }),
    {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "X-RateLimit-Limit": String(STREAM_QUOTA.limit),
        "X-RateLimit-Used": String(STREAM_QUOTA.used),
        "X-RateLimit-Remaining": String(STREAM_QUOTA.remaining),
      },
    },
  );

const leaseIdOf = (count: number) =>
  `00000000-0000-4000-8000-${String(count).padStart(12, "0")}`;

const bodyOf = (body: RequestInit["body"]): unknown =>
  typeof body === "string" ? JSON.parse(body) : body;

export function createFakeWhisperApp(): FakeWhisperApp {
  const baseUrl = "https://whisper-app.test";
  const sessions = new Map<string, FakeSession>();
  const overrides = new Map<string, { status: number; body: unknown }[]>();
  const streams: string[][] = [];
  const requests: string[] = [];
  const received: ReceivedRequest[] = [];
  let created = 0;
  let leases = 0;
  let leaseRefusal: { status: number; body: unknown } | null = null;

  const answer = ({
    method,
    path,
  }: {
    method: string;
    path: string;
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
      if (!session)
        return json({
          status: 404,
          body: { success: true, data: { status: "not_found" } },
        });
      return json({
        status: 200,
        body: {
          success: true,
          data:
            session.status === "authenticated"
              ? { status: session.status, token: "authenticated" }
              : { status: session.status },
        },
      });
    }

    const user = /^\/api\/auth\/user-by-session\/([^/]+)$/.exec(path);
    if (method === "GET" && user?.[1]) {
      const session = sessions.get(user[1]);
      if (!session)
        return json({
          status: 401,
          body: { success: false, error: "Invalid session", code: 401 },
        });
      if (!session.profile || session.status !== "authenticated")
        return json({
          status: 401,
          body: {
            success: false,
            error: `Session not authenticated. Status: ${session.status}`,
            code: 401,
          },
        });
      return json({
        status: 200,
        body: { success: true, data: session.profile },
      });
    }

    if (method === "POST" && path === "/api/llm/chat") {
      return json({
        status: 200,
        body: {
          success: true,
          content: "",
          usageMetadata: {
            totalTokens: 0,
            promptTokens: 0,
            completionTokens: 0,
          },
        },
      });
    }

    if (method === "POST" && path === "/api/llm/stream") {
      return eventStream({ chunks: streams.shift() ?? ["data: [DONE]\n\n"] });
    }

    if (method === "POST" && path === "/api/stt/lease") {
      if (leaseRefusal) return json(leaseRefusal);
      leases += 1;
      return json({
        status: 200,
        body: {
          ok: true,
          leaseId: leaseIdOf(leases),
          leaseSeconds: 300,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
          keys: FAKE_LEASE_KEYS,
          quotaStatus: {
            audioSecondsUsed: 0,
            audioSecondsRemaining: 180,
            audioSecondsLimit: 180,
            resetAt: new Date(Date.now() + 86_400_000).toISOString(),
          },
        },
      });
    }

    if (method === "POST" && /^\/api\/stt\/lease\/[^/]+\/end$/.test(path)) {
      return json({ status: 200, body: { ok: true, givenBackSeconds: 0 } });
    }

    return json({ status: 404, body: { success: false, error: "Not found" } });
  };

  return {
    baseUrl,
    requests,
    received,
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
      if (url.origin !== baseUrl)
        throw new TypeError(`fetch failed: ${url.origin} is not WhisperAPP`);
      return answer({ method, path: url.pathname });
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
    streamOnceWith: ({ chunks }) => {
      streams.push(chunks);
    },
    refuseLeasesWith: (refusal) => {
      leaseRefusal = refusal;
    },
  };
}
