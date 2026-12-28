import { useSyncExternalStore } from "react";
import { THEME_CHOSEN, THEME_COOKIE, YEAR_IN_SECONDS } from "./theme-script";

export const THEME_CHOICES = ["system", "light", "dark"] as const;

export type ThemeChoice = (typeof THEME_CHOICES)[number];

export function isThemeChoice(value: string): value is ThemeChoice {
  return THEME_CHOICES.some((choice) => choice === value);
}

function readChoice(): ThemeChoice {
  const value = document.cookie
    .split("; ")
    .find((pair) => pair.startsWith(`${THEME_COOKIE}=`))
    ?.slice(THEME_COOKIE.length + 1);
  return value && isThemeChoice(value) ? value : "system";
}

export function chooseTheme(choice: ThemeChoice) {
  const age = choice === "system" ? 0 : YEAR_IN_SECONDS;
  document.cookie = `${THEME_COOKIE}=${choice}; path=/; max-age=${age}; samesite=lax`;
  window.dispatchEvent(new Event(THEME_CHOSEN));
}

function subscribeToChoice(onChange: () => void) {
  window.addEventListener(THEME_CHOSEN, onChange);
  return () => window.removeEventListener(THEME_CHOSEN, onChange);
}

export function useThemeChoice() {
  return useSyncExternalStore(
    subscribeToChoice,
    readChoice,
    (): ThemeChoice => "system",
  );
}

function subscribeToRootClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export function useIsDark() {
  return useSyncExternalStore(
    subscribeToRootClass,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}
