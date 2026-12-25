export type Complex = { re: Float64Array; im: Float64Array };

export type Fft = {
  size: number;
  forward(signal: Complex): void;
  inverse(spectrum: Complex): void;
};

export const complexOfSize = (size: number): Complex => ({
  re: new Float64Array(size),
  im: new Float64Array(size),
});

function bitReversal(size: number): Uint32Array {
  const bits = Math.log2(size);
  return Uint32Array.from({ length: size }, (_, index) => {
    let reversed = 0;
    for (let bit = 0; bit < bits; bit++) {
      reversed = (reversed << 1) | ((index >> bit) & 1);
    }
    return reversed;
  });
}

export function createFft(size: number): Fft {
  if (!Number.isInteger(Math.log2(size)) || size < 2) {
    throw new Error(`FFT size must be a power of two, got ${size}`);
  }
  const reversal = bitReversal(size);
  const cos = Float64Array.from({ length: size / 2 }, (_, k) =>
    Math.cos((2 * Math.PI * k) / size),
  );
  const sin = Float64Array.from({ length: size / 2 }, (_, k) =>
    Math.sin((2 * Math.PI * k) / size),
  );

  const transform = ({
    signal: { re, im },
    direction,
  }: {
    signal: Complex;
    direction: -1 | 1;
  }): void => {
    for (let index = 0; index < size; index++) {
      const target = reversal[index] ?? index;
      if (target <= index) continue;
      const r = re[index] ?? 0;
      const i = im[index] ?? 0;
      re[index] = re[target] ?? 0;
      im[index] = im[target] ?? 0;
      re[target] = r;
      im[target] = i;
    }
    for (let half = 1; half < size; half *= 2) {
      const stride = size / (half * 2);
      for (let start = 0; start < size; start += half * 2) {
        for (let k = 0; k < half; k++) {
          const wr = cos[k * stride] ?? 0;
          const wi = direction * (sin[k * stride] ?? 0);
          const a = start + k;
          const b = a + half;
          const br = re[b] ?? 0;
          const bi = im[b] ?? 0;
          const tr = wr * br - wi * bi;
          const ti = wr * bi + wi * br;
          const ar = re[a] ?? 0;
          const ai = im[a] ?? 0;
          re[b] = ar - tr;
          im[b] = ai - ti;
          re[a] = ar + tr;
          im[a] = ai + ti;
        }
      }
    }
  };

  return {
    size,
    forward(signal) {
      transform({ signal, direction: -1 });
    },
    inverse(spectrum) {
      transform({ signal: spectrum, direction: 1 });
      for (let index = 0; index < size; index++) {
        spectrum.re[index] = (spectrum.re[index] ?? 0) / size;
        spectrum.im[index] = (spectrum.im[index] ?? 0) / size;
      }
    },
  };
}
