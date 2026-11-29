# 07: Audio capture in plain TypeScript

**What to build:** audio capture and echo cancellation are plain, strict TypeScript in their own renderer folder, with no React and no change in behaviour, ready for the React listen window. Follows [the spec](../spec.md), "Audio capture".

**Blocked by:** 06

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Hard audio code where a mistake spoils transcripts without showing at once.

- [ ] The capture and echo-cancellation code moves to the audio folder as strict TypeScript; behaviour unchanged (sample rates, chunk sizes, timing, system-audio path, microphone path)
- [ ] The Emscripten echo-cancellation module stays a vendored build artifact, with a typed wrapper; it is not rewritten
- [ ] It has a small typed interface (start, stop, and what it sends to main), called through `window.api`; the Lit listen window uses it until ticket 12
- [ ] No React in the folder; it imports only from `src/shared` and its own files
- [ ] The Listen smoke test and the fake-server tests pass
- [ ] - [ ] At the end, the screenshots spec and the smoke spec run once (the spec's exception for window tickets); results recorded in the comments. A failing test may be rerun alone once
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
