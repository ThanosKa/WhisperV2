import type { BrowserWindow } from "electron";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMotion } from "@/main/window/motion";
import { createFakeElectronWindow } from "@/tests/support/fake-electron-window";

const fakeWindow = () => {
  const fake = createFakeElectronWindow({
    x: 0,
    y: 0,
    width: 100,
    height: 100,
  });
  return { fake, win: fake as unknown as BrowserWindow };
};

describe("window motion", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("a slide lands exactly on its target after 300 ms, then reports done", () => {
    const motion = createMotion();
    const { fake, win } = fakeWindow();
    const done = vi.fn();

    motion.slide({
      win,
      to: { x: 33, y: 7, width: 120, height: 90 },
      onDone: done,
    });
    vi.advanceTimersByTime(296);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(8);

    expect(fake.getBounds()).toEqual({ x: 33, y: 7, width: 120, height: 90 });
    expect(done).toHaveBeenCalledOnce();
  });

  test("a new slide on the same window replaces the running one, whose done never runs", () => {
    const motion = createMotion();
    const { fake, win } = fakeWindow();
    const first = vi.fn();
    const second = vi.fn();

    motion.slide({
      win,
      to: { x: 500, y: 0, width: 100, height: 100 },
      onDone: first,
    });
    vi.advanceTimersByTime(100);
    motion.slide({
      win,
      to: { x: 0, y: 200, width: 100, height: 100 },
      onDone: second,
    });
    vi.advanceTimersByTime(1000);

    expect(fake.getBounds()).toMatchObject({ y: 200 });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  test("a new fade takes over from the opacity the running one reached", () => {
    const motion = createMotion();
    const { fake, win } = fakeWindow();
    const fadedOut = vi.fn();

    motion.fade({ win, to: 0, onDone: fadedOut });
    vi.advanceTimersByTime(48);
    const reached = fake.getOpacity();
    motion.fade({ win, to: 1 });
    vi.advanceTimersByTime(8);

    expect(fake.getOpacity()).toBeGreaterThan(reached);
    vi.advanceTimersByTime(1000);
    expect(fake.getOpacity()).toBe(1);
    expect(fadedOut).not.toHaveBeenCalled();
  });

  test("only slides count as moving; fades do not", () => {
    const motion = createMotion();
    const { win } = fakeWindow();

    motion.fade({ win, to: 0 });
    expect(motion.isSliding()).toBe(false);

    motion.slide({ win, to: { x: 10, y: 10, width: 100, height: 100 } });
    expect(motion.isSliding()).toBe(true);
    vi.advanceTimersByTime(304);
    expect(motion.isSliding()).toBe(false);
  });

  test("a window destroyed mid-slide drops it without calling done", () => {
    const motion = createMotion();
    const { fake, win } = fakeWindow();
    const done = vi.fn();

    motion.slide({
      win,
      to: { x: 400, y: 0, width: 100, height: 100 },
      onDone: done,
    });
    vi.advanceTimersByTime(40);
    fake.destroy();
    vi.advanceTimersByTime(400);

    expect(done).not.toHaveBeenCalled();
    expect(motion.isSliding()).toBe(false);
  });
});
