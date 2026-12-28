export type Utterance = {
  buffer: string;
  committed: number;
  pending: boolean;
};

export const emptyUtterance: Utterance = {
  buffer: "",
  committed: 0,
  pending: false,
};

export type UtteranceInput =
  | { kind: "text"; text: string }
  | { kind: "endpoint" }
  | { kind: "silence" }
  | { kind: "flush" };

export type FinalCause = "split" | "endpoint" | "silence" | "flush";

export type UtteranceOutput =
  | { kind: "partial"; text: string }
  | { kind: "final"; text: string; cause: FinalCause };

export type SilenceTimer = "restart" | "stop" | "keep";

export type UtteranceStep = {
  utterance: Utterance;
  outputs: UtteranceOutput[];
  silenceTimer: SilenceTimer;
};

const SPLIT_MARKERS = ["\n", ". ", "? ", "! ", "; ", ": ", ", ", " "];
const IGNORED_TEXT = new Set(["", "<noise>", "<end>"]);

function splitIndex({
  text,
  from,
  maxChars,
}: {
  text: string;
  from: number;
  maxChars: number;
}): number {
  const hardLimit = Math.min(text.length, from + maxChars);
  if (hardLimit <= from) return from;
  const window = text.slice(from, hardLimit);
  const minOffset = Math.floor(maxChars * 0.3);
  for (const marker of SPLIT_MARKERS) {
    const at = window.lastIndexOf(marker);
    if (at !== -1 && at >= minOffset) return from + at + marker.length;
  }
  return hardLimit;
}

function splitLong({
  text,
  committed,
  maxChars,
}: {
  text: string;
  committed: number;
  maxChars: number;
}): { committed: number; segments: string[] } {
  if (!maxChars) return { committed, segments: [] };
  const segments: string[] = [];
  let done = Math.max(0, Math.min(committed, text.length));
  while (text.length - done > maxChars) {
    const at = splitIndex({ text, from: done, maxChars });
    if (at <= done) {
      done = Math.min(text.length, done + maxChars);
      continue;
    }
    const segment = text.slice(done, at).trim();
    done = at;
    if (segment) segments.push(segment);
  }
  return { committed: Math.max(done, committed), segments };
}

const unsaid = (utterance: Utterance): string =>
  utterance.buffer.slice(utterance.committed).trim();

function finalOf({
  utterance,
  cause,
}: {
  utterance: Utterance;
  cause: FinalCause;
}): UtteranceOutput[] {
  const text = unsaid(utterance);
  return text ? [{ kind: "final", text, cause }] : [];
}

export function assembleUtterance({
  utterance,
  input,
  maxChars,
}: {
  utterance: Utterance;
  input: UtteranceInput;
  maxChars: number;
}): UtteranceStep {
  switch (input.kind) {
    case "text": {
      if (IGNORED_TEXT.has(input.text.trim())) {
        return { utterance, outputs: [], silenceTimer: "keep" };
      }
      const { committed, segments } = splitLong({
        text: input.text,
        committed: utterance.committed,
        maxChars,
      });
      const rest = input.text.slice(committed).trimStart();
      const outputs: UtteranceOutput[] = segments.map((text) => ({
        kind: "final",
        text,
        cause: "split",
      }));
      if (rest) outputs.push({ kind: "partial", text: rest });
      return {
        utterance: { buffer: input.text, committed, pending: true },
        outputs,
        silenceTimer: "restart",
      };
    }
    case "silence":
      return {
        utterance: { ...utterance, committed: utterance.buffer.length },
        outputs: finalOf({ utterance, cause: "silence" }),
        silenceTimer: "keep",
      };
    case "endpoint":
      if (!utterance.pending) {
        return { utterance, outputs: [], silenceTimer: "keep" };
      }
      return {
        utterance: emptyUtterance,
        outputs: finalOf({ utterance, cause: "endpoint" }),
        silenceTimer: "stop",
      };
    case "flush":
      return {
        utterance: emptyUtterance,
        outputs: finalOf({ utterance, cause: "flush" }),
        silenceTimer: "stop",
      };
  }
}
