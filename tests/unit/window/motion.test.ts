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

  test("a slide lands exactly on its target after 200 ms, then reports done", () => {
    const motion = createMotion({ prefersReducedMotion: () => false });
    const { fake, win } = fakeWindow();
    const done = vi.fn();

    motion.slide({
      win,
      to: { x: 33, y: 7, width: 120, height: 90 },
      onDone: done,
    });
    vi.advanceTimersByTime(192);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(8);

    expect(fake.getBounds()).toEqual({ x: 33, y: 7, width: 120, height: 90 });
    expect(done).toHaveBeenCalledOnce();
  });

  test("under reduced motion a slide lands at once", () => {
    const motion = createMotion({ prefersReducedMotion: () => true });
    const { fake, win } = fakeWindow();
    const done = vi.fn();
    const to = { x: 33, y: 7, width: 120, height: 90 };

    motion.slide({ win, to, onDone: done });

    expect(fake.getBounds()).toEqual(to);
    expect(done).toHaveBeenCalledOnce();
  });

  test("a new slide on the same window replaces the running one, whose done never runs", () => {
    const motion = createMotion({ prefersReducedMotion: () => false });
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
    const motion = createMotion({ prefersReducedMotion: () => false });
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
    const motion = createMotion({ prefersReducedMotion: () => false });
    const { win } = fakeWindow();

    motion.fade({ win, to: 0 });
    expect(motion.isSliding()).toBe(false);

    motion.slide({ win, to: { x: 10, y: 10, width: 100, height: 100 } });
    expect(motion.isSliding()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(motion.isSliding()).toBe(false);
  });

  test("a slide eases in and out: slow at the start, even around half time", () => {
    const motion = createMotion({ prefersReducedMotion: () => false });
    const { fake, win } = fakeWindow();

    motion.slide({ win, to: { x: 1000, y: 0, width: 100, height: 100 } });
    vi.advanceTimersByTime(40);
    expect(fake.getBounds().x).toBe(32);
    vi.advanceTimersByTime(56);
    expect(fake.getBounds().x).toBe(442);
    vi.advanceTimersByTime(8);
    expect(fake.getBounds().x).toBe(558);
  });

  test("a fade eases out and ends after 150 ms", () => {
    const motion = createMotion({ prefersReducedMotion: () => false });
    const { fake, win } = fakeWindow();
    fake.setOpacity(0);
    const done = vi.fn();

    motion.fade({ win, to: 1, onDone: done });
    vi.advanceTimersByTime(48);
    expect(fake.getOpacity()).toBeCloseTo(1 - 0.68 ** 3);
    vi.advanceTimersByTime(96);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(8);

    expect(fake.getOpacity()).toBe(1);
    expect(done).toHaveBeenCalledOnce();
  });

  test("placing a window sets its frame at once and stops a slide heading elsewhere", () => {
    const motion = createMotion({ prefersReducedMotion: () => false });
    const { fake, win } = fakeWindow();
    const done = vi.fn();

    motion.slide({
      win,
      to: { x: 500, y: 0, width: 100, height: 100 },
      onDone: done,
    });
    vi.advanceTimersByTime(40);
    motion.place({ win, to: { x: 0, y: 300, width: 100, height: 140 } });

    expect(fake.getBounds()).toEqual({ x: 0, y: 300, width: 100, height: 140 });
    expect(motion.isSliding()).toBe(false);
    vi.advanceTimersByTime(400);
    expect(fake.getBounds()).toEqual({ x: 0, y: 300, width: 100, height: 140 });
    expect(done).not.toHaveBeenCalled();
  });

  test("placing a window where its slide already heads lets the slide glide on", () => {
    const motion = createMotion({ prefersReducedMotion: () => false });
    const { fake, win } = fakeWindow();
    const target = { x: 500, y: 0, width: 100, height: 100 };

    motion.slide({ win, to: target });
    vi.advanceTimersByTime(40);
    motion.place({ win, to: target });

    expect(fake.getBounds().x).toBeLessThan(500);
    expect(motion.isSliding()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(fake.getBounds()).toEqual(target);
  });

  test("a window destroyed mid-slide drops it without calling done", () => {
    const motion = createMotion({ prefersReducedMotion: () => false });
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
