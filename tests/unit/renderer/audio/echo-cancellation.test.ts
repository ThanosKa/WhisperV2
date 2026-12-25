import { beforeAll, describe, expect, test } from "vitest";
import { createEchoCanceller } from "@/renderer/audio/echo-cancellation";
import {
  BLOCK,
  bestCorrelation,
  CHUNK,
  decibels,
  energy,
  simulatedCall,
  span,
} from "./simulated-call";

const { far, near, mic } = simulatedCall({ echoDelayMs: 10 });

describe("the echo canceller on a simulated call", () => {
  const output = new Float32Array(mic.length);
  let msPerBlock = 0;

  beforeAll(() => {
    const canceller = createEchoCanceller();
    const started = performance.now();
    for (let offset = 0; offset < mic.length; offset += CHUNK) {
      output.set(
        canceller.cancel({
          mic: mic.subarray(offset, offset + CHUNK),
          reference: far.subarray(offset, offset + CHUNK),
        }),
        offset,
      );
    }
    msPerBlock = (performance.now() - started) / (mic.length / BLOCK);
  });

  test.each([
    { from: 1, to: 2, atLeast: 24 },
    { from: 2, to: 4, atLeast: 35 },
    { from: 4, to: 6, atLeast: 25 },
  ])(
    "removes at least $atLeast dB of echo from $from s to $to s, while only the far end talks",
    ({ from, to, atLeast }) => {
      const removed = decibels(
        energy(span(mic, from, to)) / energy(span(output, from, to)),
      );
      expect(removed).toBeGreaterThan(atLeast);
    },
  );

  test("keeps the near-end voice once the far end is quiet", () => {
    const kept = span(output, 10.5, 12);
    const spoken = span(near, 10.5, 12);
    expect(bestCorrelation(kept, spoken)).toBeGreaterThan(0.5);
    expect(decibels(energy(kept) / energy(spoken))).toBeGreaterThan(-10);
  });

  test("keeps the near-end voice while both ends talk", () => {
    expect(
      bestCorrelation(span(output, 7, 10), span(near, 7, 10)),
    ).toBeGreaterThan(0.5);
  });

  test("returns one sample per microphone sample", () => {
    expect(output).toHaveLength(mic.length);
  });

  test("cancels a 10 ms block in well under 10 ms", () => {
    expect(msPerBlock).toBeLessThan(2);
  });
});
