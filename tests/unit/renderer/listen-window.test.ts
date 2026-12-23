import { describe, expect, test } from "vitest";
import {
  barTitle,
  formatElapsed,
  idealWindowHeight,
  needsResize,
  selectedPresetValue,
  sessionChange,
  stopwatchAfter,
  stoppedStopwatch,
  stopwatchSeconds,
} from "@/renderer/listen/listen-state";

describe("the session", () => {
  test("a session that begins clears the transcript and the insights only when it is new, not resumed", () => {
    expect(
      sessionChange({
        wasActive: false,
        state: { status: "inSession", resumed: false },
      }),
    ).toEqual({ kind: "started", isNew: true });
    expect(
      sessionChange({
        wasActive: false,
        state: { status: "inSession", resumed: true },
      }),
    ).toEqual({ kind: "started", isNew: false });
  });

  test("a session that is paused or over has stopped", () => {
    expect(
      sessionChange({ wasActive: true, state: { status: "paused" } }),
    ).toEqual({ kind: "ended" });
    expect(
      sessionChange({ wasActive: true, state: { status: "beforeSession" } }),
    ).toEqual({ kind: "ended" });
  });

  test("a repeated state is no change", () => {
    expect(
      sessionChange({
        wasActive: true,
        state: { status: "inSession", resumed: false },
      }),
    ).toEqual({ kind: "unchanged" });
    expect(
      sessionChange({ wasActive: false, state: { status: "paused" } }),
    ).toEqual({ kind: "unchanged" });
    expect(
      sessionChange({ wasActive: false, state: { status: "beforeSession" } }),
    ).toEqual({ kind: "unchanged" });
  });
});

describe("the elapsed time (B22)", () => {
  test("keeps counting from where it stopped after Stop then Resume", () => {
    const started = stopwatchAfter({
      watch: stoppedStopwatch,
      change: { kind: "started", isNew: true },
      now: 0,
    });
    const paused = stopwatchAfter({
      watch: started,
      change: { kind: "ended" },
      now: 65_000,
    });
    const resumed = stopwatchAfter({
      watch: paused,
      change: { kind: "started", isNew: false },
      now: 100_000,
    });

    expect(
      formatElapsed({
        seconds: stopwatchSeconds({ watch: paused, now: 99_000 }),
      }),
    ).toBe("01:05");
    expect(
      formatElapsed({
        seconds: stopwatchSeconds({ watch: resumed, now: 105_000 }),
      }),
    ).toBe("01:10");
  });

  test("starts again from zero for a new session", () => {
    const ended = stopwatchAfter({
      watch: stopwatchAfter({
        watch: stoppedStopwatch,
        change: { kind: "started", isNew: true },
        now: 0,
      }),
      change: { kind: "ended" },
      now: 30_000,
    });

    const fresh = stopwatchAfter({
      watch: ended,
      change: { kind: "started", isNew: true },
      now: 50_000,
    });

    expect(stopwatchSeconds({ watch: fresh, now: 52_000 })).toBe(2);
  });
});

describe("the bar", () => {
  test("says what a click on the copy button copies while the pointer is over it", () => {
    expect(
      barTitle({ isHovering: true, viewMode: "transcript", elapsed: "00:05" }),
    ).toBe("Copy Transcript");
    expect(
      barTitle({ isHovering: true, viewMode: "insights", elapsed: "00:05" }),
    ).toBe("Copy Analysis");
  });

  test("otherwise says Live insights, or the time listened beside the transcript", () => {
    expect(
      barTitle({ isHovering: false, viewMode: "insights", elapsed: "00:05" }),
    ).toBe("Live insights");
    expect(
      barTitle({ isHovering: false, viewMode: "transcript", elapsed: "00:05" }),
    ).toBe("Listening 00:05");
  });

  test("the timer reads minutes and seconds, two digits each", () => {
    expect(formatElapsed({ seconds: 0 })).toBe("00:00");
    expect(formatElapsed({ seconds: 65 })).toBe("01:05");
    expect(formatElapsed({ seconds: 3599 })).toBe("59:59");
    expect(formatElapsed({ seconds: 6000 })).toBe("100:00");
  });
});

describe("the preset select", () => {
  test("shows the chosen preset, or the empty choice when none is chosen", () => {
    expect(selectedPresetValue({ presetId: "sales" })).toBe("sales");
    expect(selectedPresetValue({ presetId: null })).toBe("");
  });
});

describe("the window height", () => {
  test("is the bar, the content and the footer, between 250 and 500", () => {
    const sizes = { topBarHeight: 34, footerHeight: 36, menuRoom: 0 };
    expect(idealWindowHeight({ ...sizes, contentHeight: 300 })).toBe(370);
    expect(idealWindowHeight({ ...sizes, contentHeight: 50 })).toBe(250);
    expect(idealWindowHeight({ ...sizes, contentHeight: 900 })).toBe(500);
  });

  test("an open model menu gets its room on top, past the limit", () => {
    expect(
      idealWindowHeight({
        topBarHeight: 34,
        contentHeight: 900,
        footerHeight: 36,
        menuRoom: 360,
      }),
    ).toBe(860);
  });

  test("a resize is asked for when the window is more than 5 px off the content plus 10 px, clamped", () => {
    expect(needsResize({ containerHeight: 300, windowHeight: 310 })).toBe(
      false,
    );
    expect(needsResize({ containerHeight: 300, windowHeight: 316 })).toBe(true);
    expect(needsResize({ containerHeight: 300, windowHeight: 305 })).toBe(
      false,
    );
    expect(needsResize({ containerHeight: 100, windowHeight: 250 })).toBe(
      false,
    );
    expect(needsResize({ containerHeight: 900, windowHeight: 500 })).toBe(
      false,
    );
    expect(needsResize({ containerHeight: 900, windowHeight: 400 })).toBe(true);
  });
});
