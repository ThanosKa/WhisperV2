import { describe, expect, test } from "vitest";
import type { UserState } from "@/shared/ipc-types";
import {
  applyCurrentUser,
  applyQuotaUpdate,
  applyUserState,
  defaultPlanState,
  loadingPlanState,
  planTexts,
  type PlanState,
} from "@/renderer/plan/plan-usage";

const userState = ({
  plan,
  apiQuota,
  sttQuota,
}: {
  plan?: string;
  apiQuota?: Record<string, unknown>;
  sttQuota?: Record<string, unknown>;
}): UserState => ({
  currentUserMode: "webapp",
  hasCurrentUser: true,
  currentUserId: "u1",
  isLoggedIn: true,
  currentUser: { uid: "u1", plan, apiQuota, sttQuota },
});

const loaded = (state: PlanState) => {
  if (state.kind !== "loaded") throw new Error("expected a loaded state");
  return state;
};

describe("applyUserState", () => {
  test("takes the plan and the response quota from the user", () => {
    const state = applyUserState({
      state: loadingPlanState,
      userState: userState({
        plan: "pro",
        apiQuota: { used: 3, remaining: 7, daily: 10 },
      }),
    });

    expect(loaded(state).usage).toEqual({
      plan: "pro",
      used: 3,
      remaining: 7,
      limit: 10,
    });
  });

  test("takes the meeting time quota when the user has one", () => {
    const state = applyUserState({
      state: loadingPlanState,
      userState: userState({
        apiQuota: { used: 0, remaining: 10 },
        sttQuota: {
          audioSecondsUsed: 60,
          audioSecondsLimit: 900,
          audioSecondsRemaining: 840,
        },
      }),
    });

    expect(loaded(state).sttUsage).toEqual({
      used: 60,
      limit: 900,
      remaining: 840,
    });
  });

  test("a free user with no daily limit gets the default of 10, a pro user none", () => {
    const free = applyUserState({
      state: loadingPlanState,
      userState: userState({ apiQuota: { remaining: 4 } }),
    });
    const pro = applyUserState({
      state: loadingPlanState,
      userState: userState({ plan: "pro", apiQuota: { remaining: 4 } }),
    });

    expect(loaded(free).usage?.limit).toBe(10);
    expect(loaded(pro).usage?.limit).toBeNull();
  });

  test("a user with no quota leaves the usage as it was and ends the loading", () => {
    const before = loaded(defaultPlanState);
    const state = applyUserState({
      state: defaultPlanState,
      userState: userState({ plan: "pro" }),
    });

    expect(state).toEqual({ ...before, kind: "loaded" });
  });

  test("a signed-out state changes nothing", () => {
    const signedOut: UserState = {
      currentUserMode: "unauthenticated",
      hasCurrentUser: false,
      currentUserId: null,
      isLoggedIn: false,
      currentUser: null,
    };

    expect(
      applyUserState({ state: loadingPlanState, userState: signedOut }),
    ).toBe(loadingPlanState);
  });

  test("shows the defaults for a signed-out user at the first load", () => {
    expect(loaded(defaultPlanState)).toEqual({
      kind: "loaded",
      usage: { plan: "free", used: 0, remaining: 0, limit: 10 },
      sttUsage: { used: 0, limit: 900, remaining: 900 },
    });
  });
});

describe("applyCurrentUser", () => {
  const signedOut: UserState = {
    currentUserMode: "unauthenticated",
    hasCurrentUser: false,
    currentUserId: null,
    isLoggedIn: false,
    currentUser: null,
  };

  test("shows the defaults for a signed-out user", () => {
    expect(
      applyCurrentUser({ state: loadingPlanState, userState: signedOut }),
    ).toBe(defaultPlanState);
  });

  test("shows the defaults for a user with no response quota, without asking the network", () => {
    expect(
      applyCurrentUser({
        state: loadingPlanState,
        userState: userState({ plan: "pro" }),
      }),
    ).toBe(defaultPlanState);
  });

  test("takes the quota of a user who has one", () => {
    const state = applyCurrentUser({
      state: loadingPlanState,
      userState: userState({ apiQuota: { remaining: 4 } }),
    });

    expect(loaded(state).usage?.remaining).toBe(4);
  });

  test("keeps what an event already brought", () => {
    const fresh = applyUserState({
      state: loadingPlanState,
      userState: userState({ apiQuota: { remaining: 2 } }),
    });

    expect(applyCurrentUser({ state: fresh, userState: signedOut })).toBe(
      fresh,
    );
  });
});

