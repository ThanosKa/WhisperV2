export type WhisperAppAnswer = { status: number; body: unknown };

export const leaseIdOf = (count: number) =>
  `00000000-0000-4000-8000-${String(count).padStart(12, "0")}`;

export const sessionStatusAnswer = (
  status: "pending" | "authenticated" | "expired",
): WhisperAppAnswer => ({
  status: 200,
  body: {
    success: true,
    data:
      status === "authenticated"
        ? { status, token: "authenticated" }
        : { status },
  },
});

export const unknownSessionAnswer: WhisperAppAnswer = {
  status: 404,
  body: { success: true, data: { status: "not_found" } },
};

export const profileAnswer = (profile: unknown): WhisperAppAnswer => ({
  status: 200,
  body: { success: true, data: profile },
});

export const invalidSessionAnswer: WhisperAppAnswer = {
  status: 401,
  body: { success: false, error: "Invalid session", code: 401 },
};

export const streamInvalidSessionAnswer: WhisperAppAnswer = {
  status: 401,
  body: {
    success: false,
    error: "Invalid or unauthenticated session",
    code: 401,
  },
};

export const leaseAnswer = ({
  leaseId,
  leaseSeconds,
  keys,
}: {
  leaseId: string;
  leaseSeconds: number;
  keys: { me: string; them: string };
}): WhisperAppAnswer => ({
  status: 200,
  body: {
    ok: true,
    leaseId,
    leaseSeconds,
    expiresAt: new Date(Date.now() + leaseSeconds * 1000).toISOString(),
    keys,
    quotaStatus: {
      audioSecondsUsed: 0,
      audioSecondsRemaining: 2400,
      audioSecondsLimit: 2400,
      resetAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  },
});

export const leaseEndedAnswer = ({
  givenBackSeconds,
}: {
  givenBackSeconds: number;
}): WhisperAppAnswer => ({
  status: 200,
  body: { ok: true, givenBackSeconds },
});

export const leaseSessionNotFoundAnswer: WhisperAppAnswer = {
  status: 404,
  body: { ok: false, code: "NOT_FOUND", message: "Session not found" },
};
