import { describe, expect, test } from "vitest";
import {
  listenButtonText,
  listenStatusOf,
  planLabel,
  planPricingUrl,
} from "@/renderer/header/main-header-state";
import { PLAN_LABELS, planOf } from "@/shared/plan";
import { madeUpPlan, madeUpProfile } from "@/tests/support/made-up-plan";

describe("listenStatusOf", () => {
  test("a successful change shows main's next status", () => {
    expect(
      listenStatusOf({ result: { success: true, nextStatus: "inSession" } }),
    ).toBe("inSession");
    expect(
      listenStatusOf({ result: { success: true, nextStatus: "paused" } }),
    ).toBe("paused");
    expect(
      listenStatusOf({
        result: { success: true, nextStatus: "beforeSession" },
      }),
    ).toBe("beforeSession");
  });

  test("a failed change goes back to before the session, whatever status it names", () => {
    expect(
      listenStatusOf({
        result: {
          success: false,
          nextStatus: "inSession",
          error: "STT_AUDIO_QUOTA_EXCEEDED",
        },
      }),
    ).toBe("beforeSession");
    expect(listenStatusOf({ result: { success: false } })).toBe(
      "beforeSession",
    );
  });

  test("an empty status is before the session", () => {
    expect(listenStatusOf({ result: { success: true, nextStatus: "" } })).toBe(
      "beforeSession",
    );
  });
});

describe("listenButtonText", () => {
  test("names what a click does now", () => {
    expect(listenButtonText({ status: "beforeSession" })).toBe("Listen");
    expect(listenButtonText({ status: "inSession" })).toBe("Stop");
    expect(listenButtonText({ status: "paused" })).toBe("Resume");
    expect(listenButtonText({ status: "afterSession" })).toBe("Done");
  });
});

describe("the plan button", () => {
  test("names a paid plan, offers the upgrade on Free, and stays neutral on an unread plan", () => {
    expect(planLabel({ plan: madeUpPlan({ name: "pro" }) })).toBe("Pro plan");
    expect(planLabel({ plan: madeUpPlan({ name: "pro_plus" }) })).toBe(
      "Pro Plus plan",
    );
    expect(planLabel({ plan: madeUpPlan({ name: "ultra" }) })).toBe(
      "Ultra plan",
    );
    expect(planLabel({ plan: madeUpPlan({ name: "free" }) })).toBe(
      "Upgrade to Pro",
    );
    expect(planLabel({ plan: null })).toBe("Your plan");
  });

  test("a click opens the pricing page only on Free", () => {
    const apiBaseUrl = "http://127.0.0.1:4010";
    expect(
      planPricingUrl({ plan: madeUpPlan({ name: "free" }), apiBaseUrl }),
    ).toBe("http://127.0.0.1:4010/pricing");
    expect(planPricingUrl({ plan: null, apiBaseUrl })).toBeNull();
    expect(
      planPricingUrl({ plan: madeUpPlan({ name: "ultra" }), apiBaseUrl }),
    ).toBeNull();
  });
});

describe("the plan button when the profile is only partly readable", () => {
  const apiBaseUrl = "http://127.0.0.1:4010";

  test("a paid plan shows that plan, never the upgrade", () => {
    for (const name of ["pro", "pro_plus", "ultra"] as const) {
      const plan = planOf({
        profile: { ...madeUpProfile, plan: name },
      });
      expect(planLabel({ plan })).toBe(`${PLAN_LABELS[name]} plan`);
      expect(planPricingUrl({ plan, apiBaseUrl })).toBeNull();
    }
  });

  test("a plan name it cannot read shows a neutral label and opens nothing", () => {
    const plan = planOf({ profile: { ...madeUpProfile, plan: "team" } });
    expect(planLabel({ plan })).toBe("Your plan");
    expect(planPricingUrl({ plan, apiBaseUrl })).toBeNull();
  });
});
