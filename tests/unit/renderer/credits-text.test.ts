import { describe, expect, test } from "vitest";
import {
  balanceTooltip,
  creditLines,
  creditsText,
} from "@/renderer/shared/credits-text";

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

describe("the balance broken down by where the Credits came from", () => {
  test("lists plan Credits first with their reset date, then packs, free and gift, adding up grants of one source", () => {
    expect(
      creditLines({
        credits: {
          balance: 1500,
          grants: [
            { source: "gift", remaining: 10, expiresAt: null },
            { source: "pack", remaining: 400, expiresAt: null },
            { source: "pack", remaining: 250, expiresAt: null },
            {
              source: "plan",
              remaining: 840,
              expiresAt: "2027-01-01T12:00:00.000Z",
            },
          ],
        },
      }),
    ).toEqual([
      { label: "Plan", amount: "840 Credits", note: "Resets Jan 1" },
      { label: "Packs", amount: "650 Credits", note: null },
      { label: "Gift", amount: "10 Credits", note: null },
    ]);
  });

  test("an empty balance lists nothing", () => {
    expect(creditLines({ credits: { balance: 0, grants: [] } })).toEqual([]);
  });
});
