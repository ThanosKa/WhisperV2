type StatDelta = {
  direction: "up" | "down" | "flat";
  tone: "good" | "bad" | "neutral";
  text: string;
};

type StatDeltaOptions = {
  /** Whether a rise is good news (users), bad news (`down`: errors, latency) or neither. Defaults to `up`. */
  goodWhen?: "up" | "down" | "neither" | undefined;
  /** `percent` writes "+12.4%"; `points` writes "+0.3 pts", for a change in a rate. Defaults to `percent`. */
  unit?: "percent" | "points" | undefined;
  /** The most decimals the change shows. Defaults to 1. */
  fractionDigits?: number | undefined;
  /** Writes the text from the rounded change, for another locale. Keep the sign: screen readers hear the text, not the arrow. */
  format?: ((value: number) => string) | undefined;
};

const suffix = { percent: "%", points: " pts" };

const round = ({ value, digits }: { value: number; digits: number }) =>
  (Math.sign(value) * Math.round(Math.abs(value) * 10 ** digits)) /
  10 ** digits;

function statDelta({
  value,
  goodWhen = "up",
  unit = "percent",
  fractionDigits = 1,
  format,
}: StatDeltaOptions & { value: number }): StatDelta | null {
  if (!Number.isFinite(value)) return null;
  const shown = round({ value, digits: fractionDigits });
  const signed = new Intl.NumberFormat("en-US", {
    signDisplay: "exceptZero",
    maximumFractionDigits: fractionDigits,
  });
  const text = format
    ? format(shown)
    : `${signed.format(shown).replace("-", "−")}${suffix[unit]}`;
  if (shown === 0) return { direction: "flat", tone: "neutral", text };
  const direction = shown > 0 ? "up" : "down";
  if (goodWhen === "neither") return { direction, tone: "neutral", text };
  return { direction, tone: direction === goodWhen ? "good" : "bad", text };
}

export { statDelta, type StatDelta, type StatDeltaOptions };
