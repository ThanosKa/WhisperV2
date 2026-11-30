# 03: WhisperAPP: version headers recorded, download page says macOS 13

**What to build:** WhisperAPP keeps the last app and macOS version each user ran, and the download page shows the real macOS minimum. Follows [the spec](../spec.md), "Version headers" and "Download page".

**Blocked by:** 01 (the migration holds the columns)

**Status:** done

**Model:** Sonnet (run `/model sonnet` before `/implement`). Small, well-bounded change.

- [x] One helper records `X-App-Version` and `X-OS-Version` with when they were seen, writing only when a value changed; the lease route and the LLM routes call it
- [x] A missing header is not an error (old builds send none) and changes no answer
- [x] Every locale of the download page says "macOS 13 or later"
- [x] Fast checks only, in WhisperAPP: `npm run lint`, `npm run format`, `npm run type-check` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [x] Work on WhisperAPP's `feat/stt-lease` (branched from its `dev`); nothing pushed without asking the owner

**Done** in WhisperAPP `feat/stt-lease` (4d4cb7f). Headers are recorded from the lease route and both LLM routes after the session check; only sent, changed values are written, a missing or empty header is skipped, values are cut at 64 characters, and a failure is only a warning. The download page and its 7 locales say macOS 13.
