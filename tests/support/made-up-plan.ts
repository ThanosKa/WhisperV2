import type { Plan, PlanLimits } from "@/shared/plan";

export const MADE_UP_RESET_AT = "2026-12-07T00:00:00.000Z";

export const madeUpLimits = (
  overrides: Partial<PlanLimits> = {},
): PlanLimits => ({
  responses: { used: 3, limit: 40, remaining: 37 },
  listening: { used: 600, limit: 2400, remaining: 1800 },
  resetsAt: MADE_UP_RESET_AT,
  ...overrides,
});

export const madeUpPlan = ({
  name = "pro",
  limits = madeUpLimits(),
}: Partial<Plan> = {}): Plan => ({ name, limits });

export const madeUpProfile = {
  uid: "u1",
  plan: "pro",
  apiQuota: { daily: 40, used: 3, remaining: 37 },
  sttQuota: {
    audioSecondsUsed: 600,
    audioSecondsLimit: 2400,
    audioSecondsRemaining: 1800,
    resetAt: MADE_UP_RESET_AT,
  },
};
