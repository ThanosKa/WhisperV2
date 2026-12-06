import { z } from "zod";

export const DEFAULT_API_BASE_URL = "https://www.app-whisper.com";

export const PLAN_NAMES = ["free", "pro", "pro_plus", "ultra"] as const;
export type PlanName = (typeof PLAN_NAMES)[number];

export const PLAN_LABELS = {
  free: "Free",
  pro: "Pro",
  pro_plus: "Pro Plus",
  ultra: "Ultra",
} as const satisfies Record<PlanName, string>;

export const MeterSchema = z.object({
  used: z.number(),
  limit: z.number(),
  remaining: z.number(),
});
export type Meter = z.infer<typeof MeterSchema>;

export type PlanLimits = {
  responses: Meter;
  listening: Meter;
  resetsAt: string;
};

export type Plan = {
  name: PlanName;
  limits: PlanLimits | null;
};

const ProfilePlanNameSchema = z.object({ plan: z.enum(PLAN_NAMES) });

const ProfileLimitsSchema = z
  .object({
    apiQuota: z.object({
      daily: z.number(),
      used: z.number(),
      remaining: z.number(),
    }),
    sttQuota: z.object({
      audioSecondsUsed: z.number(),
      audioSecondsLimit: z.number(),
      audioSecondsRemaining: z.number(),
      resetAt: z.iso.datetime({ offset: true }),
    }),
  })
  .transform(({ apiQuota, sttQuota }): PlanLimits => ({
    responses: {
      used: apiQuota.used,
      limit: apiQuota.daily,
      remaining: apiQuota.remaining,
    },
    listening: {
      used: sttQuota.audioSecondsUsed,
      limit: sttQuota.audioSecondsLimit,
      remaining: sttQuota.audioSecondsRemaining,
    },
    resetsAt: sttQuota.resetAt,
  }));

export function planOf({ profile }: { profile: unknown }): Plan | null {
  const named = ProfilePlanNameSchema.safeParse(profile);
  if (!named.success) return null;
  const limits = ProfileLimitsSchema.safeParse(profile);
  return { name: named.data.plan, limits: limits.success ? limits.data : null };
}

const headerCount = z
  .string()
  .regex(/^\d+$/)
  .transform((value) => Number(value));

const ResponseQuotaHeadersSchema = z
  .object({
    "x-ratelimit-limit": headerCount,
    "x-ratelimit-used": headerCount,
    "x-ratelimit-remaining": headerCount,
  })
  .transform((headers): Meter => ({
    limit: headers["x-ratelimit-limit"],
    used: headers["x-ratelimit-used"],
    remaining: headers["x-ratelimit-remaining"],
  }));

export function responseQuotaOf({
  headers,
}: {
  headers: Headers;
}): Meter | null {
  const parsed = ResponseQuotaHeadersSchema.safeParse({
    "x-ratelimit-limit": headers.get("x-ratelimit-limit"),
    "x-ratelimit-used": headers.get("x-ratelimit-used"),
    "x-ratelimit-remaining": headers.get("x-ratelimit-remaining"),
  });
  return parsed.success ? parsed.data : null;
}

export const withResponseQuota = ({
  plan,
  quota,
}: {
  plan: Plan;
  quota: Meter;
}): Plan =>
  plan.limits === null
    ? plan
    : { ...plan, limits: { ...plan.limits, responses: quota } };

export type ListeningQuota =
  | { kind: "available" }
  | { kind: "exceeded"; resetAt: string | null };

export const listeningQuotaOf = ({ plan }: { plan: Plan }): ListeningQuota =>
  plan.limits === null || plan.limits.listening.remaining > 0
    ? { kind: "available" }
    : { kind: "exceeded", resetAt: plan.limits.resetsAt };

export const pricingUrl = ({ apiBaseUrl }: { apiBaseUrl: string }): string =>
  `${(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, "")}/pricing`;

export const higherPlansUrl = ({
  name,
  apiBaseUrl,
}: {
  name: PlanName | null;
  apiBaseUrl: string;
}): string | null => (name === "ultra" ? null : pricingUrl({ apiBaseUrl }));
