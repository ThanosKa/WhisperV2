import { beforeAll, describe, expect, test } from "vitest";
import { loadEchoCanceller } from "@/renderer/audio/echo-cancellation";

const RATE = 16_000;
const CHUNK = 1600;
const BLOCK = 160;
const SECONDS = 12;

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const formants = (frequency: number) =>
  1 +
  2 * Math.exp(-(((frequency - 700) / 300) ** 2)) +
  1.5 * Math.exp(-(((frequency - 1800) / 400) ** 2));

function voice({
  pitch,
  seed,
  from,
  to,
}: {
  pitch: number;
  seed: number;
  from: number;
  to: number;
}): Float32Array {
  const next = random(seed);
  const offset = next() * 6;
  const samples = new Float32Array(SECONDS * RATE);
  let phase = 0;
  for (let index = 0; index < samples.length; index++) {
    const time = index / RATE;
    if (time < from || time >= to) continue;
    const f0 = pitch * (1 + 0.15 * Math.sin(2 * Math.PI * 0.7 * time + offset));
    phase += (2 * Math.PI * f0) / RATE;
    let harmonics = 0;
    for (let h = 1; h * f0 < 3800; h++) {
      harmonics += (Math.sin(h * phase) / h) * formants(h * f0);
    }
    const syllables =
      Math.max(0, Math.sin(2 * Math.PI * 3.7 * time + offset)) ** 2;
    const talking = (time - from) % 1.8 < 1.5 ? 1 : 0;
    samples[index] =
      syllables * talking * (0.12 * harmonics + 0.02 * (next() * 2 - 1));
  }
  return samples;
}

function roomResponse(): Float32Array {
  const next = random(3);
  const delay = BLOCK;
  const taps = new Float32Array(1200);
  for (let n = delay; n < taps.length; n++) {
    taps[n] = (next() * 2 - 1) * Math.exp(-(n - delay) / 240);
  }
  taps[delay] = 1;
  const norm = Math.sqrt(taps.reduce((sum, tap) => sum + tap * tap, 0));
  return taps.map((tap) => (tap / norm) * 0.6);
}

function convolve(signal: Float32Array, taps: Float32Array): Float32Array {
  return signal.map((_, index) => {
    let sum = 0;
    for (let k = 0; k < taps.length && k <= index; k++) {
      sum += taps[k]! * signal[index - k]!;
    }
    return sum;
  });
}

const span = (signal: Float32Array, from: number, to: number) =>
  signal.subarray(Math.round(from * RATE), Math.round(to * RATE));

const energy = (signal: Float32Array) =>
  signal.reduce((sum, sample) => sum + sample * sample, 0);

const decibels = (ratio: number) => 10 * Math.log10(ratio);

function bestCorrelation(output: Float32Array, reference: Float32Array) {
  let best = -1;
  for (let lag = 0; lag <= BLOCK; lag++) {
    let cross = 0;
    let outputEnergy = 0;
    let referenceEnergy = 0;
    for (let index = 0; index + lag < output.length; index++) {
      const a = output[index + lag]!;
      const b = reference[index]!;
      cross += a * b;
      outputEnergy += a * a;
      referenceEnergy += b * b;
    }
    best = Math.max(best, cross / Math.sqrt(outputEnergy * referenceEnergy));
  }
  return best;
}

const far = voice({ pitch: 120, seed: 1, from: 0, to: 10 });
const near = voice({ pitch: 210, seed: 2, from: 6.5, to: 12 });
const noise = random(4);
const echo = convolve(far, roomResponse());
const mic = echo.map(
  (sample, index) => sample + near[index]! + 0.001 * (noise() * 2 - 1),
);

describe("the echo canceller on a simulated call", () => {
  const output = new Float32Array(mic.length);
  let msPerBlock = 0;

  beforeAll(async () => {
    const canceller = await loadEchoCanceller();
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
