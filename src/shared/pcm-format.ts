export const PCM_FORMAT = {
  sampleRate: 16_000,
  channels: 1,
  encoding: "pcm_s16le",
  chunkMs: 100,
} as const;

export const SAMPLES_PER_CHUNK =
  (PCM_FORMAT.sampleRate * PCM_FORMAT.chunkMs) / 1000;
