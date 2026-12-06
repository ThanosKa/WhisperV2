import type { Plan } from "@/shared/plan";

export const MADE_UP_RESET_AT = "2026-12-07T00:00:00.000Z";

export const madeUpPlan = (overrides: Partial<Plan> = {}): Plan => ({
  name: "pro",
  responses: { used: 3, limit: 40, remaining: 37 },
  listening: { used: 600, limit: 2400, remaining: 1800 },
  resetsAt: MADE_UP_RESET_AT,
  ...overrides,
});
