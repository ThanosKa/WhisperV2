# 05: Owner: the manual listening check

**What to build:** The owner hears the real Soniox path work once on a dev build against production: both voices, a lease switch, a Wi-Fi drop and a drop after silence. This is the last safe gate before users get the build. Follows [the spec](../spec.md), "The manual check (owner)", and [the checklist](../../whisper-cleanup/step-9-checklist.md), step 7.

**Blocked by:** 03 (WhisperAPP live), 04 (Electron suite)

**Status:** deferred (owner, 2026-12-01: no release now; more refactoring comes first, so these wait until a release is due)

**Model:** none for the owner's part. Opus if a failure needs debugging.

- [ ] `pnpm dev` against production, signed in, about a minute of Listen: text appears for the owner's voice and the other side
- [ ] One call kept past a lease switch (at most 5 minutes): no gap, no repeated text
- [ ] Wi-Fi off a few seconds during a call, then on: it reconnects by itself and keeps going
- [ ] One drop after 10 s or more of silence: no repeated or missing words
- [ ] The quota screen goes down by about the time listened, and the countdown shows the real reset time
- [ ] On any failure: stop, nothing ships. Repeated or missing words after the silent drop mean Soniox counts keepalives; that fix gets its own small spec
