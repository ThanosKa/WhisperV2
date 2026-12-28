import type { ListenAction, ListenState } from "@/shared/ipc-channels";
import { PLAN_LABELS, pricingUrl, type Plan } from "@/shared/plan";

export type ListenButton = { text: string; action: ListenAction };

export function listenButton({ status }: ListenState): ListenButton {
  switch (status) {
    case "beforeSession":
      return { text: "Listen", action: "start" };
    case "inSession":
      return { text: "Stop", action: "pause" };
    case "paused":
      return { text: "Resume", action: "resume" };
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