describe("applyQuotaUpdate", () => {
  const pro: PlanState = applyUserState({
    state: loadingPlanState,
    userState: userState({
      plan: "ultra",
      apiQuota: { used: 1, remaining: 99, daily: 100 },
    }),
  });

  test("keeps the plan and takes the numbers it was sent", () => {
    const state = applyQuotaUpdate({
      state: pro,
      update: { used: 5, remaining: 95 },
    });

    expect(loaded(state).usage).toEqual({
      plan: "ultra",
      used: 5,
      remaining: 95,
      limit: 100,
    });
  });

  test("works out the remaining from the limit and used when it is not sent", () => {
    const state = applyQuotaUpdate({
      state: pro,
      update: { limit: 20, used: 8 },
    });

    expect(loaded(state).usage).toEqual({
      plan: "ultra",
      used: 8,
      remaining: 12,
      limit: 20,
    });
  });

  test("guesses the plan from the limit when there was none", () => {
    expect(
      loaded(
        applyQuotaUpdate({
          state: loadingPlanState,
          update: { limit: 1000, used: 0 },
        }),
      ).usage?.plan,
    ).toBe("pro");
    expect(
      loaded(
        applyQuotaUpdate({
          state: loadingPlanState,
          update: { limit: 10, used: 0 },
        }),
      ).usage?.plan,
    ).toBe("free");
  });

  test("an update with no numbers changes nothing", () => {
    expect(applyQuotaUpdate({ state: pro, update: {} })).toBe(pro);
  });
});

describe("planTexts", () => {
  const texts = ({
    plan,
    remaining = 0,
    limit = 10,
    sttRemaining,
  }: {
    plan: string;
    remaining?: number;
    limit?: number;
    sttRemaining?: number;
  }) =>
    planTexts({
      state: {
        kind: "loaded",
        usage: { plan, used: 0, remaining, limit },
        sttUsage:
          sttRemaining === undefined
            ? null
            : { used: 0, limit: 900, remaining: sttRemaining },
      },
    });

  test("says nothing while loading", () => {
    expect(planTexts({ state: loadingPlanState })).toEqual({ kind: "loading" });
  });

  test("tells a limited user how many responses are left and the daily limit", () => {
    expect(texts({ plan: "free", remaining: 7, sttRemaining: 840 })).toEqual({
      kind: "shown",
      primary: "You have 7 responses left.",
      secondary: "The Free plan is limited to 10 responses per day.",
      meeting: "Meeting Time: 14m remaining",
    });
  });

  test("names a plan with underscores in words", () => {
    expect(texts({ plan: "pro_plus" })).toMatchObject({
      secondary: "The Pro Plus plan is limited to 10 responses per day.",
    });
  });

  test("tells an ultra user everything is unlimited", () => {
    expect(texts({ plan: "ultra", sttRemaining: 5 })).toEqual({
      kind: "shown",
      primary: "You have unlimited AI responses",
      secondary: null,
      meeting: "Meeting Time: Unlimited",
    });
  });

  test("counts meeting time in hours from 60 minutes", () => {
    expect(
      texts({ plan: "free", sttRemaining: 3 * 3600 + 5 * 60 + 30 }),
    ).toMatchObject({ meeting: "Meeting Time: 3h 5m remaining" });
  });

  test("has no meeting line without a meeting quota", () => {
    expect(texts({ plan: "free" })).toMatchObject({ meeting: null });
  });
});
