import { describe, expect, test } from "vitest";
import {
  accelerator,
  KEYBIND_ACTIONS,
  KEYBINDS,
  keyCaps,
  modifierCap,
} from "@/shared/keybinds";

describe("keybinds", () => {
  test("each action has one accelerator Electron can register, and no two share one", () => {
    const accelerators = KEYBIND_ACTIONS.map((action) =>
      accelerator(KEYBINDS[action]),
    );

    expect(accelerator(KEYBINDS.toggleVisibility)).toBe("CommandOrControl+\\");
    expect(accelerator(KEYBINDS.snapLeft)).toBe("CommandOrControl+Shift+Left");
    expect(new Set(accelerators).size).toBe(KEYBIND_ACTIONS.length);
  });

  test("shows a Mac user the symbols on their keyboard", () => {
    expect(keyCaps({ actions: ["toggleVisibility"], isMac: true })).toEqual([
      "⌘",
      "\\",
    ]);
    expect(keyCaps({ actions: ["snapRight"], isMac: true })).toEqual([
      "⌘",
      "⇧",
      "→",
    ]);
  });

  test("shows everyone else Ctrl and Shift", () => {
    expect(keyCaps({ actions: ["nextStep"], isMac: false })).toEqual([
      "Ctrl",
      "↵",
    ]);
    expect(keyCaps({ actions: ["snapLeft"], isMac: false })).toEqual([
      "Ctrl",
      "Shift",
      "←",
    ]);
  });

  test("the key held with the arrows is the one on the user's keyboard", () => {
    expect(modifierCap({ isMac: true })).toBe("⌘");
    expect(modifierCap({ isMac: false })).toBe("Ctrl");
  });

  test("two actions that share a modifier show it once", () => {
    expect(
      keyCaps({ actions: ["moveLeft", "moveRight"], isMac: true }),
    ).toEqual(["⌘", "←", "→"]);
  });
});
