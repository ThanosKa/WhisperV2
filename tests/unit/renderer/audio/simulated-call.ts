const RATE = 16_000;
export const CHUNK = 1600;
export const BLOCK = 160;
const SECONDS = 12;
const MACBOOK_ECHO_DELAY_MS = 80;

const QUANTUM = 128;

export const random = (seed: number) => () => {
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

function roomResponse(echoDelayMs: number): Float32Array {
  const next = random(3);
  const delay = (echoDelayMs * RATE) / 1000;
  const taps = new Float32Array(delay + 1040);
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

export type SimulatedCall = {
  far: Float32Array;
  near: Float32Array;
  mic: Float32Array;
};

export function simulatedCall({
  nearFrom = 6.5,
  nearTo = 12,
  echoDelayMs = MACBOOK_ECHO_DELAY_MS,
}: {
  nearFrom?: number;
  nearTo?: number;
  echoDelayMs?: number;
} = {}): SimulatedCall {
  const far = voice({ pitch: 120, seed: 1, from: 0, to: 10 });
  const near = voice({ pitch: 210, seed: 2, from: nearFrom, to: nearTo });
  const noise = random(4);
  const echo = convolve(far, roomResponse(echoDelayMs));
  const mic = echo.map(
    (sample, index) => sample + near[index]! + 0.001 * (noise() * 2 - 1),
  );
  return { far, near, mic };
}

export function simulatedHeadphonesCall({
  nearFrom,
}: {
  nearFrom: number;
}): SimulatedCall {
  const far = voice({ pitch: 120, seed: 1, from: 0, to: 10 });
  const near = voice({ pitch: 210, seed: 2, from: nearFrom, to: 12 });
  const noise = random(4);
  const mic = near.map((sample) => sample + 0.001 * (noise() * 2 - 1));
  return { far, near, mic };
}

export const span = (signal: Float32Array, from: number, to: number) =>
  signal.subarray(Math.round(from * RATE), Math.round(to * RATE));

export const energy = (signal: Float32Array) =>
  signal.reduce((sum, sample) => sum + sample * sample, 0);

export const decibels = (ratio: number) => 10 * Math.log10(ratio);

export const echoRemoved = ({
  mic,
  output,
  from,
  to,
}: {
  mic: Float32Array;
  output: Float32Array;
  from: number;
  to: number;
}) => decibels(energy(span(mic, from, to)) / energy(span(output, from, to)));

export function bestCorrelation(output: Float32Array, reference: Float32Array) {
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

export type Arrival = {
  at: number;
  stream: "mic" | "system";
  samples: Float32Array;
};

export function arrivals({
  call,
  systemLatency,
}: {
  call: SimulatedCall;
  systemLatency: (chunk: number) => number;
}): Arrival[] {
  const mic: Arrival[] = [];
  for (let start = 0; start < call.mic.length; start += QUANTUM) {
    mic.push({
      at: start + QUANTUM,
      stream: "mic",
      samples: call.mic.subarray(start, start + QUANTUM),
    });
  }
  const system: Arrival[] = [];
  let previous = 0;
  for (let chunk = 0; (chunk + 1) * CHUNK <= call.far.length; chunk++) {
    const at = Math.max(previous, (chunk + 1) * CHUNK + systemLatency(chunk));
    previous = at;
    system.push({
      at,
      stream: "system",
      samples: call.far.subarray(chunk * CHUNK, (chunk + 1) * CHUNK),
    });
  }
  return [...system, ...mic].sort((a, b) => a.at - b.at);
}
