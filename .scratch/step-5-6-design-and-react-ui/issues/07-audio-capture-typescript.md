# 07: Audio capture in plain TypeScript

**What to build:** audio capture and echo cancellation are plain, strict TypeScript in their own renderer folder, with no React and no change in behaviour, ready for the React listen window. Follows [the spec](../spec.md), "Audio capture".

**Blocked by:** 06

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Hard audio code where a mistake spoils transcripts without showing at once.

- [x] The capture and echo-cancellation code moves to the audio folder as strict TypeScript; behaviour unchanged (sample rates, chunk sizes, timing, system-audio path, microphone path)
- [x] The Emscripten echo-cancellation module stays a vendored build artifact, with a typed wrapper; it is not rewritten
- [x] It has a small typed interface (start, stop, and what it sends to main), called through `window.api`; the Lit listen window uses it until ticket 12
- [x] No React in the folder; it imports only from `src/shared` and its own files
- [ ] The Listen smoke test and the fake-server tests pass
- [x] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [x] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [x] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

### Results (2026-11-29, branch `ticket-07-audio-ts`, after merging the `step-5-6` tip)

- `pnpm type-check`: passes. `pnpm test`: 51 files, 607 tests pass (one earlier full run had `tests/unit/auth/auth.test.ts` fail to load once, while another worktree ran its suite; it passes alone and on the rerun). `pnpm run build:all`: builds. `pnpm lint`: skipped.
- The Listen smoke test and the fake-server tests are Electron tests, not run here (owner, 2026-11-29); they run in ticket 16. The open checkbox for them stays open until then.
- Seams: no new tests (the spec's "Audio capture" testing decision). The one test change is preload's shape test: the `listenCapture` and `renderer` groups go, the `audio` group comes, with one case per call (written red first).
- One-off check, not committed: the old `runAecSync` and the new `EchoCanceller.cancel`, each on its own WASM instance, were fed the same 50 chunks (random microphone audio, system audio of 800, 1600 and 2400 samples through main's base64 PCM). Their output samples and the PCM sent to main were identical, byte for byte.

### What moved

- `src/renderer/audio/`: `capture.ts` (`createAudioCapture()` → `start`, `stop`, `dispose`; the platform as a `macos | linux | windows` union), `echo-cancellation.ts` (typed wrapper: `loadEchoCanceller()` → `cancel({ mic, reference })`), `pcm.ts` (sample and base64 conversions), `log.ts`, `aec.js` + `aec.d.ts`. It imports only `src/shared` and its own files; no React.
- Sample rate 16 kHz, 4096-sample ScriptProcessor buffers, 1600-sample (100 ms) chunks, AEC 160-sample frames with a 1600-sample tail, mic constraints, the macOS `already_running` stop/500 ms/retry, the Windows loopback path, the Linux path, and the stop order are as before.
- Preload: `window.api.audio.{sendMicAudio, sendSystemAudio, startMacosSystemAudio, stopMacosSystemAudio, isSessionActive}`; `system-audio-data` and `change-listen-capture-state` arrive through `events.on`. `listenCapture` and `renderer` groups deleted (their only user was audioCore).
- The Lit listen window (`WhisperApp.js`, `?view=listen` only, as before) creates one capture and starts/stops it on `change-listen-capture-state`. Ticket 12 does the same with `useIpcEvent`, and calls `dispose` on unmount.

### Decisions for the owner to review

- **`aec.js` ends in `export default createAecModule;`** instead of Emscripten's CommonJS/AMD footer: the same footer Emscripten writes with `-sEXPORT_ES6`, so Vite's dev server can serve it to the React listen window (it serves source files as ES modules). The rest of the file is byte-identical.
- **Preload group named `audio`**, not `listen`: it is the capture feature, and ticket 12 adds the listen window's own `listen` group.
- **Dead code dropped:** the token tracker (a 2 s timer whose counts nothing read), `isVoiceActive`, `disposeAec`, the `window.whisper` and `window.listenCapture` globals, `startCapture`'s unused screenshot arguments, and the non-listen-window log (main sends the capture state to the listen window only). The 10-entry system-audio buffer became "the latest system audio", the only entry it ever read.
- **Logs:** the renderer has no logger and main's is main-only, so `audio/log.ts` writes `[audio] message {context}` to the console; it is the one place to change when the renderer gets a logger or the oxlint `no-console` rule arrives.
- **Kept as before, worth fixing later:** on Linux, `stop` only disconnects the microphone processor; the microphone stream and its AudioContext are never released (the old code shadowed `micMediaStream` there), so the microphone stays open after a session. Also on Linux the microphone context is not `resume()`d. Fixing it changes behaviour, so it is left for a separate ticket.

