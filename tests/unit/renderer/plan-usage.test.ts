import { describe, expect, test } from "vitest";
import type { UserState } from "@/shared/ipc-types";
import type { Credits } from "@/shared/credits";
import type { Plan } from "@/shared/plan";
import {
  applyCurrentUser,
  applyUserState,
  loadingPlanState,
  planTexts,
  type PlanState,
} from "@/renderer/plan/plan-usage";
import { madeUpPlan } from "@/tests/support/made-up-plan";

const signedIn = ({ plan }: { plan: Plan | null }): UserState => ({
  isLoggedIn: true,
  currentUser: { uid: "u1", plan },
});
const signedOut: UserState = { isLoggedIn: false, currentUser: null };
const loaded = (plan: Plan | null): PlanState => ({ kind: "loaded", plan });

describe("the plan card's state", () => {
  test("a user state brings the signed-in user's plan", () => {
    expect(
      applyUserState({ userState: signedIn({ plan: madeUpPlan() }) }),
    ).toEqual(loaded(madeUpPlan()));
  });

  test("a signed-out user or an unread plan loads with no plan, never a guessed one", () => {
    expect(applyUserState({ userState: signedOut })).toEqual(loaded(null));
    expect(applyUserState({ userState: signedIn({ plan: null }) })).toEqual(
      loaded(null),
    );
  });

  test("the first fetch fills a loading card and keeps what an event already brought", () => {
    const userState = signedIn({ plan: madeUpPlan() });
    expect(applyCurrentUser({ state: loadingPlanState, userState })).toEqual(
      loaded(madeUpPlan()),
    );
    const fresh = loaded(madeUpPlan({ name: "ultra" }));
    expect(applyCurrentUser({ state: fresh, userState })).toBe(fresh);
  });
});

const credits: Credits = {
  balance: 1240,
  grants: [
    { source: "pack", remaining: 400, expiresAt: "2027-06-01T12:00:00.000Z" },
    { source: "plan", remaining: 840, expiresAt: "2027-01-01T12:00:00.000Z" },
  ],
};

describe("the plan card's texts", () => {
  test("say nothing while loading", () => {
    expect(planTexts({ state: loadingPlanState, credits })).toEqual({
      kind: "loading",
    });
  });

  test("show the balance in whole Credits, plan Credits first with their reset date, then packs", () => {
    expect(planTexts({ state: loaded(madeUpPlan()), credits })).toEqual({
      kind: "shown",
      balance: "1,240 Credits",
      lines: [
        { label: "Plan", amount: "840 Credits", note: "Resets Jan 1" },
        { label: "Packs", amount: "400 Credits", note: null },
      ],
      plan: "Pro plan",
      upgrade: false,
    });
  });

  test("offer Upgrade only on the Free plan", () => {
    expect(
      planTexts({ state: loaded(madeUpPlan({ name: "free" })), credits }),
    ).toMatchObject({ plan: "Free plan", upgrade: true });
    expect(
      planTexts({ state: loaded(madeUpPlan({ name: "ultra" })), credits }),
    ).toMatchObject({ plan: "Ultra plan", upgrade: false });
  });

  test("say the balance is not available when it could not be read, and never guess one", () => {
    expect(planTexts({ state: loaded(null), credits: null })).toEqual({
      kind: "shown",
      balance: "Your Credits balance is not available right now.",
      lines: [],
      plan: null,
      upgrade: false,
    });
  });
});
