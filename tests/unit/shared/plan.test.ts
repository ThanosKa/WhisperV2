import { describe, expect, test } from "vitest";
import { PLAN_NAMES, buyCreditsUrl, planOf, pricingUrl } from "@/shared/plan";
import { madeUpProfile as profile } from "@/tests/support/made-up-plan";

describe("planOf, the plan in a WhisperAPP profile", () => {
  test("reads every plan name", () => {
    for (const name of PLAN_NAMES)
      expect(planOf({ profile: { ...profile, plan: name } })).toEqual({
        name,
      });
  });

  test("a plan name it cannot read gives no plan, never a guessed one", () => {
    expect(planOf({ profile: { ...profile, plan: "team" } })).toBeNull();
    expect(planOf({ profile: { ...profile, plan: null } })).toBeNull();
    expect(planOf({ profile: { uid: "u1" } })).toBeNull();
  });
});

test("the pricing and Buy Credits pages are on the WhisperAPP base URL", () => {
  expect(pricingUrl({ apiBaseUrl: "http://127.0.0.1:4010/" })).toBe(
    "http://127.0.0.1:4010/pricing",
  );
  expect(pricingUrl({ apiBaseUrl: "" })).toBe(
    "https://www.app-whisper.com/pricing",
  );
  expect(buyCreditsUrl({ apiBaseUrl: "http://127.0.0.1:4010/" })).toBe(
    "http://127.0.0.1:4010/settings",
  );
  expect(buyCreditsUrl({ apiBaseUrl: "" })).toBe(
    "https://www.app-whisper.com/settings",
  );
});
