import { describe, expect, test } from "vitest";
import { createEchoCanceller } from "@/renderer/audio/echo-cancellation";
import { createMicEchoCanceller } from "@/renderer/audio/echo-reference";
import {
  arrivals,
  bestCorrelation,
  CHUNK,
  echoRemoved,
  random,
  decibels,
  energy,
  simulatedCall,
  simulatedHeadphonesCall,
  span,
  type Arrival,
} from "./simulated-call";

const call = simulatedCall();
const ms = (value: number) => (value * 16_000) / 1000;

function cancelledByReference(schedule: Arrival[]): Float32Array {
  const canceller = createMicEchoCanceller();
  const output = new Float32Array(call.mic.length);
  let sent = 0;
  for (const { stream, samples } of schedule) {
    if (stream === "system") {
      canceller.addSystemAudio(samples);
      continue;
    }
    for (const chunk of canceller.addMic(samples)) {
      output.set(chunk, sent);
      sent += chunk.length;
    }
  }
  return output;
}

function cancelledByLatestChunk(schedule: Arrival[]): Float32Array {
  const canceller = createEchoCanceller();
  const output = new Float32Array(call.mic.length);
  const pending: number[] = [];
  let latest: Float32Array | null = null;
  let sent = 0;
  for (const { stream, samples } of schedule) {
    if (stream === "system") {
      latest = samples;
      continue;
    }
    pending.push(...samples);
    while (pending.length >= CHUNK) {
      const mic = new Float32Array(pending.splice(0, CHUNK));
      output.set(
        latest === null ? mic : canceller.cancel({ mic, reference: latest }),
        sent,
      );
      sent += CHUNK;
    }
  }
  return output;
}

const jitter = random(7);
const jittered = Array.from({ length: 200 }, () => jitter() * ms(80));

const arrivalsOf = [
  { name: "on time", latency: () => 0, from: 2, atLeast: 25 },
  { name: "a steady 40 ms late", latency: () => ms(40), from: 2, atLeast: 25 },
  {
    name: "0 to 80 ms late, at random",
    latency: (chunk: number) => jittered[chunk] ?? 0,
    from: 2,
    atLeast: 25,
  },
  {
    name: "on time, then 20 ms later from 4 s on",
    latency: (chunk: number) => (chunk < 40 ? 0 : ms(20)),
    from: 4.5,
    atLeast: 25,
  },
];

describe("the microphone echo canceller on a simulated call, with system audio arriving", () => {
  const results = arrivalsOf.map((scenario) => ({
    ...scenario,
    output: cancelledByReference(
      arrivals({ call, systemLatency: scenario.latency }),
    ),
  }));

  test.each(results)(
    "$name: removes at least $atLeast dB of echo while only the far end talks",
    ({ output, from, atLeast }) => {
      expect(
        echoRemoved({ mic: call.mic, output, from, to: 6 }),
      ).toBeGreaterThan(atLeast);
    },
  );

  test.each(results)(
    "$name: keeps the near-end voice while both ends talk",
    ({ output }) => {
      expect(
        bestCorrelation(span(output, 7, 10), span(call.near, 7, 10)),
      ).toBeGreaterThan(0.9);
    },
  );

  test.each(results)(
    "$name: sends every microphone sample, in order",
    ({ output }) => {
      const quiet = span(output, 11, 11.9);
      expect(bestCorrelation(quiet, span(call.near, 11, 11.9))).toBeGreaterThan(
        0.9,
      );
    },
  );

  test.runIf(process.env.ECHO_BENCH)(
    "prints dB of echo removed, latest-chunk pairing against the reference buffer",
    () => {
      const rows = arrivalsOf.map(({ name, latency, from }) => {
        const schedule = arrivals({ call, systemLatency: latency });
        const removed = (output: Float32Array) =>
          echoRemoved({ mic: call.mic, output, from, to: 6 }).toFixed(1);
        return {
          name,
          before: removed(cancelledByLatestChunk(schedule)),
          after: removed(cancelledByReference(schedule)),
        };
      });
      // oxlint-disable-next-line no-console -- the bench prints its table on request
      console.table(rows);
    },
  );
});

