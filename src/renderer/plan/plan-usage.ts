import {
  creditLines,
  creditsText,
  type CreditLine,
} from "@/renderer/shared/credits-text";
import type { Credits } from "@/shared/credits";
import type { UserState } from "@/shared/ipc-types";
import { PLAN_LABELS, type Plan } from "@/shared/plan";

export type PlanState =
  | { kind: "loading" }
  | { kind: "loaded"; plan: Plan | null };

export const loadingPlanState: PlanState = { kind: "loading" };

export const applyUserState = ({
  userState,
}: {
  userState: UserState;
}): PlanState => ({
  kind: "loaded",
  plan: userState.currentUser?.plan ?? null,
});

export const applyCurrentUser = ({
  state,
  userState,
}: {
  state: PlanState;
  userState: UserState;
}): PlanState =>
  state.kind === "loaded" ? state : applyUserState({ userState });

export type PlanTexts =
  | { kind: "loading" }
  | {
      kind: "shown";
      balance: string;
      lines: CreditLine[];
      plan: string | null;
      upgrade: boolean;
    };

export function planTexts({
  state,
  credits,
}: {
  state: PlanState;
  credits: Credits | null;
}): PlanTexts {
  if (state.kind === "loading") return { kind: "loading" };
  const { plan } = state;
  return {
    kind: "shown",
    balance:
      credits === null
        ? "Your Credits balance is not available right now."
        : creditsText(credits.balance),
    lines: credits === null ? [] : creditLines({ credits }),
    plan: plan === null ? null : `${PLAN_LABELS[plan.name]} plan`,
    upgrade: plan?.name === "free",
  };
}
