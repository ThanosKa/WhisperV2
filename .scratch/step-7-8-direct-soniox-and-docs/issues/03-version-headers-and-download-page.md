# 03: WhisperAPP: version headers recorded, download page says macOS 13

**What to build:** WhisperAPP keeps the last app and macOS version each user ran, and the download page shows the real macOS minimum. Follows [the spec](../spec.md), "Version headers" and "Download page".

**Blocked by:** 01 (the migration holds the columns)

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Small, well-bounded change.

- [ ] One helper records `X-App-Version` and `X-OS-Version` with when they were seen, writing only when a value changed; the lease route and the LLM routes call it
- [ ] A missing header is not an error (old builds send none) and changes no answer
- [ ] Every locale of the download page says "macOS 13 or later"
- [ ] Fast checks only, in WhisperAPP: `npm run lint`, `npm run format`, `npm run type-check` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [ ] Work on WhisperAPP's `feat/stt-lease` (branched from its `dev`); nothing pushed without asking the owner
