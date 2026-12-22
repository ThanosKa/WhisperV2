import { describe, expect, test } from "vitest";
import {
  carriedToScreen,
  fittedHeight,
  keptOnScreen,
  panelFrames,
  planSpot,
  resizedHeader,
  settingsFrame,
  settingsSpot,
  snappedHeader,
  startingHeader,
  steppedHeader,
  toastFrame,
} from "@/main/window/placement";

const screen = { x: 0, y: 25, width: 1920, height: 1055 };
const header = { x: 784, y: 46, width: 353, height: 47 };
const ask = { width: 750, height: 300 };
const listen = { width: 400, height: 250 };

describe("window placement", () => {
  test("the header starts centered near the top of the screen", () => {
    expect(startingHeader({ screen })).toEqual(header);
  });

  test("the header starts centered on a screen that does not begin at the left edge", () => {
    const besideDock = { x: 70, y: 25, width: 1850, height: 1055 };
    expect(startingHeader({ screen: besideDock })).toMatchObject({ x: 819 });
  });

  describe("Listen and Ask", () => {
    test("Ask alone sits centered under the header", () => {
      expect(panelFrames({ header, screen, ask, listen: null })).toEqual({
        ask: { x: 586, y: 101, width: 750, height: 300 },
      });
    });

    test("Listen alone sits centered under the header", () => {
      expect(panelFrames({ header, screen, ask: null, listen })).toEqual({
        listen: { x: 761, y: 101, width: 400, height: 250 },
      });
    });

    test("both open: Ask stays centered and Listen sits to its left", () => {
      expect(panelFrames({ header, screen, ask, listen })).toEqual({
        ask: { x: 586, y: 101, width: 750, height: 300 },
        listen: { x: 178, y: 101, width: 400, height: 250 },
      });
    });

    test("both open at the left edge: Listen keeps an 8 px margin and Ask moves right", () => {
      const atLeft = { ...header, x: 0 };
      expect(panelFrames({ header: atLeft, screen, ask, listen })).toEqual({
        ask: { x: 416, y: 101, width: 750, height: 300 },
        listen: { x: 8, y: 101, width: 400, height: 250 },
      });
    });

    test("both open at the right edge: Ask keeps an 8 px margin and Listen follows", () => {
      const atRight = { ...header, x: 1567 };
      expect(panelFrames({ header: atRight, screen, ask, listen })).toEqual({
        ask: { x: 1162, y: 101, width: 750, height: 300 },
        listen: { x: 754, y: 101, width: 400, height: 250 },
      });
    });

    test("a header near the bottom opens the windows above it", () => {
      const low = { ...header, y: 900 };
      expect(panelFrames({ header: low, screen, ask, listen: null })).toEqual({
        ask: { x: 586, y: 592, width: 750, height: 300 },
      });
    });

    test("with neither open there is nothing to place", () => {
      expect(panelFrames({ header, screen, ask: null, listen: null })).toEqual(
        {},
      );
    });
  });

  test("Settings opens under the header's right end", () => {
    const settings = { width: 240, height: 300 };
    expect(settingsSpot({ header, settings, screen })).toEqual({
      x: 997,
      y: 98,
    });
    expect(
      settingsSpot({ header: { ...header, x: 1567 }, settings, screen }),
    ).toEqual({ x: 1670, y: 98 });
  });

  test("Settings is as tall as its content, up to the screen", () => {
    expect(
      settingsFrame({
        header,
        settings: { width: 240, height: 300 },
        screen,
      }),
    ).toEqual({ x: 997, y: 98, width: 240, height: 300 });
    const tall = settingsFrame({
      header,
      settings: { width: 240, height: 5000 },
      screen,
    });
    expect(tall.y).toBeGreaterThanOrEqual(screen.y);
    expect(tall.y + tall.height).toBeLessThanOrEqual(screen.y + screen.height);
  });

  test("Plan opens under the header's left end", () => {
    expect(
      planSpot({ header, plan: { width: 280, height: 160 }, screen }),
    ).toEqual({ x: 796, y: 98 });
  });

  test("the recovery toast opens centered under the header", () => {
    expect(toastFrame({ header })).toEqual({
      x: 826,
      y: 103,
      width: 270,
      height: 125,
    });
  });

  test("a header resize keeps its center and stays on screen", () => {
    expect(
      resizedHeader({ header, screen, size: { width: 500, height: 60 } }),
    ).toEqual({
      x: 711,
      y: 46,
      width: 500,
      height: 60,
    });
    expect(
      resizedHeader({
        header: { ...header, x: 0 },
        screen,
        size: { width: 500, height: 60 },
      }),
    ).toEqual({ x: 0, y: 46, width: 500, height: 60 });
  });

  test("a position is clamped to the work area", () => {
    expect(
      keptOnScreen({
        point: { x: -50, y: 2000 },
        size: header,
        screen,
      }),
    ).toEqual({ x: 0, y: 1033 });
  });

  test("an arrow step moves 80 px and stops at the screen edge", () => {
    expect(steppedHeader({ header, direction: "right", screen })).toEqual({
      x: 864,
      y: 46,
    });
    expect(steppedHeader({ header, direction: "up", screen })).toEqual({
      x: 784,
      y: 25,
    });
  });

  test("an edge snap moves to that edge only", () => {
    expect(snappedHeader({ header, direction: "right", screen })).toEqual({
      x: 1567,
      y: 46,
    });
    expect(snappedHeader({ header, direction: "down", screen })).toEqual({
      x: 784,
      y: 1033,
    });
  });

  describe("height changes", () => {
    const fit = { limits: { min: 250, max: 500 }, screen, header };

    test("a height is held between the window's limits", () => {
      const bounds = { x: 178, y: 101, width: 400, height: 250 };
      expect(fittedHeight({ frame: bounds, height: 600, ...fit })).toEqual({
        ...bounds,
        height: 500,
      });
      expect(fittedHeight({ frame: bounds, height: 100, ...fit })).toEqual(
        bounds,
      );
    });

    test("a window that would pass the screen bottom moves up", () => {
      const bounds = { x: 178, y: 800, width: 400, height: 250 };
      expect(fittedHeight({ frame: bounds, height: 450, ...fit })).toEqual({
        x: 178,
        y: 620,
        width: 400,
        height: 450,
      });
    });
  });

  test("moving to another display keeps the relative place", () => {
    const other = { x: 1920, y: 0, width: 1280, height: 700 };
    expect(carriedToScreen({ frame: header, from: screen, to: other })).toEqual(
      { x: 2443, y: 14 },
    );
  });
});
