import type { EventArgs } from "@/shared/ipc-channels";
import type { UserState } from "@/shared/ipc-types";
import { PLAN_LABELS, withResponseQuota, type Plan } from "@/shared/plan";

export type PlanState =
  | { kind: "loading" }
  | { kind: "loaded"; plan: Plan | null };

export type QuotaUpdate = EventArgs["quota:update"][0];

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

export function applyQuotaUpdate({
  state,
  update,
}: {
  state: PlanState;
  update: QuotaUpdate;
}): PlanState {
  if (state.kind === "loading" || state.plan === null) return state;
  return {
    kind: "loaded",
    plan: withResponseQuota({ plan: state.plan, quota: update }),
  };
}

export type PlanTexts =
  | { kind: "loading" }
  | {
      kind: "shown";
      primary: string;
      secondary: string | null;
      meeting: string | null;
    };

function meetingText({ seconds }: { seconds: number }): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60)
    return `Meeting Time: ${Math.floor(minutes / 60)}h ${minutes % 60}m remaining`;
  return `Meeting Time: ${minutes}m remaining`;
}

export function planTexts({ state }: { state: PlanState }): PlanTexts {
  if (state.kind === "loading") return { kind: "loading" };
  const { plan } = state;
  if (plan === null)
    return {
      kind: "shown",
      primary: "Plan details are not available right now.",
      secondary: null,
      meeting: null,
    };
  const { name, limits } = plan;
  if (limits === null)
    return {
      kind: "shown",
      primary: `The ${PLAN_LABELS[name]} plan's limits are not available right now.`,
      secondary: null,
      meeting: null,
    };
  return {
    kind: "shown",
    primary: `You have ${limits.responses.remaining} responses left.`,
    secondary: `The ${PLAN_LABELS[name]} plan is limited to ${limits.responses.limit} responses per day.`,
    meeting: meetingText({ seconds: limits.listening.remaining }),
  };
}
