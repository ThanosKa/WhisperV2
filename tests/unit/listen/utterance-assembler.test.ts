import { describe, expect, test } from "vitest";
import {
  assembleUtterance,
  emptyUtterance,
  type Utterance,
  type UtteranceInput,
  type UtteranceStep,
} from "@/main/listen/stt/utterance-assembler";

const run = ({
  inputs,
  maxChars = 50,
  from = emptyUtterance,
}: {
  inputs: UtteranceInput[];
  maxChars?: number;
  from?: Utterance;
}): UtteranceStep[] =>
  inputs.reduce<UtteranceStep[]>((steps, input) => {
    const utterance = steps.at(-1)?.utterance ?? from;
    return [...steps, assembleUtterance({ utterance, input, maxChars })];
  }, []);

const outputsOf = (steps: UtteranceStep[]) =>
  steps.flatMap((step) => step.outputs);

const text = (value: string): UtteranceInput => ({ kind: "text", text: value });

describe("text", () => {
  test("a short text is a partial and restarts the silence timer", () => {
    const [step] = run({ inputs: [text("Hello there")] });

    expect(step?.outputs).toEqual([{ kind: "partial", text: "Hello there" }]);
    expect(step?.silenceTimer).toBe("restart");
  });

  test.each(["", "   ", "<noise>", " <end> "])(
    "%j is ignored and keeps the silence timer as it is",
    (ignored) => {
      const [step] = run({ inputs: [text(ignored)] });

      expect(step).toEqual({
        utterance: emptyUtterance,
        outputs: [],
        silenceTimer: "keep",
      });
    },
  );

  test("text past the limit is split at the last sentence break into finals", () => {
    const [step] = run({
      inputs: [
        text("We should ship on Friday. Then we rest for a while and plan."),
      ],
      maxChars: 40,
    });

    expect(step?.outputs).toEqual([
      {
        kind: "final",
        text: "We should ship on Friday.",
        cause: "split",
      },
      { kind: "partial", text: "Then we rest for a while and plan." },
    ]);
  });

  test("a growing text is only split past what was already said", () => {
    const steps = run({
      inputs: [text("x".repeat(60)), text("x".repeat(70))],
    });

    expect(outputsOf(steps)).toEqual([
      { kind: "final", text: "x".repeat(50), cause: "split" },
      { kind: "partial", text: "x".repeat(10) },
      { kind: "partial", text: "x".repeat(20) },
    ]);
  });

  test("with no limit (0) a long text stays one partial", () => {
    const [step] = run({ inputs: [text("x".repeat(250))], maxChars: 0 });

    expect(step?.outputs).toEqual([{ kind: "partial", text: "x".repeat(250) }]);
  });
});

describe("endpoint", () => {
  test("after text, the rest is a final and the timer stops", () => {
    const steps = run({
      inputs: [text("Short message"), { kind: "endpoint" }],
    });

    expect(steps[1]).toEqual({
      utterance: emptyUtterance,
      outputs: [
        {
          kind: "final",
          text: "Short message",
          cause: "endpoint",
        },
      ],
      silenceTimer: "stop",
    });
  });

  test("with no text since the last final, it does nothing", () => {
    const [step] = run({ inputs: [{ kind: "endpoint" }] });

    expect(step).toEqual({
      utterance: emptyUtterance,
      outputs: [],
      silenceTimer: "keep",
    });
  });

  test("when every word was already split off, it stops the timer and starts a fresh utterance", () => {
    const steps = run({
      inputs: [text("x".repeat(50) + " "), { kind: "endpoint" }],
      maxChars: 50,
    });

    expect(steps[1]?.outputs).toEqual([]);
    expect(steps[1]?.silenceTimer).toBe("stop");
    expect(steps[1]?.utterance).toEqual(emptyUtterance);
  });
});

describe("silence", () => {
  const paused = "The budget for next year is";
  const whole = `${paused} two million euros.`;
  const finalTexts = (steps: UtteranceStep[]) =>
    outputsOf(steps)
      .filter((output) => output.kind === "final")
      .map((output) => output.text);

  test("the rest is handed on as a final", () => {
    const steps = run({ inputs: [text(paused), { kind: "silence" }] });

    expect(steps[1]?.outputs).toEqual([
      { kind: "final", text: paused, cause: "silence" },
    ]);
  });

  test.each([{ maxChars: 0 }, { maxChars: 300 }])(
    "when the same sentence goes on, only its new words follow, with a limit of $maxChars",
    ({ maxChars }) => {
      const steps = run({
        inputs: [
          text(paused),
          { kind: "silence" },
          text(whole),
          { kind: "endpoint" },
          text("Next sentence."),
          { kind: "endpoint" },
        ],
        maxChars,
      });

      expect(finalTexts(steps)).toEqual([
        paused,
        "two million euros.",
        "Next sentence.",
      ]);
    },
  );

  test("words Soniox takes back and hears again are not handed on twice", () => {
    const steps = run({
      inputs: [
        text(paused),
        { kind: "silence" },
        text("The budget"),
        text(whole),
        { kind: "endpoint" },
      ],
    });

    expect(finalTexts(steps)).toEqual([paused, "two million euros."]);
  });

  test("a turn that ends with nothing more said leaves the next one whole", () => {
    const steps = run({
      inputs: [
        text(paused),
        { kind: "silence" },
        { kind: "endpoint" },
        text(whole),
        { kind: "endpoint" },
      ],
    });

    expect(finalTexts(steps)).toEqual([paused, whole]);
  });
});

describe("flush", () => {
  test("hands on the rest and always starts a fresh utterance", () => {
    const steps = run({ inputs: [text("Last words"), { kind: "flush" }] });

    expect(steps[1]).toEqual({
      utterance: emptyUtterance,
      outputs: [{ kind: "final", text: "Last words", cause: "flush" }],
      silenceTimer: "stop",
    });
  });

  test("with nothing said it is a fresh utterance with no output", () => {
    const [step] = run({
      inputs: [{ kind: "flush" }],
      from: { buffer: "  ", committed: 0, pending: true },
    });

    expect(step).toEqual({
      utterance: emptyUtterance,
      outputs: [],
      silenceTimer: "stop",
    });
  });
});
