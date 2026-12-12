import { describe, expect, test } from "vitest";
import { creditsUsage } from "@/renderer/shared/credits-usage";
import type { CreditGrant, Credits } from "@/shared/credits";
import { PLAN_MONTHLY_CREDITS } from "@/shared/plan";
import { madeUpPlan } from "@/tests/support/made-up-plan";

const RENEWS = "2027-01-01T12:00:00.000Z";

const creditsOf = (grants: CreditGrant[]): Credits => ({
  balance: grants.reduce((sum, grant) => sum + grant.remaining, 0),
  grants,
});

const planGrant = (remaining: number): CreditGrant => ({
  source: "plan",
  remaining,
  expiresAt: RENEWS,
});

describe("the Credits meter on a paid plan", () => {
  test("shows the share of this month's grant used, with the renewal date", () => {
    expect(
      creditsUsage({
        plan: madeUpPlan(),
        credits: creditsOf([planGrant(599)]),
      }),
    ).toEqual({
      kind: "used",
      percent: 40,
      label: "40% used this month",
      caption: "Renews Jan 1",
      tone: "primary",
    });
  });

  test("reads the grant of the plan the account is on", () => {
    const usage = creditsUsage({
      plan: madeUpPlan({ name: "ultra" }),
      credits: creditsOf([planGrant(2999)]),
    });
    expect(usage).toMatchObject({ percent: 50 });
  });

  test("names the Credits outside the plan without a number, and only those left", () => {
    const usage = creditsUsage({
      plan: madeUpPlan(),
      credits: creditsOf([
        planGrant(PLAN_MONTHLY_CREDITS.pro),
        { source: "pack", remaining: 500, expiresAt: null },
        { source: "free", remaining: 0, expiresAt: null },
        { source: "gift", remaining: 10, expiresAt: null },
      ]),
    });
    expect(usage).toMatchObject({
      percent: 0,
      caption: "Renews Jan 1 · Plus pack and gift Credits",
    });
  });

  test("turns amber near the end of the grant, and says 100% only once it is empty", () => {
    expect(
      creditsUsage({
        plan: madeUpPlan(),
        credits: creditsOf([planGrant(150)]),
      }),
    ).toMatchObject({ percent: 84, tone: "warning" });
    expect(
      creditsUsage({ plan: madeUpPlan(), credits: creditsOf([planGrant(1)]) }),
    ).toMatchObject({ percent: 99, tone: "warning" });
    expect(
      creditsUsage({
        plan: madeUpPlan(),
        credits: creditsOf([planGrant(PLAN_MONTHLY_CREDITS.pro)]),
      }),
    ).toMatchObject({ percent: 0, tone: "primary" });
  });

  test("an empty balance is red and says the account is out of Credits", () => {
    expect(
      creditsUsage({ plan: madeUpPlan(), credits: creditsOf([planGrant(0)]) }),
    ).toEqual({
      kind: "used",
      percent: 100,
      label: "100% used this month",
      caption: "Out of Credits · Renews Jan 1",
      tone: "destructive",
    });
  });

  test("a used-up plan with pack Credits left is full but not out", () => {
    expect(
      creditsUsage({
        plan: madeUpPlan(),
        credits: creditsOf([
          planGrant(0),
          { source: "pack", remaining: 200, expiresAt: null },
        ]),
      }),
    ).toMatchObject({
      percent: 100,
      caption: "Renews Jan 1 · Plus pack Credits",
      tone: "destructive",
    });
  });
});

describe("the Credits meter on the Free plan", () => {
  test("shows the share of the sign-up Credits used, with no renewal", () => {
    expect(
      creditsUsage({
        plan: madeUpPlan({ name: "free" }),
        credits: creditsOf([
          { source: "free", remaining: 40, expiresAt: null },
        ]),
      }),
    ).toEqual({
      kind: "used",
      percent: 20,
      label: "20% of free Credits used",
      caption: null,
      tone: "primary",
    });
  });
});

describe("the Credits meter without a plan or a balance", () => {
  test("says the balance is not available when it could not be read, and never guesses", () => {
    expect(creditsUsage({ plan: madeUpPlan(), credits: null })).toEqual({
      kind: "unavailable",
    });
  });

  test("shows the balance when the plan is unknown, since there is nothing to measure it against", () => {
    expect(
      creditsUsage({
        plan: null,
        credits: { balance: 1240, grants: [] },
      }),
    ).toEqual({ kind: "balance", balance: "1,240 Credits" });
  });
});
