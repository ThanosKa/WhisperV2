import { describe, expect, test } from "vitest";
import type { UserState } from "@/shared/ipc-types";
import { PLAN_NAMES, type Plan } from "@/shared/plan";
import {
  applyCurrentUser,
  applyQuotaUpdate,
  applyUserState,
  loadingPlanState,
  planTexts,
  type PlanState,
} from "@/renderer/plan/plan-usage";
import { madeUpLimits, madeUpPlan } from "@/tests/support/made-up-plan";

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

  test("an answer's quota updates the responses and keeps the plan and listening time", () => {
    expect(
      applyQuotaUpdate({
        state: loaded(madeUpPlan()),
        update: { limit: 40, used: 4, remaining: 36 },
      }),
    ).toEqual(
      loaded(
        madeUpPlan({
          limits: madeUpLimits({
            responses: { limit: 40, used: 4, remaining: 36 },
          }),
        }),
      ),
    );
  });

  test("an answer's quota cannot invent a plan", () => {
    const update = { limit: 40, used: 4, remaining: 36 };
    expect(applyQuotaUpdate({ state: loadingPlanState, update })).toBe(
      loadingPlanState,
    );
    const none = loaded(null);
    expect(applyQuotaUpdate({ state: none, update })).toBe(none);
  });
});

describe("the plan card's texts", () => {
  test("say nothing while loading", () => {
    expect(planTexts({ state: loadingPlanState })).toEqual({ kind: "loading" });
  });

  test("give every plan its responses left, its daily limit and its listening time; none is unlimited", () => {
    for (const name of PLAN_NAMES)
      expect(planTexts({ state: loaded(madeUpPlan({ name })) })).toEqual({
        kind: "shown",
        primary: "You have 37 responses left.",
        secondary: `The ${{ free: "Free", pro: "Pro", pro_plus: "Pro Plus", ultra: "Ultra" }[name]} plan is limited to 40 responses per day.`,
        meeting: "Meeting Time: 30m remaining",
      });
  });

  test("count listening time in hours from 60 minutes", () => {
    expect(
      planTexts({
        state: loaded(
          madeUpPlan({
            limits: madeUpLimits({
              listening: { used: 0, limit: 12000, remaining: 3 * 3600 + 330 },
            }),
          }),
        ),
      }),
    ).toMatchObject({ meeting: "Meeting Time: 3h 5m remaining" });
  });

  test("name a plan whose limits could not be read, and say only that they are not available", () => {
    expect(
      planTexts({ state: loaded(madeUpPlan({ name: "ultra", limits: null })) }),
    ).toEqual({
      kind: "shown",
      primary: "The Ultra plan's limits are not available right now.",
      secondary: null,
      meeting: null,
    });
  });

  test("say the plan is not available when it could not be read", () => {
    expect(planTexts({ state: loaded(null) })).toEqual({
      kind: "shown",
      primary: "Plan details are not available right now.",
      secondary: null,
      meeting: null,
    });
  });
});
