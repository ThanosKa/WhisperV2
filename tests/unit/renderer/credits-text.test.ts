import { describe, expect, test } from "vitest";
import { balanceTooltip, creditsText } from "@/renderer/shared/credits-text";

describe("a Credits amount", () => {
  test("is a whole number with thousands separators", () => {
    expect(creditsText(1240)).toBe("1,240 Credits");
    expect(creditsText(0)).toBe("0 Credits");
    expect(creditsText(1)).toBe("1 Credit");
  });
});

describe("the plan button's tooltip", () => {
  test("gives the balance, or says it is not available, and never guesses", () => {
    expect(balanceTooltip({ credits: { balance: 1240, grants: [] } })).toBe(
      "You have 1,240 Credits.",
    );
    expect(balanceTooltip({ credits: null })).toBe(
      "Your Credits balance is not available.",
    );
  });
});
