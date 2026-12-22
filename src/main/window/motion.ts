import type { BrowserWindow, Rectangle } from "electron";

const FRAME_MS = 8;
const SLIDE_MS = 200;
const FADE_MS = 150;

const easeOut = (progress: number) => 1 - (1 - progress) ** 3;

const easeInOut = (progress: number) =>
  progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;

const sameFrame = ({ a, b }: { a: Rectangle; b: Rectangle }) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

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

type Slide = { from: Rectangle; to: Rectangle; eased: number };

const frameOf = ({ from, to, eased }: Slide): Rectangle =>
  eased === 1
    ? to
    : {
        x: Math.round(between({ from: from.x, to: to.x, eased })),
        y: Math.round(between({ from: from.y, to: to.y, eased })),
        width: Math.round(between({ from: from.width, to: to.width, eased })),
        height: Math.round(
          between({ from: from.height, to: to.height, eased }),
        ),
      };

const startReaching = ({
  now,
  to,
  eased,
}: {
  now: number;
  to: number;
  eased: number;
}) => (now - to * eased) / (1 - eased);

export function createMotion({
  prefersReducedMotion,
}: {
  prefersReducedMotion: () => boolean;
}) {
  const running = new Map<BrowserWindow, Map<Track, NodeJS.Timeout>>();
  const slides = new Map<BrowserWindow, Slide>();

  const forget = ({ win, track }: { win: BrowserWindow; track: Track }) => {
    const tracks = running.get(win);
    const timer = tracks?.get(track);
    if (timer) clearTimeout(timer);
    if (track === "frame") slides.delete(win);
    tracks?.delete(track);
    if (tracks?.size === 0) running.delete(win);
  };

  const tween = ({
    win,
    track,
    durationMs,
    ease,
    draw,
    onDone,
  }: {
    win: BrowserWindow;
    track: Track;
    durationMs: number;
    ease: (progress: number) => number;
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
      draw(ease(progress));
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
      if (prefersReducedMotion()) {
        forget({ win, track: "frame" });
        win.setBounds(to);
        onDone?.();
        return;
      }
      const slide = { from: win.getBounds(), to, eased: 0 };
      tween({
        win,
        track: "frame",
        durationMs: SLIDE_MS,
        ease: easeInOut,
        onDone,
        draw: (eased) => {
          slide.eased = eased;
          win.setBounds(frameOf(slide));
        },
      });
      slides.set(win, slide);
    },

    place({ win, to }: { win: BrowserWindow; to: Rectangle }) {
      if (win.isDestroyed()) return;
      const slide = slides.get(win);
      if (!slide) {
        win.setBounds(to);
        return;
      }
      if (sameFrame({ a: slide.to, b: to })) return;
      const now = { ...win.getBounds(), width: to.width, height: to.height };
      win.setBounds(now);
      const { eased } = slide;
      slide.from = {
        ...now,
        x: startReaching({ now: now.x, to: to.x, eased }),
        y: startReaching({ now: now.y, to: to.y, eased }),
      };
      slide.to = to;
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
        ease: easeOut,
        onDone,
        draw: (eased) =>
          win.setOpacity(eased === 1 ? to : between({ from, to, eased })),
      });
    },

    headingTo: ({ win }: { win: BrowserWindow }): Rectangle | null =>
      slides.get(win)?.to ?? null,
  };
}

export type Motion = ReturnType<typeof createMotion>;
