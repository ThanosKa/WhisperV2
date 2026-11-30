# 07: Desktop: the e2e fake server speaks leases and Soniox

**What to build:** The fake server the Electron suite uses serves the lease routes and a fake Soniox WebSocket instead of the relay, so the step-9 run exercises the new path. Follows [the spec](../spec.md), last decision under "the desktop STT".

**Blocked by:** 04

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Fake-server plumbing against a fixed contract.

- [ ] The fake server answers `POST /api/stt/lease` and `/end` per the contract, and serves a Soniox-shaped WebSocket that sends tokens and `<end>`
- [ ] The fake relay is deleted from it
- [ ] The Electron suite is not run (step 9)
- [ ] Fast checks only, in WhisperV2: `pnpm lint`, `pnpm format`, `pnpm typecheck` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
