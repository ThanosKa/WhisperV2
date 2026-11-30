# 04: Desktop: Listen goes straight to Soniox on one lease

**What to build:** Starting Listen takes a lease from WhisperAPP and opens one WebSocket per audio stream straight to Soniox; the transcript, quota screen, signed-out handling and disconnected state work as today for a call shorter than one lease. Every call to WhisperAPP sends the version headers. The relay path is deleted. Follows [the spec](../spec.md), "WhisperV2: the desktop STT".

**Blocked by:** None (can start immediately; builds against the contract in the spec)

**Status:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). The core of the new audio path; mistakes spoil transcripts quietly.

- [ ] A lease client parses every answer with zod into a union: lease, quota exceeded (with `resetAt`), lease limit, signed out, failed
- [ ] A Soniox stream opens with the temporary key in `Authorization`, sends the relay's config (`stt-rt-v6`, 16 kHz mono `pcm_s16le`, language identification, the same hints, endpoint detection) plus `enable_reconnect: true`, and turns tokens into cumulative text since the last `<end>`, ported from the relay
- [ ] The STT service keeps its public interface; the listen code above it is unchanged
- [ ] Timing is one injected dependency with the spec's production defaults
- [ ] Stop sends the end frame to both streams, reads until `finished`, and ends the lease with the desktop's count
- [ ] Errors map as the spec's "Errors the user sees" lists
- [ ] `X-App-Version` and `X-OS-Version` sent on every WhisperAPP call, from one place
- [ ] The relay socket, relay message schema, `STT_RELAY_URL` and `sttRelayUrl` are deleted; the Soniox WebSocket URL comes from config with an env override
- [ ] Where typecheck covers test files, tests that import the deleted relay code are pointed at the new modules or, if they only checked the relay, deleted; nothing more
- [ ] Fast checks only, in WhisperV2: `pnpm lint`, `pnpm format`, `pnpm typecheck` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
