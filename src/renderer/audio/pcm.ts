// Conversions between the Web Audio API's float samples (-1..1) and the 16-bit PCM that goes to main
// as base64. Each runs on every 100 ms chunk, so the per-sample function takes its value directly.

/** A float sample as a 16-bit sample, clipped to -1..1 (the typed array it is stored in truncates it). */
export function int16Sample(float: number): number {
    const s = Math.max(-1, Math.min(1, float));
    return s < 0 ? s * 0x8000 : s * 0x7fff;
}

export function float32ToInt16(samples: ArrayLike<number>): Int16Array {
    return Int16Array.from(samples, int16Sample);
}

export function int16ToFloat32(samples: Int16Array): Float32Array {
    return Float32Array.from(samples, sample => sample / 32768);
}

export function arrayBufferToBase64(buffer: ArrayBufferLike): string {
    let binary = '';
    for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
    return btoa(binary);
}

/** Main's base64 16-bit PCM (system audio) as float samples. */
export function base64ToFloat32(base64: string): Float32Array {
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    return int16ToFloat32(new Int16Array(bytes.buffer));
}
