export const WINDOW_NAMES = [
  "header",
  "listen",
  "ask",
  "settings",
  "plan",
  "screenshot",
  "recoveryToast",
] as const;
export type WindowName = (typeof WINDOW_NAMES)[number];
export type FeatureWindowName = Exclude<WindowName, "header">;
export const FEATURE_WINDOW_NAMES = WINDOW_NAMES.filter(
  (name): name is FeatureWindowName => name !== "header",
);

export const isWindowName = (name: string): name is WindowName =>
  WINDOW_NAMES.some((known) => known === name);
