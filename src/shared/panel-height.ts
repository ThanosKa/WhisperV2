export const PANEL_HEIGHT = {
  ask: { min: 50, max: 650 },
  listen: { min: 250, max: 500 },
} as const;

export type Panel = keyof typeof PANEL_HEIGHT;
