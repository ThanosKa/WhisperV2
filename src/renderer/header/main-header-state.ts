import { z } from "zod";
import type { EventArgs } from "@/shared/ipc-channels";
import { PLAN_LABELS, pricingUrl, type Plan } from "@/shared/plan";

const ListenStatusSchema = z.enum([
  "beforeSession",
  "inSession",
  "paused",
  "afterSession",
]);
export type ListenStatus = z.infer<typeof ListenStatusSchema>;

export function listenStatusOf({
  result,
}: {
  result: EventArgs["listen:change-session-result"][0];
}): ListenStatus {
  if (!result.success) return "beforeSession";
  const status = ListenStatusSchema.safeParse(result.nextStatus);
  return status.success ? status.data : "beforeSession";
}

export function listenButtonText({
  status,
}: {
  status: ListenStatus;
}): "Listen" | "Stop" | "Resume" | "Done" {
  switch (status) {
    case "beforeSession":
      return "Listen";
    case "inSession":
      return "Stop";
    case "paused":
      return "Resume";
    case "afterSession":
      return "Done";
  }
}

export function planLabel({ plan }: { plan: Plan | null }): string {
  if (plan === null) return "Your plan";
  if (plan.name === "free") return "Upgrade to Pro";
  return `${PLAN_LABELS[plan.name]} plan`;
}

export function planPricingUrl({
  plan,
  apiBaseUrl,
}: {
  plan: Plan | null;
  apiBaseUrl: string;
}): string | null {
  return plan?.name === "free" ? pricingUrl({ apiBaseUrl }) : null;
}
