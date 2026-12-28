import { describe, expect, test } from "vitest";
import { wholeHeight } from "@/renderer/shared/window-fit-state";

const box = ({ shown, content }: { shown: number; content: number }) => ({
  clientHeight: shown,
  scrollHeight: content,
});

describe("the height a window asks for", () => {
  test("is its own height when it shows everything", () => {
    expect(
      wholeHeight({
        frame: { offsetHeight: 306 },
        shrinking: [box({ shown: 304, content: 304 })],
      }),
    ).toBe(306);
  });

  test("adds what a scroll area hides, so a window that was cut short asks for its full height again", () => {
    expect(
      wholeHeight({
        frame: { offsetHeight: 300 },
        shrinking: [
          box({ shown: 288, content: 288 }),
          box({ shown: 129, content: 272 }),
        ],
      }),
    ).toBe(443);
  });

  test("adds what does not fit in the panel itself, so a new Ask window grows to its input", () => {
    expect(
      wholeHeight({
        frame: { offsetHeight: 50 },
        shrinking: [
          box({ shown: 38, content: 110 }),
          box({ shown: 0, content: 0 }),
        ],
      }),
    ).toBe(122);
  });
});
