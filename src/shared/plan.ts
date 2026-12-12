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

export type Plan = { name: PlanName };

export type PaidPlanName = Exclude<PlanName, "free">;

export const PLAN_MONTHLY_CREDITS = {
  pro: 999,
  pro_plus: 2999,
  ultra: 5999,
} as const satisfies Record<PaidPlanName, number>;

export const FREE_SIGNUP_CREDITS = 50;

const ProfilePlanNameSchema = z.object({ plan: z.enum(PLAN_NAMES) });

export function planOf({ profile }: { profile: unknown }): Plan | null {
  const named = ProfilePlanNameSchema.safeParse(profile);
  return named.success ? { name: named.data.plan } : null;
}

const siteUrl = ({ apiBaseUrl }: { apiBaseUrl: string }): string =>
  (apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, "");

export const pricingUrl = ({ apiBaseUrl }: { apiBaseUrl: string }): string =>
  `${siteUrl({ apiBaseUrl })}/pricing`;

export const buyCreditsUrl = ({ apiBaseUrl }: { apiBaseUrl: string }): string =>
  `${siteUrl({ apiBaseUrl })}/settings`;
