// The picker harness from ~/.claude/skills/prototype/PICKER.md, in React: same markup, class
// names and behavior contract; state instead of innerHTML, a keyed re-mount, a layout effect
// for the highlight. The preset lives on <html> so portalled popups (Select) get it too.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Scene } from "@proto/scene";
import { variants } from "@proto/harness/variants";

function initialIndex() {
  const requested = Number.parseInt(
    new URLSearchParams(location.search).get("v") ?? "",
    10,
  );
  return requested >= 1 && requested <= variants.length ? requested - 1 : 0;
}

export function Harness() {
  const [current, setCurrent] = useState(initialIndex);
  const [mountKey, setMountKey] = useState(0);
  const pickerRef = useRef<HTMLElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const variant = variants[current];

  // Instant swap: the preset and mode change on <html> before paint, with no transition.
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.dataset.preset = variant.preset;
    html.classList.toggle("dark", variant.mode === "dark");
    const url = new URL(location.href);
    url.searchParams.set("v", String(current + 1));
    history.replaceState(null, "", url);
  }, [current, variant]);

  const moveHighlight = useCallback(() => {
    const el = itemRefs.current[current];
    const highlight = highlightRef.current;
    if (!el || !highlight) return;
    highlight.style.width = `${el.offsetWidth}px`;
    highlight.style.transform = `translateX(${el.offsetLeft}px)`;
  }, [current]);

  useLayoutEffect(moveHighlight, [moveHighlight]);

  useEffect(() => {
    window.addEventListener("resize", moveHighlight);
    return () => window.removeEventListener("resize", moveHighlight);
  }, [moveHighlight]);

  const setActive = useCallback((i: number) => {
    if (i < 0 || i >= variants.length) return;
    setCurrent(i);
    setMountKey((key) => key + 1);
  }, []);
  const replay = useCallback(() => setMountKey((key) => key + 1), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const num = Number.parseInt(e.key, 10);
      if (num >= 1 && num <= variants.length) setActive(num - 1);
      else if (e.key === "ArrowRight") setActive((current + 1) % variants.length);
      else if (e.key === "ArrowLeft")
        setActive((current - 1 + variants.length) % variants.length);
      else if (e.key === "r" || e.key === "R") replay();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [current, setActive, replay]);

  // Enable the slide only after first paint, so load doesn't animate.
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() =>
        pickerRef.current?.setAttribute("data-ready", ""),
      );
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  return (
    <>
      <Scene key={`${variant.preset}-${mountKey}`} />
      <nav className="proto-picker" aria-label="Prototype variants" ref={pickerRef}>
        <span className="proto-picker-highlight" aria-hidden="true" ref={highlightRef} />
        {variants.map((v, i) => (
          <button
            key={v.name}
            type="button"
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            className="proto-picker-item"
            data-active={i === current ? "" : undefined}
            aria-current={i === current ? "true" : undefined}
            onClick={() => setActive(i)}
          >
            {v.name}
          </button>
        ))}
        <span className="proto-picker-divider" aria-hidden="true" />
        <button
          type="button"
          className="proto-picker-item proto-picker-replay"
          aria-label="Replay animation (R)"
          onClick={replay}
        >
          ↻
        </button>
      </nav>
      <a
        href="/catalog.html"
        className="fixed right-4 bottom-4 z-50 rounded-full bg-black/60 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-md hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Component catalog →
      </a>
    </>
  );
}
