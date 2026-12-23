import { describe, expect, test } from "vitest";
import type { AiChoice, AiSettings } from "@/shared/agent-contract";
import {
  EFFORT_OPTIONS,
  applyChanged,
  applyLoaded,
  applySaved,
  effortLabel,
  menuPlacement,
  modelOptions,
  pickChoice,
  shownChoice,
  type PickerState,
} from "@/renderer/shared/ai-picker-state";

const free: AiSettings = {
  ask: { model: "claude-sonnet-5-6", effort: "medium" },
  listen: { model: "claude-haiku-5-5", effort: "low" },
  allowedModels: ["claude-sonnet-5-6", "claude-haiku-5-5"],
};

describe("the model list", () => {
  test("shows every model, and locks the ones the plan does not include", () => {
    expect(
      modelOptions({ settings: free }).map(({ label, locked }) => ({
        label,
        locked,
      })),
    ).toEqual([
      { label: "Fable 5.2", locked: true },
      { label: "Opus 5.6", locked: true },
      { label: "Sonnet 5.6", locked: false },
      { label: "Haiku 5.5", locked: false },
    ]);
  });
});

describe("the effort list", () => {
  test("uses the contract's labels without the Recommended note, marks Medium as recommended and warns only on Max", () => {
    expect(EFFORT_OPTIONS).toEqual([
      { effort: "low", label: "Low", recommended: false, warning: null },
      { effort: "medium", label: "Medium", recommended: true, warning: null },
      { effort: "high", label: "High", recommended: false, warning: null },
      {
        effort: "xhigh",
        label: "Extra high",
        recommended: false,
        warning: null,
      },
      {
        effort: "max",
        label: "Max",
        recommended: false,
        warning: "Max uses far more Credits.",
      },
    ]);
  });
});

describe("the chip", () => {
  test("names the effort without the Recommended note", () => {
    expect(effortLabel({ effort: "medium" })).toBe("Medium");
    expect(effortLabel({ effort: "xhigh" })).toBe("Extra high");
  });

  test("shows an open chat's own model with the saved effort, which its next question uses", () => {
    const chat: AiChoice = { model: "claude-opus-5-6", effort: "high" };
    const loaded: PickerState = {
      kind: "loaded",
      settings: free,
      saveFailed: false,
    };

    expect(
      shownChoice({ state: loaded, use: "ask", chatChoice: chat }),
    ).toEqual({ model: "claude-opus-5-6", effort: free.ask.effort });
    expect(
      shownChoice({ state: loaded, use: "ask", chatChoice: undefined }),
    ).toEqual(free.ask);
    expect(
      shownChoice({ state: { kind: "loading" }, use: "ask", chatChoice: chat }),
    ).toEqual(chat);
    expect(
      shownChoice({
        state: { kind: "loading" },
        use: "ask",
        chatChoice: undefined,
      }),
    ).toBeUndefined();
  });
});

describe("picking a model or an effort", () => {
  test("saves both uses, changing only the one picked", () => {
    expect(
      pickChoice({ settings: free, use: "ask", choice: { effort: "high" } }),
    ).toEqual({
      kind: "save",
      change: {
        ask: { model: "claude-sonnet-5-6", effort: "high" },
        listen: free.listen,
      },
      settings: {
        ...free,
        ask: { model: "claude-sonnet-5-6", effort: "high" },
      },
    });

    const listen = pickChoice({
      settings: free,
      use: "listen",
      choice: { model: "claude-sonnet-5-6" },
    });
    expect(listen).toMatchObject({
      kind: "save",
      change: {
        ask: free.ask,
        listen: { model: "claude-sonnet-5-6", effort: "low" },
      },
    });
  });

  test("a locked model saves nothing", () => {
    expect(
      pickChoice({
        settings: free,
        use: "ask",
        choice: { model: "claude-opus-5-6" },
      }),
    ).toEqual({ kind: "locked" });
  });

  test("picking what is already chosen saves nothing", () => {
    expect(
      pickChoice({ settings: free, use: "ask", choice: { effort: "medium" } }),
    ).toEqual({ kind: "unchanged" });
  });
});

describe("the saved and loaded choice", () => {
  test("a save main accepted shows main's settings", () => {
    const saved = { ...free, ask: { ...free.ask, effort: "max" as const } };
    expect(
      applySaved({
        before: free,
        result: { kind: "loaded", settings: saved },
      }),
    ).toEqual({ kind: "loaded", settings: saved, saveFailed: false });
  });

  test("a failed save goes back to the choice before it and says so", () => {
    expect(
      applySaved({
        before: free,
        result: {
          kind: "failed",
          failure: { code: "network", message: "fetch failed" },
        },
      }),
    ).toEqual({ kind: "loaded", settings: free, saveFailed: true });
  });

  test("a failed load keeps its code so the panel can name it", () => {
    expect(
      applyLoaded({
        result: {
          kind: "failed",
          failure: { code: "signed_out", message: "" },
        },
      }),
    ).toEqual({ kind: "failed", code: "signed_out" });
  });
});

describe("settings that main reads again", () => {
  const pro: AiSettings = {
    ...free,
    ask: { model: "claude-opus-5-6", effort: "high" },
    allowedModels: ["claude-opus-5-6", ...free.allowedModels],
  };

  test("replace what a loading or loaded picker shows", () => {
    expect(applyChanged({ state: { kind: "loading" }, settings: pro })).toEqual(
      { kind: "loaded", settings: pro, saveFailed: false },
    );
    expect(
      applyChanged({
        state: { kind: "loaded", settings: free, saveFailed: false },
        settings: pro,
      }),
    ).toEqual({ kind: "loaded", settings: pro, saveFailed: false });
  });

  test("keep a failed save's message, so the refused choice is still explained", () => {
    expect(
      applyChanged({
        state: { kind: "loaded", settings: free, saveFailed: true },
        settings: free,
      }),
    ).toEqual({ kind: "loaded", settings: free, saveFailed: true });
  });
});

describe("where the model menu opens", () => {
  const screen = { top: 25, height: 875 };
  const at = (top: number) => ({ top, bottom: top + 24 });

  test("a short chat has no room above, so the menu opens below and asks for room there", () => {
    expect(
      menuPlacement({
        trigger: at(60),
        window: { top: 100, height: 100 },
        screen,
      }),
    ).toEqual({ side: "bottom", maxHeight: 394, roomBelow: 400 });
  });

  test("a tall chat has room above, so the menu opens over it and the window keeps its size", () => {
    expect(
      menuPlacement({
        trigger: at(640),
        window: { top: 100, height: 680 },
        screen,
      }),
    ).toEqual({ side: "top", maxHeight: 394, roomBelow: 0 });
  });

  test("with too little room on both sides it takes the larger one and fits inside it", () => {
    expect(
      menuPlacement({
        trigger: at(250),
        window: { top: 100, height: 290 },
        screen: { top: 25, height: 575 },
      }),
    ).toEqual({ side: "top", maxHeight: 244, roomBelow: 0 });
    expect(
      menuPlacement({
        trigger: at(200),
        window: { top: 100, height: 240 },
        screen: { top: 25, height: 575 },
      }),
    ).toEqual({ side: "bottom", maxHeight: 270, roomBelow: 276 });
  });

  test("a short chat above the header still opens below, because its window grows upward", () => {
    expect(
      menuPlacement({
        trigger: at(60),
        window: { top: 700, height: 100 },
        screen,
      }),
    ).toEqual({ side: "bottom", maxHeight: 394, roomBelow: 400 });
  });
});
