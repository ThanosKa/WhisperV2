// The five directions, in picker order. Each one is a Kosmos preset plus a decision the preset
// cannot make for an overlay. Owner's call (2026-12-12): the desktop is dark only and keeps
// today's see-through glass in every preset (glass.css, last block).
export type Variant = {
  name: string;
  preset: "warm" | "soft" | "console" | "night" | "iris";
  mode: "dark";
  glass: string;
};

export const variants: Variant[] = [
  { name: "Warm", preset: "warm", mode: "dark", glass: "today's: 55% tinted + blur 20px, 1px white edge" },
  { name: "Soft", preset: "soft", mode: "dark", glass: "today's: 55% tinted + blur 20px, 1px white edge" },
  { name: "Console", preset: "console", mode: "dark", glass: "today's: 55% tinted + blur 20px, 1px white edge" },
  { name: "Night", preset: "night", mode: "dark", glass: "today's: 55% tinted + blur 20px, 1px white edge" },
  { name: "Iris", preset: "iris", mode: "dark", glass: "today's: 55% tinted + blur 20px, 1px white edge" },
];
