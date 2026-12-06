import { describe, expect, test } from "vitest";
import {
  PLAN_NAMES,
  listeningQuotaOf,
  planOf,
  pricingUrl,
  responseQuotaOf,
  withResponseQuota,
} from "@/shared/plan";
import { MADE_UP_RESET_AT, madeUpPlan } from "@/tests/support/made-up-plan";

const profile = {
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

describe("planOf, the plan in a WhisperAPP profile", () => {
  test("reads the plan, both daily meters and the usage day's reset", () => {
    expect(planOf({ profile })).toEqual(madeUpPlan());
  });

  test("every plan has a limit on both meters; none is unlimited", () => {
    for (const name of PLAN_NAMES) {
      const plan = planOf({ profile: { ...profile, plan: name } });
      expect(plan?.responses.limit).toBe(40);
      expect(plan?.listening.limit).toBe(2400);
    }
  });

  test("a profile it cannot read in full gives no plan, never a guessed one", () => {
    expect(planOf({ profile: { ...profile, plan: "team" } })).toBeNull();
    expect(planOf({ profile: { ...profile, plan: null } })).toBeNull();
    expect(planOf({ profile: { ...profile, apiQuota: null } })).toBeNull();
    expect(
      planOf({ profile: { ...profile, apiQuota: { limit: 40, used: 3 } } }),
    ).toBeNull();
    expect(
      planOf({
        profile: {
          ...profile,
          sttQuota: { ...profile.sttQuota, resetAt: "tomorrow" },
        },
      }),
    ).toBeNull();
    expect(planOf({ profile: { uid: "u1" } })).toBeNull();
  });
});

describe("responseQuotaOf, the X-RateLimit headers of an answer", () => {
  test("reads the limit, used and remaining responses", () => {
    expect(
      responseQuotaOf({
        headers: new Headers({
          "X-RateLimit-Limit": "40",
          "X-RateLimit-Used": "4",
          "X-RateLimit-Remaining": "36",
        }),
      }),
    ).toEqual({ limit: 40, used: 4, remaining: 36 });
  });

  test("a missing or non-numeric header gives no quota, not a zero", () => {
    expect(responseQuotaOf({ headers: new Headers() })).toBeNull();
    expect(
      responseQuotaOf({
        headers: new Headers({
          "X-RateLimit-Limit": "40",
          "X-RateLimit-Remaining": "36",
        }),
      }),
    ).toBeNull();
    expect(
      responseQuotaOf({
        headers: new Headers({
          "X-RateLimit-Limit": "lots",
          "X-RateLimit-Used": "4",
          "X-RateLimit-Remaining": "36",
        }),
      }),
    ).toBeNull();
  });
});

test("an answer's response quota replaces the plan's and keeps the rest", () => {
  expect(
    withResponseQuota({
      plan: madeUpPlan(),
      quota: { limit: 40, used: 4, remaining: 36 },
    }),
  ).toEqual(madeUpPlan({ responses: { limit: 40, used: 4, remaining: 36 } }));
});

test("listening is used up when no seconds are left, until the usage day resets", () => {
  expect(listeningQuotaOf({ plan: madeUpPlan() })).toEqual({
    kind: "available",
  });
  expect(
    listeningQuotaOf({
      plan: madeUpPlan({
        listening: { used: 2400, limit: 2400, remaining: 0 },
      }),
    }),
  ).toEqual({ kind: "exceeded", resetAt: MADE_UP_RESET_AT });
});

test("the pricing page is on the WhisperAPP base URL", () => {
  expect(pricingUrl({ apiBaseUrl: "http://127.0.0.1:4010/" })).toBe(
    "http://127.0.0.1:4010/pricing",
  );
  expect(pricingUrl({ apiBaseUrl: "" })).toBe(
    "https://www.app-whisper.com/pricing",
  );
});
