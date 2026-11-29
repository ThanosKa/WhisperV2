# 16: End of spec: review fixes, the full Electron run, the dashboard screenshots

**What to build:** the spec is verified end to end and closed: the code-review fixes are in, the full Electron suite passes in dev and on the packaged build, the dashboard screenshots match, and the map says so. Follows [the spec](../spec.md), Testing Decisions, and the end-of-spec rule in the map's Notes.

**Blocked by:** 14, 15

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Runs the suites and applies fixes the review listed. If a test fails for a reason not in the review, stop and switch to Opus.

- [ ] The code-review fixes are applied; each finding is recorded as fixed or skipped with its reason
- [ ] The full Electron suite passes in dev and on the packaged build (`pnpm run package:e2e`, `WHISPER_E2E_APP=packaged`); a failing test may be rerun alone once; counts recorded
- [ ] No earlier ticket ran the Electron suite (owner, 2026-11-29), so every window that drifts from its screenshot or fails a smoke test is fixed here, in the window, not the baseline; each fix is recorded
- [ ] The dashboard screenshot script and pixel diff run once against the current images; results recorded
- [ ] The code review confirmed no component writes a color, shadow or radius of its own (the lint rule waits for the oxlint effort)
- [ ] The spec's Further Notes lists every behaviour change kept on purpose; the spec is set to `Status: resolved` with a results line
- [ ] The map's line for this spec changes from open to done, with the results
- [ ] `pnpm type-check`, `pnpm test` and `pnpm run build:all` pass; counts recorded. `pnpm lint` is reported as still broken (no config until the oxlint effort)
- [ ] Work on the integration branch `step-5-6`

## Comments
