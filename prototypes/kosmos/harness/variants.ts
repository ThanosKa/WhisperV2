// The five directions, in picker order. Each one is a Kosmos preset plus a decision the preset
// cannot make for an overlay: the mode, and how much of today's glass survives (glass.css).
export type Variant = {
  name: string;
  preset: "warm" | "soft" | "console" | "night" | "iris";
  mode: "light" | "dark";
  glass: string;
};

export const variants: Variant[] = [
  { name: "Warm", preset: "warm", mode: "light", glass: "none: solid cream paper" },
  { name: "Soft", preset: "soft", mode: "light", glass: "high: white frost, 70% + blur 28px" },
  { name: "Console", preset: "console", mode: "dark", glass: "none: opaque near-black" },
  { name: "Night", preset: "night", mode: "dark", glass: "low: 93% + blur 10px, rim light" },
  { name: "Iris", preset: "iris", mode: "dark", glass: "medium: 80% + blur 20px" },
];
