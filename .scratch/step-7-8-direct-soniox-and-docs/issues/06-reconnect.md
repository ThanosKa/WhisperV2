# 06: Desktop: Listen reconnects after a drop

**What to build:** After a short network drop the desktop reconnects to the same Soniox stream and resends the audio Soniox missed; if the window passes it takes a new lease. Follows [the spec](../spec.md), "Reconnect".

**Blocked by:** 05

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). The spec fixes every rule; the work is careful bookkeeping on top of ticket 05.

- [ ] The desktop keeps the audio sent since Soniox's last acknowledged request
- [ ] On a drop it reconnects to `reconnect_url` with the same key and resends from `last_request + 1`, retrying about every 5 s inside the 20 s window
- [ ] If the window passes, it takes a new lease and starts new streams; with no network it shows today's disconnected state
- [ ] Pings every 5 s
- [ ] Fast checks only, in WhisperV2: `pnpm lint`, `pnpm format`, `pnpm typecheck` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
