export const TRANSPARENCY = { min: 0, max: 100, step: 5, default: 55 } as const;

export function transparencyOf(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value))
    return TRANSPARENCY.default;
  const stepped = Math.round(value / TRANSPARENCY.step) * TRANSPARENCY.step;
  return Math.min(TRANSPARENCY.max, Math.max(TRANSPARENCY.min, stepped));
}
