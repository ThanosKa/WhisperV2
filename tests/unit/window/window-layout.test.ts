import { describe, expect, test } from "vitest";
import {
  clampToWorkArea,
  edgePosition,
  featureWindowLayout,
  headerResize,
  heightAdjustment,
  initialHeaderBounds,
  planPosition,
  positionOnDisplay,
  recoveryToastBounds,
  settingsPosition,
  stepPosition,
} from "@/main/window/window-layout";

const workArea = { x: 0, y: 25, width: 1920, height: 1055 };
const header = { x: 784, y: 46, width: 353, height: 47 };
const ask = { width: 750, height: 300 };
const listen = { width: 400, height: 250 };

describe("window layout", () => {
  test("the header starts centered near the top of the screen", () => {
    expect(initialHeaderBounds({ workArea })).toEqual(header);
  });

  describe("Listen and Ask", () => {
    test("Ask alone sits centered under the header", () => {
      expect(
        featureWindowLayout({ header, workArea, ask, listen: null }),
      ).toEqual({ ask: { x: 586, y: 101, width: 750, height: 300 } });
    });

    test("Listen alone sits centered under the header", () => {
      expect(
        featureWindowLayout({ header, workArea, ask: null, listen }),
      ).toEqual({ listen: { x: 761, y: 101, width: 400, height: 250 } });
    });

    test("both open: Ask stays centered and Listen sits to its left", () => {
      expect(featureWindowLayout({ header, workArea, ask, listen })).toEqual({
        ask: { x: 586, y: 101, width: 750, height: 300 },
        listen: { x: 178, y: 101, width: 400, height: 250 },
      });
    });

    test("both open at the left edge: Listen keeps an 8 px margin and Ask moves right", () => {
      const atLeft = { ...header, x: 0 };
      expect(
        featureWindowLayout({ header: atLeft, workArea, ask, listen }),
      ).toEqual({
        ask: { x: 416, y: 101, width: 750, height: 300 },
        listen: { x: 8, y: 101, width: 400, height: 250 },
      });
    });

    test("both open at the right edge: Ask keeps an 8 px margin and Listen follows", () => {
      const atRight = { ...header, x: 1567 };
      expect(
        featureWindowLayout({ header: atRight, workArea, ask, listen }),
      ).toEqual({
        ask: { x: 1162, y: 101, width: 750, height: 300 },
        listen: { x: 754, y: 101, width: 400, height: 250 },
      });
    });

    test("a header near the bottom opens the windows above it", () => {
      const low = { ...header, y: 900 };
      expect(
        featureWindowLayout({ header: low, workArea, ask, listen: null }),
      ).toEqual({ ask: { x: 586, y: 592, width: 750, height: 300 } });
    });

    test("with neither open there is nothing to place", () => {
      expect(
        featureWindowLayout({ header, workArea, ask: null, listen: null }),
      ).toEqual({});
    });
  });

  test("Settings opens under the header's right end", () => {
    const settings = { width: 240, height: 300 };
    expect(settingsPosition({ header, settings, workArea })).toEqual({
      x: 997,
      y: 98,
    });
    expect(
      settingsPosition({ header: { ...header, x: 1567 }, settings, workArea }),
    ).toEqual({ x: 1670, y: 98 });
  });

  test("Plan opens under the header's left end", () => {
    expect(
      planPosition({ header, plan: { width: 280, height: 160 }, workArea }),
    ).toEqual({ x: 796, y: 98 });
  });

  test("the recovery toast opens centered under the header", () => {
    expect(recoveryToastBounds({ header })).toEqual({
      x: 826,
      y: 103,
      width: 270,
      height: 125,
    });
  });

  test("a header resize keeps its center and stays on screen", () => {
    expect(headerResize({ header, workArea, width: 500, height: 60 })).toEqual({
      x: 711,
      y: 46,
      width: 500,
      height: 60,
    });
    expect(
      headerResize({
        header: { ...header, x: 0 },
        workArea,
        width: 500,
        height: 60,
      }),
    ).toEqual({ x: 0, y: 46, width: 500, height: 60 });
  });

  test("a position is clamped to the work area", () => {
    expect(
      clampToWorkArea({
        position: { x: -50, y: 2000 },
        size: header,
        workArea,
      }),
    ).toEqual({ x: 0, y: 1033 });
  });

  test("an arrow step moves 80 px and stops at the screen edge", () => {
    expect(stepPosition({ header, direction: "right", workArea })).toEqual({
      x: 864,
      y: 46,
    });
    expect(stepPosition({ header, direction: "up", workArea })).toEqual({
      x: 784,
      y: 25,
    });
  });

  test("an edge snap moves to that edge only", () => {
    expect(edgePosition({ header, direction: "right", workArea })).toEqual({
      x: 1567,
      y: 46,
    });
    expect(edgePosition({ header, direction: "down", workArea })).toEqual({
      x: 784,
      y: 1033,
    });
  });

  describe("height changes", () => {
    const limits = { minHeight: 250, maxHeight: 500, workArea, header };

    test("a height is held between the window's limits", () => {
      const bounds = { x: 178, y: 101, width: 400, height: 250 };
      expect(
        heightAdjustment({ bounds, targetHeight: 600, ...limits }),
      ).toEqual({ ...bounds, height: 500 });
      expect(
        heightAdjustment({ bounds, targetHeight: 100, ...limits }),
      ).toEqual(bounds);
    });

    test("a window that would pass the screen bottom moves up", () => {
      const bounds = { x: 178, y: 800, width: 400, height: 250 };
      expect(
        heightAdjustment({ bounds, targetHeight: 450, ...limits }),
      ).toEqual({ x: 178, y: 620, width: 400, height: 450 });
    });
  });

  test("moving to another display keeps the relative place", () => {
    const other = { x: 1920, y: 0, width: 1280, height: 700 };
    expect(
      positionOnDisplay({ bounds: header, from: workArea, to: other }),
    ).toEqual({ x: 2443, y: 14 });
  });
});
