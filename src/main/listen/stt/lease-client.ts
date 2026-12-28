import { z } from "zod";
import type { ReadCurrentUser } from "@/main/auth/current-user";
import { errorMessage } from "@/main/logger/errors";
import type { Fetch } from "@/main/whisper-app/whisper-app-fetch";
import type { AudioStream } from "@/shared/audio-stream";
import {
  type TranscriptionStop,
  TranscriptionStopSchema,
} from "@/shared/ipc-channels";

const REQUEST_TIMEOUT_MS = 10_000;

const LeaseIdSchema = z.string().min(1).brand<"LeaseId">();

export type LeaseId = z.infer<typeof LeaseIdSchema>;

const QuotaStatusSchema = z.object({
  audioSecondsRemaining: z.number(),
});

const LeaseSchema = z.object({
  leaseId: LeaseIdSchema,
  leaseSeconds: z.number().int().positive(),
  keys: z.object({ me: z.string().min(1), them: z.string().min(1) }),
  quotaStatus: QuotaStatusSchema,
});

export type Lease = z.infer<typeof LeaseSchema>;

const RefusalSchema = z.discriminatedUnion("code", [
  z.object({
    code: z.literal("STT_AUDIO_QUOTA_EXCEEDED"),
    reason: TranscriptionStopSchema.catch("daily_limit"),
  }),
  z.object({ code: z.literal("STT_LEASE_LIMIT") }),
]);

export type LeaseAnswer =
  | { kind: "lease"; lease: Lease }
  | { kind: "quotaExceeded"; reason: TranscriptionStop }
  | { kind: "leaseLimit" }
  | { kind: "signedOut" }
  | { kind: "failed"; reason: string };

export type EndLeaseAnswer =
  | { kind: "ended" }
  | { kind: "leaseNotFound" }
  | { kind: "signedOut" }
  | { kind: "failed"; reason: string };

export type StreamSeconds = Record<AudioStream, number>;

const isSignedOutStatus = (status: number) => status === 401 || status === 404;

const LeaseNotFoundSchema = z.object({ code: z.literal("LEASE_NOT_FOUND") });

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
          return { kind: "quotaExceeded", reason: refusal.data.reason };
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

export function createLeaseClient({
  apiBaseUrl,
  fetch,
  currentUser,
}: LeaseClientDependencies) {
  const openedBy = new Map<LeaseId, string>();

  const currentSession = (): string | null => {
    const user = currentUser();
    return user.kind === "signedIn" ? user.sessionUuid : null;
  };

  async function post({
    path,
    body,
    sessionUuid,
  }: {
    path: string;
    body: unknown;
    sessionUuid: string | null;
  }): Promise<
    | { kind: "answered"; status: number; body: unknown }
    | { kind: "signedOut" }
    | { kind: "failed"; reason: string }
  > {
    if (sessionUuid === null) return { kind: "signedOut" };
    try {
      const response = await fetch(`${apiBaseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-UUID": sessionUuid,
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
    const sessionUuid = currentSession();
    const answer = await post({
      path: "/api/stt/lease",
      body: {},
      sessionUuid,
    });
    if (answer.kind !== "answered") return answer;
    const leaseAnswer = leaseAnswerOf({
      status: answer.status,
      body: answer.body,
    });
    if (leaseAnswer.kind === "lease" && sessionUuid !== null)
      openedBy.set(leaseAnswer.lease.leaseId, sessionUuid);
    return leaseAnswer;
  }

  async function end({
    leaseId,
    seconds,
  }: {
    leaseId: LeaseId;
    seconds: StreamSeconds;
  }): Promise<EndLeaseAnswer> {
    const sessionUuid = openedBy.get(leaseId) ?? currentSession();
    openedBy.delete(leaseId);
    const answer = await post({
      path: `/api/stt/lease/${encodeURIComponent(leaseId)}/end`,
      body: { seconds },
      sessionUuid,
    });
    if (answer.kind !== "answered") return answer;
    if (
      answer.status === 404 &&
      LeaseNotFoundSchema.safeParse(answer.body).success
    ) {
      return { kind: "leaseNotFound" };
    }
    if (isSignedOutStatus(answer.status)) return { kind: "signedOut" };
    if (answer.status >= 200 && answer.status < 300) return { kind: "ended" };
    return { kind: "failed", reason: `HTTP ${answer.status}` };
  }

  return { request, end };
}
