import type { BrowserWindow, Rectangle } from "electron";

const FRAME_MS = 8;
const SLIDE_MS = 300;
const FADE_MS = 250;

const easeOut = (progress: number) => 1 - (1 - progress) ** 3;

const between = ({
  from,
  to,
  eased,
}: {
  from: number;
  to: number;
  eased: number;
}) => from + (to - from) * eased;

type Track = "frame" | "opacity";

export function createMotion() {
  const running = new Map<BrowserWindow, Map<Track, NodeJS.Timeout>>();

  const forget = ({ win, track }: { win: BrowserWindow; track: Track }) => {
    const tracks = running.get(win);
    const timer = tracks?.get(track);
    if (timer) clearTimeout(timer);
    tracks?.delete(track);
    if (tracks?.size === 0) running.delete(win);
  };

  const tween = ({
    win,
    track,
    durationMs,
    draw,
    onDone,
  }: {
    win: BrowserWindow;
    track: Track;
    durationMs: number;
    draw: (eased: number) => void;
    onDone: (() => void) | undefined;
  }) => {
    forget({ win, track });
    if (win.isDestroyed()) return;
    const startedAt = Date.now();
    const next = () => {
      const tracks = running.get(win) ?? new Map<Track, NodeJS.Timeout>();
      tracks.set(track, setTimeout(frame, FRAME_MS));
      running.set(win, tracks);
    };
    const frame = () => {
      if (win.isDestroyed()) {
        forget({ win, track });
        return;
      }
      const progress = Math.min(1, (Date.now() - startedAt) / durationMs);
      draw(easeOut(progress));
      if (progress < 1) {
        next();
        return;
      }
      forget({ win, track });
      onDone?.();
    };
    next();
  };

  return {
    slide({
      win,
      to,
      onDone,
    }: {
      win: BrowserWindow;
      to: Rectangle;
      onDone?: () => void;
    }) {
      if (win.isDestroyed()) return;
      const from = win.getBounds();
      tween({
        win,
        track: "frame",
        durationMs: SLIDE_MS,
        onDone,
        draw: (eased) =>
          win.setBounds(
            eased === 1
              ? to
              : {
                  x: Math.round(between({ from: from.x, to: to.x, eased })),
                  y: Math.round(between({ from: from.y, to: to.y, eased })),
                  width: Math.round(
                    between({ from: from.width, to: to.width, eased }),
                  ),
                  height: Math.round(
                    between({ from: from.height, to: to.height, eased }),
                  ),
                },
          ),
      });
    },

    fade({
      win,
      to,
      onDone,
    }: {
      win: BrowserWindow;
      to: number;
      onDone?: () => void;
    }) {
      if (win.isDestroyed()) return;
      const from = win.getOpacity();
      tween({
        win,
        track: "opacity",
        durationMs: FADE_MS,
        onDone,
        draw: (eased) =>
          win.setOpacity(eased === 1 ? to : between({ from, to, eased })),
      });
    },

    isSliding: (): boolean =>
      [...running.values()].some((tracks) => tracks.has("frame")),
  };
}

export type Motion = ReturnType<typeof createMotion>;
