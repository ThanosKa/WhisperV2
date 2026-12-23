import { describe, expect, test } from "vitest";
import {
  type KeyPress,
  movesFocus,
} from "@/renderer/shared/keyboard-focus-state";

const press = (over: Partial<KeyPress>): KeyPress => ({
  key: "Tab",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  targetTag: "BUTTON",
  ...over,
});

describe("the keys that show the focus ring", () => {
  test("Tab does, from anywhere", () => {
    expect(movesFocus({ press: press({}) })).toBe(true);
    expect(movesFocus({ press: press({ targetTag: "TEXTAREA" }) })).toBe(true);
  });

  test("an arrow, Home and End do on a control, not while they move the caret", () => {
    for (const key of ["ArrowDown", "Home", "End"]) {
      expect(movesFocus({ press: press({ key }) })).toBe(true);
      expect(movesFocus({ press: press({ key, targetTag: "TEXTAREA" }) })).toBe(
        false,
      );
    }
  });

  test("typing, Enter, Escape and shortcuts don't", () => {
    for (const key of ["a", "Enter", "Escape", " "])
      expect(movesFocus({ press: press({ key }) })).toBe(false);
    expect(movesFocus({ press: press({ metaKey: true }) })).toBe(false);
  });
});
