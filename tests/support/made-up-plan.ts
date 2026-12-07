import type { Plan } from "@/shared/plan";

export const madeUpPlan = ({ name = "pro" }: Partial<Plan> = {}): Plan => ({
  name,
});

export const madeUpProfile = { uid: "u1", plan: "pro" };
