import { describe, expect, test } from "vitest";
import {
  PLAN_NAMES,
  higherPlansUrl,
  listeningQuotaOf,
  planOf,
  pricingUrl,
  responseQuotaOf,
  withResponseQuota,
} from "@/shared/plan";
import {
  MADE_UP_RESET_AT,
  madeUpLimits,
  madeUpPlan,
  madeUpProfile as profile,
} from "@/tests/support/made-up-plan";

describe("planOf, the plan in a WhisperAPP profile", () => {
  test("reads the plan, both daily meters and the usage day's reset", () => {
    expect(planOf({ profile })).toEqual(madeUpPlan());
  });

  test("every plan has a limit on both meters; none is unlimited", () => {
    for (const name of PLAN_NAMES) {
      const plan = planOf({ profile: { ...profile, plan: name } });
      expect(plan?.limits?.responses.limit).toBe(40);
      expect(plan?.limits?.listening.limit).toBe(2400);
    }
  });

  test("a plan name it cannot read gives no plan, never a guessed one", () => {
    expect(planOf({ profile: { ...profile, plan: "team" } })).toBeNull();
    expect(planOf({ profile: { ...profile, plan: null } })).toBeNull();
    expect(planOf({ profile: { uid: "u1" } })).toBeNull();
  });

  test("quotas it cannot read keep the plan's name and leave its limits unavailable", () => {
    const withoutLimits = madeUpPlan({ name: "pro", limits: null });
    expect(planOf({ profile: { ...profile, apiQuota: null } })).toEqual(
      withoutLimits,
    );
    expect(
      planOf({ profile: { ...profile, apiQuota: { limit: 40, used: 3 } } }),
    ).toEqual(withoutLimits);
    expect(
      planOf({
        profile: {
          ...profile,
          sttQuota: { ...profile.sttQuota, resetAt: "tomorrow" },
        },
      }),
    ).toEqual(withoutLimits);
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
  const quota = { limit: 40, used: 4, remaining: 36 };
  expect(withResponseQuota({ plan: madeUpPlan(), quota })).toEqual(
    madeUpPlan({ limits: madeUpLimits({ responses: quota }) }),
  );
  const withoutLimits = madeUpPlan({ limits: null });
  expect(withResponseQuota({ plan: withoutLimits, quota })).toBe(withoutLimits);
});

test("listening is used up when no seconds are left, until the usage day resets", () => {
  expect(listeningQuotaOf({ plan: madeUpPlan() })).toEqual({
    kind: "available",
  });
  expect(
    listeningQuotaOf({
      plan: madeUpPlan({
        limits: madeUpLimits({
          listening: { used: 2400, limit: 2400, remaining: 0 },
        }),
      }),
    }),
  ).toEqual({ kind: "exceeded", resetAt: MADE_UP_RESET_AT });
  expect(listeningQuotaOf({ plan: madeUpPlan({ limits: null }) })).toEqual({
    kind: "available",
  });
});

test("the pricing page is on the WhisperAPP base URL", () => {
  expect(pricingUrl({ apiBaseUrl: "http://127.0.0.1:4010/" })).toBe(
    "http://127.0.0.1:4010/pricing",
  );
  expect(pricingUrl({ apiBaseUrl: "" })).toBe(
    "https://www.app-whisper.com/pricing",
  );
});

test("the pricing page is offered for a higher limit on every plan but Ultra", () => {
  const apiBaseUrl = "http://127.0.0.1:4010";
  for (const name of ["free", "pro", "pro_plus", null] as const)
    expect(higherPlansUrl({ name, apiBaseUrl })).toBe(
      "http://127.0.0.1:4010/pricing",
    );
  expect(higherPlansUrl({ name: "ultra", apiBaseUrl })).toBeNull();
});
