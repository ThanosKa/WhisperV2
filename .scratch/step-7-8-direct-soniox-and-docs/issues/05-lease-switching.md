# 05: Desktop: long calls switch leases without a gap

**What to build:** A call longer than one lease keeps transcribing: the next lease is taken before the current one ends and both audio streams move to it at a pause, with no lost or doubled text. Follows [the spec](../spec.md), "Switching".

**Blocked by:** 04

**Status:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Timing-sensitive; a wrong switch splits or doubles sentences.

- [ ] The next lease is asked for 30 s before the end; new sockets open about 1 s before the switch
- [ ] Switch at the first `<end>` in the last 10 s, or hard at 2 s before the end; both streams move together
- [ ] Old sockets get the end frame and are read until `finished`; on a hard switch the old stream's last text is flushed as its own utterance
- [ ] A next lease refused for quota lets the current one run to its end, then shows the quota screen with the real `resetAt`
- [ ] Fast checks only, in WhisperV2: `pnpm lint`, `pnpm format`, `pnpm typecheck` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
