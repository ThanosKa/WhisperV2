import { PCM_FORMAT, SAMPLES_PER_CHUNK } from "@/shared/pcm-format";
import { createEchoCanceller } from "./echo-cancellation";

const samplesIn = (ms: number) => (PCM_FORMAT.sampleRate * ms) / 1000;

const REFERENCE_LEAD = samplesIn(40);
const LATE_LIMIT = samplesIn(100);
const MAX_WAIT = samplesIn(300);
const RING_SIZE = samplesIn(2000);

export type MicEchoCanceller = {
  addSystemAudio(samples: Float32Array): void;
  addMic(samples: Float32Array): Float32Array[];
  readonly hasSystemAudio: boolean;
};

export function createMicEchoCanceller(): MicEchoCanceller {
  const canceller = createEchoCanceller();
  const ring = new Float32Array(RING_SIZE);
  const pending: number[] = [];
  let micReceived = 0;
  let written: number | null = null;

  const slot = (position: number) =>
    ((position % RING_SIZE) + RING_SIZE) % RING_SIZE;

  const isLive = (end: number | null): end is number =>
    end !== null && micReceived - end <= MAX_WAIT;

  function place(samples: Float32Array): void {
    const freshStart = micReceived - samples.length;
    let start = written ?? freshStart;
    const lateness = freshStart - start;
    if (written === null || lateness < 0 || lateness > LATE_LIMIT) {
      start = freshStart;
      if (written !== null)
        for (let at = written; at < Math.min(start, written + RING_SIZE); at++)
          ring[slot(at)] = 0;
    }
    for (let index = 0; index < samples.length; index++)
      ring[slot(start + index)] = samples[index] ?? 0;
    written = start + samples.length;
  }

  function referenceFor(start: number): Float32Array {
    const reference = new Float32Array(SAMPLES_PER_CHUNK);
    if (written === null) return reference;
    for (let index = 0; index < SAMPLES_PER_CHUNK; index++) {
      const at = start + REFERENCE_LEAD + index;
      if (at < written && at >= written - RING_SIZE)
        reference[index] = ring[slot(at)] ?? 0;
    }
    return reference;
  }

  function referenceReady(start: number): boolean {
    const end = written;
    if (!isLive(end)) return true;
    const needed = start + SAMPLES_PER_CHUNK + REFERENCE_LEAD;
    return end >= needed || micReceived - needed >= MAX_WAIT;
  }

  return {
    get hasSystemAudio() {
      return isLive(written);
    },

    addSystemAudio(samples) {
      place(samples);
    },

    addMic(samples) {
      pending.push(...samples);
      micReceived += samples.length;
      const ready: Float32Array[] = [];
      while (pending.length >= SAMPLES_PER_CHUNK) {
        const start = micReceived - pending.length;
        if (!referenceReady(start)) break;
        const mic = new Float32Array(pending.splice(0, SAMPLES_PER_CHUNK));
        ready.push(
          written === null
            ? mic
            : canceller.cancel({ mic, reference: referenceFor(start) }),
        );
      }
      return ready;
    },
  };
}