describe("the microphone echo canceller on loudspeakers whose echo comes early or late", () => {
  test.each([10, 40, 60, 80, 100, 120])(
    "removes at least 20 dB of an echo %s ms behind the system audio",
    (echoDelayMs) => {
      const loudspeakers = simulatedCall({ echoDelayMs });
      const output = cancelledByReference(
        arrivals({ call: loudspeakers, systemLatency: () => 0 }),
      );

      expect(
        echoRemoved({ mic: loudspeakers.mic, output, from: 2, to: 6 }),
      ).toBeGreaterThan(20);
    },
  );
});

describe("the microphone echo canceller on loudspeakers, after both ends talked at once", () => {
  test.each([
    { nearFrom: 0, nearTo: 5, echoDelayMs: 10, atLeast: 25 },
    { nearFrom: 0.5, nearTo: 4, echoDelayMs: 10, atLeast: 25 },
    { nearFrom: 3, nearTo: 6, echoDelayMs: 10, atLeast: 25 },
    { nearFrom: 0, nearTo: 5, echoDelayMs: 80, atLeast: 20 },
    { nearFrom: 0.5, nearTo: 4, echoDelayMs: 80, atLeast: 20 },
    { nearFrom: 3, nearTo: 6, echoDelayMs: 80, atLeast: 20 },
  ])(
    "still removes at least $atLeast dB of an echo $echoDelayMs ms behind, a second after near-end speech from $nearFrom s to $nearTo s",
    ({ nearFrom, nearTo, echoDelayMs, atLeast }) => {
      const loudspeakers = simulatedCall({
        nearFrom,
        nearTo,
        echoDelayMs,
      });
      const output = cancelledByReference(
        arrivals({ call: loudspeakers, systemLatency: () => 0 }),
      );

      expect(
        echoRemoved({
          mic: loudspeakers.mic,
          output,
          from: nearTo + 1,
          to: 10,
        }),
      ).toBeGreaterThan(atLeast);
    },
  );
});

describe("the microphone echo canceller with headphones, so no echo reaches the microphone", () => {
  test.each([0, 0.3, 1, 2, 4])(
    "keeps the first second of the near-end voice when it starts at %s s, over the far end",
    (nearFrom) => {
      const headphones = simulatedHeadphonesCall({ nearFrom });
      const output = cancelledByReference(
        arrivals({ call: headphones, systemLatency: () => 0 }),
      );

      const kept = span(output, nearFrom, nearFrom + 1);
      const spoken = span(headphones.near, nearFrom, nearFrom + 1);
      expect(decibels(energy(kept) / energy(spoken))).toBeGreaterThan(-1);
      expect(bestCorrelation(kept, spoken)).toBeGreaterThan(0.95);
    },
  );
});

describe("the microphone echo canceller", () => {
  const tone = (length: number) =>
    Float32Array.from({ length }, (_, index) => Math.sin(index / 5) * 0.3);

  test("sends the microphone unchanged, in 100 ms chunks, before any system audio", () => {
    const canceller = createMicEchoCanceller();
    const mic = tone(CHUNK * 2 + 100);

    const sent = canceller.addMic(mic);

    expect(sent).toEqual([mic.slice(0, CHUNK), mic.slice(CHUNK, CHUNK * 2)]);
    expect(canceller.hasSystemAudio).toBe(false);
  });

  test("holds a chunk until the system audio it is cancelled against has arrived", () => {
    const canceller = createMicEchoCanceller();
    canceller.addMic(tone(CHUNK));
    canceller.addSystemAudio(tone(CHUNK));

    expect(canceller.addMic(tone(CHUNK))).toEqual([]);
    canceller.addSystemAudio(tone(CHUNK));
    expect(canceller.addMic(tone(CHUNK))).toEqual([]);
    canceller.addSystemAudio(tone(CHUNK));
    expect(canceller.addMic(tone(128))).toHaveLength(1);
  });

  test("stops waiting 300 ms after system audio stops", () => {
    const canceller = createMicEchoCanceller();
    canceller.addMic(tone(CHUNK));
    canceller.addSystemAudio(tone(CHUNK));
    expect(canceller.hasSystemAudio).toBe(true);

    const sent = canceller.addMic(tone(ms(400)));

    expect(canceller.hasSystemAudio).toBe(false);
    expect(sent.length).toBeGreaterThanOrEqual(4);
  });
});
