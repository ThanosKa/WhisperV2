import { PCM_FORMAT } from "@/shared/pcm-format";
import { complexOfSize, createFft, type Complex } from "./fft";

const BLOCK = PCM_FORMAT.sampleRate / 100;
const PARTITIONS = 16;
const FFT_SIZE = 512;
const BINS = FFT_SIZE / 2 + 1;
const NEWEST = FFT_SIZE - BLOCK;

const PRE_EMPHASIS = 0.9;
const SILENT_REFERENCE = BLOCK * 1e-7;
const START_BLOCKS = 150;
const START_RATE = 0.5;
const MAX_RATE = 0.1;
const POWER_SMOOTHING = 0.1;
const STEP_FLOOR = 0.1;
const REGULARIZATION = FFT_SIZE * PARTITIONS * 1e-8;
const LEAK_FORGET = 0.05;
const RESIDUAL_FLOOR = 0.3;
const OVER_SUBTRACTION = 4;
const MIN_GAIN = 0.01;
const COMPARISON_SMOOTHING = 0.1;
const KEEP_BELOW = 0.7;
const RESTART_ABOVE = 1.5;
const FORGET_ABOVE = 1.5;

export type EchoCanceller = {
  cancel(args: { mic: Float32Array; reference: Float32Array }): Float32Array;
};

function fillNegativeBins({ re, im }: Complex): void {
  for (let bin = 1; bin < BINS - 1; bin++) {
    re[FFT_SIZE - bin] = re[bin] ?? 0;
    im[FFT_SIZE - bin] = -(im[bin] ?? 0);
  }
}

function powerInto({
  spectrum,
  into,
}: {
  spectrum: Complex;
  into: Float64Array;
}): number {
  let total = 0;
  for (let bin = 0; bin < BINS; bin++) {
    const value = (spectrum.re[bin] ?? 0) ** 2 + (spectrum.im[bin] ?? 0) ** 2;
    into[bin] = value;
    total += value;
  }
  return total;
}

function createLeakEstimate() {
  const errorPower = new Float64Array(BINS);
  const echoPower = new Float64Array(BINS);
  let correlation = 0;
  let variance = 0;
  let leak = 0;
  return {
    get value(): number {
      return leak;
    },
    update({ error, echo }: { error: Complex; echo: Complex }): number {
      const errorTotal = powerInto({ spectrum: error, into: errorPower });
      const echoTotal = powerInto({ spectrum: echo, into: echoPower });
      let cross = 0;
      let spread = 0;
      for (let bin = 0; bin < BINS; bin++) {
        const e = (errorPower[bin] ?? 0) - errorTotal / BINS;
        const y = (echoPower[bin] ?? 0) - echoTotal / BINS;
        cross += e * y;
        spread += y * y;
      }
      const forget =
        LEAK_FORGET * Math.min(1, echoTotal / (errorTotal + 1e-12));
      correlation = (1 - forget) * correlation + forget * cross;
      variance = (1 - forget) * variance + forget * spread;
      leak =
        variance > 0 ? Math.min(1, Math.max(0, correlation / variance)) : 0;
      return Math.min(MAX_RATE, (leak * echoTotal) / (errorTotal + 1e-12));
    },
  };
}

function copyFilter({ from, to }: { from: Complex[]; to: Complex[] }): void {
  from.forEach((partition, age) => {
    to[age]?.re.set(partition.re);
    to[age]?.im.set(partition.im);
  });
}

