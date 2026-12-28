export function int16Sample(float: number): number {
  const s = Math.max(-1, Math.min(1, float));
  return s < 0 ? s * 0x8000 : s * 0x7fff;
}

export function float32ToInt16(samples: ArrayLike<number>): Int16Array {
  return Int16Array.from(samples, int16Sample);
}

export function int16ToFloat32(samples: Int16Array): Float32Array {
  return Float32Array.from(samples, (sample) => sample / 32768);
}

export function arrayBufferToBase64(buffer: ArrayBufferLike): string {
  let binary = "";
  for (const byte of new Uint8Array(buffer))
    binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function base64ToFloat32(base64: string): Float32Array {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return int16ToFloat32(new Int16Array(bytes.buffer));
}
