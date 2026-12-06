import type { BrowserWindow, Rectangle } from "electron";
import type { WindowLayout } from "./window-layout";

type Position = { x: number; y: number };

type AnimationOptions = {
  onComplete?: (() => void) | undefined;
  duration?: number | undefined;
};

type FadeOptions = {
  win: BrowserWindow;
  from?: number | undefined;
  to: number;
  duration?: number | undefined;
  onComplete?: (() => void) | undefined;
};

export class WindowAnimator {
  private readonly windowFor: (
    name: keyof WindowLayout,
  ) => BrowserWindow | null;
  private readonly animationDuration = 300;
  private readonly animations = new Map<
    BrowserWindow,
    ReturnType<typeof setTimeout> | "first-step"
  >();

  get isAnimating(): boolean {
    return this.animations.size > 0;
  }

  constructor(windowFor: (name: keyof WindowLayout) => BrowserWindow | null) {
    this.windowFor = windowFor;
  }

  private isWindowValid(win: BrowserWindow): boolean {
    if (win.isDestroyed()) {
      this.stop(win);
      return false;
    }
    return true;
  }

  private stop(win: BrowserWindow) {
    const timer = this.animations.get(win);
    if (timer !== undefined && timer !== "first-step") clearTimeout(timer);
    this.animations.delete(win);
  }

  fade({ win, from, to, duration = 250, onComplete }: FadeOptions) {
    if (!this.isWindowValid(win)) return;
    const startOpacity = from ?? win.getOpacity();
    const startTime = Date.now();

    const step = () => {
      if (!this.isWindowValid(win)) return;
      const progress = Math.min(1, (Date.now() - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      win.setOpacity(startOpacity + (to - startOpacity) * eased);

      if (progress < 1) {
        setTimeout(step, 8);
      } else {
        win.setOpacity(to);
        if (onComplete) onComplete();
      }
    };
    step();
  }

  animateWindowBounds({
    win,
    targetBounds,
    ...options
  }: { win: BrowserWindow; targetBounds: Rectangle } & AnimationOptions) {
    const pending = this.animations.get(win);
    if (pending !== undefined && pending !== "first-step")
      clearTimeout(pending);

    if (!this.isWindowValid(win)) return;

    this.animations.set(win, "first-step");

    const startBounds = win.getBounds();
    const startTime = Date.now();
    const duration = options.duration || this.animationDuration;

    const step = () => {
      if (!this.isWindowValid(win)) return;

      const progress = Math.min(1, (Date.now() - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);

      const newBounds = {
        x: Math.round(startBounds.x + (targetBounds.x - startBounds.x) * eased),
        y: Math.round(startBounds.y + (targetBounds.y - startBounds.y) * eased),
        width: Math.round(
          startBounds.width + (targetBounds.width - startBounds.width) * eased,
        ),
        height: Math.round(
          startBounds.height +
            (targetBounds.height - startBounds.height) * eased,
        ),
      };
      win.setBounds(newBounds);

      if (progress < 1) {
        this.animations.set(win, setTimeout(step, 8));
      } else {
        win.setBounds(targetBounds);
        this.animations.delete(win);

        if (options.onComplete) options.onComplete();
      }
    };
    step();
  }

  animateWindowPosition({
    win,
    targetPosition,
    ...options
  }: { win: BrowserWindow; targetPosition: Position } & AnimationOptions) {
    if (!this.isWindowValid(win)) return;
    const currentBounds = win.getBounds();
    const targetBounds = { ...currentBounds, ...targetPosition };
    this.animateWindowBounds({ win, targetBounds, ...options });
  }

  animateLayout({
    layout,
    animated = true,
  }: {
    layout: WindowLayout;
    animated?: boolean;
  }) {
    for (const name of ["ask", "listen"] as const) {
      const win = this.windowFor(name);
      const targetBounds = layout[name];
      if (win && !win.isDestroyed() && targetBounds) {
        if (animated) {
          this.animateWindowBounds({ win, targetBounds });
        } else {
          win.setBounds(targetBounds);
        }
      }
    }
  }
}
