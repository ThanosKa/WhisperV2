// One overlay window: a positioned box at its real Electron size. Its surface (how much glass,
// which edge, which radius) is the variant's decision and lives in glass.css, keyed on
// data-slot="overlay-window" and data-window.
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@proto/lib/cn";

export function OverlayWindow({
  name,
  style,
  className,
  children,
  onMouseEnter,
  onMouseLeave,
}: {
  name: "header" | "listen" | "ask" | "settings";
  style: CSSProperties;
  className?: string;
  children: ReactNode;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}) {
  return (
    <section
      data-slot="overlay-window"
      data-window={name}
      aria-label={`${name} window`}
      style={style}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cn("absolute overflow-hidden text-body text-foreground", className)}
    >
      {children}
    </section>
  );
}

// Three bars that move while Whisper hears audio; still under reduced motion.
export function SoundBars({ live }: { live: boolean }) {
  return (
    <span aria-hidden data-live={live || undefined} className="proto-bars inline-flex h-3 items-end gap-[2px]">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}
