/** How the STT service paces leases and Soniox streams. Production uses `productionSttTiming`; tests pass short values. */
export type SttTiming = {
  nextLeaseBeforeEndMs: number;
  openBeforeSwitchMs: number;
  switchWindowMs: number;
  hardSwitchBeforeEndMs: number;
  pingIntervalMs: number;
  reconnectRetryMs: number;
  reconnectWindowMs: number;
  handshakeTimeoutMs: number;
  finishTimeoutMs: number;
};

/** The direct-to-Soniox design's values. */
export const productionSttTiming = {
  nextLeaseBeforeEndMs: 30_000,
  openBeforeSwitchMs: 1_000,
  switchWindowMs: 10_000,
  hardSwitchBeforeEndMs: 2_000,
  pingIntervalMs: 5_000,
  reconnectRetryMs: 5_000,
  reconnectWindowMs: 20_000,
  handshakeTimeoutMs: 10_000,
  finishTimeoutMs: 5_000,
} satisfies SttTiming;
