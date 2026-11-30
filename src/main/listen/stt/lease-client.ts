import { z } from "zod";
import type { ReadCurrentUser } from "@/main/db/current-user";
import { errorMessage } from "@/main/logger/errors";
import type { Fetch } from "@/main/whisper-app/whisper-app-fetch";

const REQUEST_TIMEOUT_MS = 10_000;

/** One of the two audio streams a lease covers: the microphone (`me`) or system audio (`them`). */
export type AudioStream = "me" | "them";

/** Both audio streams, in a fixed order. */
export const audioStreams: readonly AudioStream[] = ["me", "them"];

const LeaseIdSchema = z.string().min(1).brand<"LeaseId">();

/** WhisperAPP's id for one lease. */
export type LeaseId = z.infer<typeof LeaseIdSchema>;

const QuotaStatusSchema = z.object({
  audioSecondsUsed: z.number(),
  audioSecondsRemaining: z.number(),
  audioSecondsLimit: z.number(),
  resetAt: z.string(),
});

const LeaseSchema = z.object({
  leaseId: LeaseIdSchema,
  leaseSeconds: z.number().int().positive(),
  expiresAt: z.string(),
  keys: z.object({ me: z.string().min(1), them: z.string().min(1) }),
  quotaStatus: QuotaStatusSchema,
});

/** A lease: up to `leaseSeconds` per audio stream, charged up front, with one temporary Soniox key per stream. */
export type Lease = z.infer<typeof LeaseSchema>;

const RefusalSchema = z.discriminatedUnion("code", [
  z.object({
    code: z.literal("STT_AUDIO_QUOTA_EXCEEDED"),
    resetAt: z.string(),
  }),
  z.object({ code: z.literal("STT_LEASE_LIMIT") }),
]);

/** WhisperAPP's answer to a lease request. */
export type LeaseAnswer =
  | { kind: "lease"; lease: Lease }
  | { kind: "quotaExceeded"; resetAt: string }
  | { kind: "leaseLimit" }
  | { kind: "signedOut" }
  | { kind: "failed"; reason: string };

/** WhisperAPP's answer to ending a lease early. */
export type EndLeaseAnswer =
  | { kind: "ended" }
  | { kind: "signedOut" }
  | { kind: "failed"; reason: string };

/** Seconds each audio stream used, by the desktop's own count. */
export type StreamSeconds = Record<AudioStream, number>;

const isSignedOutStatus = (status: number) => status === 401 || status === 404;

function leaseAnswerOf({
  status,
  body,
}: {
  status: number;
  body: unknown;
}): LeaseAnswer {
  if (isSignedOutStatus(status)) return { kind: "signedOut" };
  if (status === 200) {
    const lease = LeaseSchema.safeParse(body);
    return lease.success
      ? { kind: "lease", lease: lease.data }
      : {
          kind: "failed",
          reason: `unexpected lease (${z.prettifyError(lease.error)})`,
        };
  }
  if (status === 429) {
    const refusal = RefusalSchema.safeParse(body);
    if (refusal.success) {
      switch (refusal.data.code) {
        case "STT_AUDIO_QUOTA_EXCEEDED":
          return { kind: "quotaExceeded", resetAt: refusal.data.resetAt };
        case "STT_LEASE_LIMIT":
          return { kind: "leaseLimit" };
      }
    }
  }
  return { kind: "failed", reason: `HTTP ${status}` };
}

export type LeaseClientDependencies = {
  apiBaseUrl: string;
  fetch: Fetch;
  currentUser: ReadCurrentUser;
};

export type LeaseClient = ReturnType<typeof createLeaseClient>;

/** WhisperAPP's `/api/stt/lease` routes, for the signed-in user. */
export function createLeaseClient({
  apiBaseUrl,
  fetch,
  currentUser,
}: LeaseClientDependencies) {
  async function post({
    path,
    body,
  }: {
    path: string;
    body: unknown;
  }): Promise<
    | { kind: "answered"; status: number; body: unknown }
    | { kind: "signedOut" }
    | { kind: "failed"; reason: string }
  > {
    const user = currentUser();
    if (user.kind !== "signedIn") return { kind: "signedOut" };
    try {
      const response = await fetch(`${apiBaseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-UUID": user.sessionUuid,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const answer: unknown = await response.json().catch(() => null);
      return { kind: "answered", status: response.status, body: answer };
    } catch (err) {
      return { kind: "failed", reason: errorMessage(err) };
    }
  }

  async function request(): Promise<LeaseAnswer> {
    const answer = await post({ path: "/api/stt/lease", body: {} });
    if (answer.kind !== "answered") return answer;
    return leaseAnswerOf({ status: answer.status, body: answer.body });
  }

  async function end({
    leaseId,
    seconds,
  }: {
    leaseId: LeaseId;
    seconds: StreamSeconds;
  }): Promise<EndLeaseAnswer> {
    const answer = await post({
      path: `/api/stt/lease/${encodeURIComponent(leaseId)}/end`,
      body: { seconds },
    });
    if (answer.kind !== "answered") return answer;
    if (isSignedOutStatus(answer.status)) return { kind: "signedOut" };
    if (answer.status >= 200 && answer.status < 300) return { kind: "ended" };
    return { kind: "failed", reason: `HTTP ${answer.status}` };
  }

  return { request, end };
}
