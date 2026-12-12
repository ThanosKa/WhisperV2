// How see-through the desktop glass is: the share of the window's dark background mixed into
// the glass, 0 (clear, blurred glass) to 100 (solid). Today's look is 55. Blur and the 1px
// edge stay at every value. glass.css reads it as --glass-opacity; every overlay window in the
// scene and every glass sample in the catalog follows it live. Kept in localStorage so the
// scene and the catalog share it.
import { useSyncExternalStore } from "react";

export const glassOpacity = { min: 0, max: 100, step: 5, today: 55 } as const;

const key = "whisper-proto-glass-opacity";
const listeners = new Set<() => void>();

function read() {
  const stored = Number(localStorage.getItem(key));
  return localStorage.getItem(key) !== null && stored >= 0 && stored <= 100 ? stored : glassOpacity.today;
}

let current = read();
apply(current);

function apply(value: number) {
  document.documentElement.style.setProperty("--glass-opacity", `${value}%`);
}

export function setGlassOpacity(value: number) {
  current = value;
  localStorage.setItem(key, String(value));
  apply(value);
  listeners.forEach((listener) => listener());
}

export function useGlassOpacity() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
