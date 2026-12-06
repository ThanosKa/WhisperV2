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

export type Plan = {
  name: PlanName;
  responses: Meter;
  listening: Meter;
  resetsAt: string;
};

const ProfilePlanSchema = z
  .object({
    plan: z.enum(PLAN_NAMES),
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
  .transform(({ plan, apiQuota, sttQuota }): Plan => ({
    name: plan,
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
  const parsed = ProfilePlanSchema.safeParse(profile);
  return parsed.success ? parsed.data : null;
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
}): Plan => ({ ...plan, responses: quota });

export type ListeningQuota =
  | { kind: "available" }
  | { kind: "exceeded"; resetAt: string | null };

export const listeningQuotaOf = ({ plan }: { plan: Plan }): ListeningQuota =>
  plan.listening.remaining > 0
    ? { kind: "available" }
    : { kind: "exceeded", resetAt: plan.resetsAt };

export const pricingUrl = ({ apiBaseUrl }: { apiBaseUrl: string }): string =>
  `${(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, "")}/pricing`;
