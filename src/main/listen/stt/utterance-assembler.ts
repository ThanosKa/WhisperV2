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
  | { kind: "flush" }
  | { kind: "forgetSplits" };

export type FinalCause = "split" | "endpoint" | "silence" | "flush";

export type UtteranceOutput =
  | { kind: "partial"; text: string }
  | { kind: "final"; text: string; shown: boolean; cause: FinalCause };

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
  if (!maxChars) return { committed: 0, segments: [] };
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
  return { committed: done, segments };
}

const unsaid = (utterance: Utterance): string =>
  utterance.buffer.slice(utterance.committed).trim();

function flushed({
  utterance,
  shown,
  cause,
  silenceTimer,
}: {
  utterance: Utterance;
  shown: boolean;
  cause: FinalCause;
  silenceTimer: SilenceTimer;
}): UtteranceStep {
  const text = unsaid(utterance);
  if (!text) return { utterance, outputs: [], silenceTimer };
  return {
    utterance: emptyUtterance,
    outputs: [{ kind: "final", text, shown, cause }],
    silenceTimer,
  };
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
      const rest = input.text.slice(committed);
      const outputs: UtteranceOutput[] = segments.map((text) => ({
        kind: "final",
        text,
        shown: true,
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
      return flushed({
        utterance,
        shown: false,
        cause: "silence",
        silenceTimer: "keep",
      });
    case "endpoint":
      if (!utterance.pending) {
        return { utterance, outputs: [], silenceTimer: "keep" };
      }
      return flushed({
        utterance,
        shown: true,
        cause: "endpoint",
        silenceTimer: "stop",
      });
    case "flush": {
      const step = flushed({
        utterance,
        shown: true,
        cause: "flush",
        silenceTimer: "stop",
      });
      return { ...step, utterance: emptyUtterance };
    }
    case "forgetSplits":
      return {
        utterance: { ...utterance, committed: 0 },
        outputs: [],
        silenceTimer: "keep",
      };
  }
}
