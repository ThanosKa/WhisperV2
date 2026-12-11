"use client";

import * as React from "react";
import "./picker.css";

/** The prototype picker from PICKER.md, as React: same markup, classes and key contract. */
export function Picker({
  names,
  current,
  onChange,
  onExtraKey,
}: {
  names: readonly string[];
  current: number;
  onChange: (index: number) => void;
  /** Keys the harness adds beyond the picker's own (here: D for light/dark). */
  onExtraKey?: (key: string) => boolean;
}) {
  const navRef = React.useRef<HTMLElement>(null);
  const highlightRef = React.useRef<HTMLSpanElement>(null);
  const itemRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const moveHighlight = React.useCallback(() => {
    const el = itemRefs.current[current];
    const highlight = highlightRef.current;
    if (!el || !highlight) return;
    highlight.style.width = `${el.offsetWidth}px`;
    highlight.style.transform = `translateX(${el.offsetLeft}px)`;
  }, [current]);

  React.useLayoutEffect(moveHighlight, [moveHighlight]);

  React.useEffect(() => {
    window.addEventListener("resize", moveHighlight);
    return () => window.removeEventListener("resize", moveHighlight);
  }, [moveHighlight]);

  React.useEffect(() => {
    // Enable the slide only after first paint, so load doesn't animate.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() =>
        navRef.current?.setAttribute("data-ready", ""),
      );
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
        target.isContentEditable
      )
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const num = Number.parseInt(e.key, 10);
      if (num >= 1 && num <= names.length) onChange(num - 1);
      else if (e.key === "ArrowRight") onChange((current + 1) % names.length);
      else if (e.key === "ArrowLeft")
        onChange((current - 1 + names.length) % names.length);
      else onExtraKey?.(e.key);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [current, names.length, onChange, onExtraKey]);

  return (
    <nav ref={navRef} className="proto-picker" aria-label="Prototype variants">
      <span
        ref={highlightRef}
        className="proto-picker-highlight"
        aria-hidden="true"
      />
      {names.map((name, i) => (
        <button
          key={name}
          type="button"
          ref={(el) => {
            itemRefs.current[i] = el;
          }}
          className="proto-picker-item"
          data-active={i === current ? "" : undefined}
          aria-current={i === current ? "true" : undefined}
          onClick={() => onChange(i)}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}