export function createEchoCanceller(): EchoCanceller {
  const fft = createFft(FFT_SIZE);
  const referenceWindow = new Float64Array(FFT_SIZE);
  const referenceSpectra = Array.from({ length: PARTITIONS }, () =>
    complexOfSize(FFT_SIZE),
  );
  const emptyFilter = (): Complex[] =>
    Array.from({ length: PARTITIONS }, () => complexOfSize(FFT_SIZE));
  const learning = emptyFilter();
  const kept = emptyFilter();
  const referencePower = new Float64Array(BINS);
  const newestPower = new Float64Array(BINS);
  const echo = complexOfSize(FFT_SIZE);
  const keptEcho = complexOfSize(FFT_SIZE);
  const errorSpectrum = complexOfSize(FFT_SIZE);
  const echoSpectrum = complexOfSize(FFT_SIZE);
  const error = new Float64Array(BLOCK);
  const cleaned = new Float64Array(BLOCK);
  const leak = createLeakEstimate();
  let newest = 0;
  let blocks = 0;
  let activeBlocks = 0;
  let silentBlocks = PARTITIONS;
  let gain = 1;
  let keeping = false;
  let micAverage = 0;
  let learningAverage = 0;
  let keptAverage = 0;
  let referenceLast = 0;
  let micLast = 0;
  let outLast = 0;

  const spectrumAt = (age: number): Complex =>
    referenceSpectra[(newest - age + PARTITIONS) % PARTITIONS] ?? echo;

  function addReference(block: Float32Array): number {
    referenceWindow.copyWithin(0, BLOCK);
    let energy = 0;
    for (let index = 0; index < BLOCK; index++) {
      const raw = block[index] ?? 0;
      const sample = raw - PRE_EMPHASIS * referenceLast;
      referenceLast = raw;
      referenceWindow[NEWEST + index] = sample;
      energy += sample * sample;
    }
    newest = (newest + 1) % PARTITIONS;
    const spectrum = spectrumAt(0);
    spectrum.re.set(referenceWindow);
    spectrum.im.fill(0);
    fft.forward(spectrum);
    powerInto({ spectrum, into: newestPower });
    for (let bin = 0; bin < BINS; bin++) {
      referencePower[bin] =
        (1 - POWER_SMOOTHING) * (referencePower[bin] ?? 0) +
        POWER_SMOOTHING *
          (PARTITIONS * (newestPower[bin] ?? 0) + REGULARIZATION);
    }
    return energy;
  }

  function estimateEcho({
    filter,
    into,
  }: {
    filter: Complex[];
    into: Complex;
  }): void {
    into.re.fill(0);
    into.im.fill(0);
    for (let age = 0; age < PARTITIONS; age++) {
      const x = spectrumAt(age);
      const w = filter[age] ?? echo;
      for (let bin = 0; bin < BINS; bin++) {
        const xr = x.re[bin] ?? 0;
        const xi = x.im[bin] ?? 0;
        const wr = w.re[bin] ?? 0;
        const wi = w.im[bin] ?? 0;
        into.re[bin] = (into.re[bin] ?? 0) + xr * wr - xi * wi;
        into.im[bin] = (into.im[bin] ?? 0) + xr * wi + xi * wr;
      }
    }
    fillNegativeBins(into);
    fft.inverse(into);
  }

  function transformBlock({
    samples,
    into,
  }: {
    samples: Float64Array;
    into: Complex;
  }): void {
    into.re.fill(0, 0, NEWEST);
    into.re.set(samples, NEWEST);
    into.im.fill(0);
    fft.forward(into);
  }

  function adapt(): void {
    transformBlock({ samples: error, into: errorSpectrum });
    transformBlock({ samples: echo.re.subarray(NEWEST), into: echoSpectrum });
    const learned = leak.update({ error: errorSpectrum, echo: echoSpectrum });
    const rate = keeping && activeBlocks >= START_BLOCKS ? learned : START_RATE;
    let meanPower = 0;
    for (let bin = 0; bin < BINS; bin++) meanPower += referencePower[bin] ?? 0;
    const floor = (STEP_FLOOR * meanPower) / BINS;
    const scale = (rate * FFT_SIZE) / BLOCK;
    for (let age = 0; age < PARTITIONS; age++) {
      const x = spectrumAt(age);
      const w = learning[age] ?? echo;
      for (let bin = 0; bin < BINS; bin++) {
        const xr = x.re[bin] ?? 0;
        const xi = x.im[bin] ?? 0;
        const er = errorSpectrum.re[bin] ?? 0;
        const ei = errorSpectrum.im[bin] ?? 0;
        const step = scale / ((referencePower[bin] ?? 0) + floor);
        w.re[bin] = (w.re[bin] ?? 0) + step * (xr * er + xi * ei);
        w.im[bin] = (w.im[bin] ?? 0) + step * (xr * ei - xi * er);
      }
    }
    const trimmed = learning[blocks % PARTITIONS];
    if (trimmed === undefined) return;
    fillNegativeBins(trimmed);
    fft.inverse(trimmed);
    trimmed.re.fill(0, BLOCK);
    trimmed.im.fill(0);
    fft.forward(trimmed);
  }

  function compareFilters({
    micEnergy,
    learningEnergy,
    keptEnergy,
  }: {
    micEnergy: number;
    learningEnergy: number;
    keptEnergy: number;
  }): void {
    micAverage += COMPARISON_SMOOTHING * (micEnergy - micAverage);
    learningAverage +=
      COMPARISON_SMOOTHING * (learningEnergy - learningAverage);
    keptAverage += COMPARISON_SMOOTHING * (keptEnergy - keptAverage);
    if (keeping && keptAverage > FORGET_ABOVE * micAverage) {
      copyFilter({ from: emptyFilter(), to: kept });
      keptAverage = micAverage;
      keeping = false;
    }
    if (learningAverage < KEEP_BELOW * keptAverage) {
      copyFilter({ from: learning, to: kept });
      keptAverage = learningAverage;
      keeping = true;
    } else if (learningAverage > RESTART_ABOVE * keptAverage) {
      copyFilter({ from: kept, to: learning });
      learningAverage = keptAverage;
    }
  }

  function cancelBlock({
    mic,
    reference,
    out,
  }: {
    mic: Float32Array;
    reference: Float32Array;
    out: Float32Array;
  }): void {
    const referenceEnergy = addReference(reference);
    estimateEcho({ filter: learning, into: echo });
    estimateEcho({ filter: kept, into: keptEcho });
    let micEnergy = 0;
    let learningEnergy = 0;
    let errorEnergy = 0;
    let echoEnergy = 0;
    for (let index = 0; index < BLOCK; index++) {
      const raw = mic[index] ?? 0;
      const heard = raw - PRE_EMPHASIS * micLast;
      const keptEstimate = keptEcho.re[NEWEST + index] ?? 0;
      const learningError = heard - (echo.re[NEWEST + index] ?? 0);
      const keptError = heard - keptEstimate;
      micLast = raw;
      error[index] = learningError;
      cleaned[index] = keptError;
      micEnergy += heard * heard;
      learningEnergy += learningError * learningError;
      errorEnergy += keptError * keptError;
      echoEnergy += keptEstimate * keptEstimate;
    }
    blocks += 1;
    silentBlocks = referenceEnergy >= SILENT_REFERENCE ? 0 : silentBlocks + 1;
    if (silentBlocks < PARTITIONS) {
      activeBlocks += 1;
      adapt();
      compareFilters({ micEnergy, learningEnergy, keptEnergy: errorEnergy });
    }
    const residualEcho =
      OVER_SUBTRACTION * Math.max(RESIDUAL_FLOOR, leak.value) * echoEnergy;
    const target = Math.max(MIN_GAIN, 1 - residualEcho / (errorEnergy + 1e-10));
    for (let index = 0; index < BLOCK; index++) {
      const ramped = gain + ((target - gain) * (index + 1)) / BLOCK;
      outLast = (cleaned[index] ?? 0) * ramped + PRE_EMPHASIS * outLast;
      out[index] = outLast;
    }
    gain = target;
  }

  return {
    cancel({ mic, reference }) {
      const out = new Float32Array(mic.length);
      const aligned = new Float32Array(mic.length);
      aligned.set(reference.subarray(0, mic.length));
      for (let offset = 0; offset + BLOCK <= mic.length; offset += BLOCK) {
        cancelBlock({
          mic: mic.subarray(offset, offset + BLOCK),
          reference: aligned.subarray(offset, offset + BLOCK),
          out: out.subarray(offset, offset + BLOCK),
        });
      }
      return out;
    },
  };
}
