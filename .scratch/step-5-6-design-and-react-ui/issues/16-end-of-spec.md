# 16: End of spec: the full Electron run, the dashboard screenshots

**What to build:** the spec is verified end to end and closed: the full Electron suite passes in dev and on the packaged build, the dashboard screenshots match, and the map says so. Follows [the spec](../spec.md), Testing Decisions, and the end-of-spec rule in the map's Notes.

**Blocked by:** 14, 15, 17

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Runs the suites and fixes drifting windows. A window fix that needs design judgment is done on Opus.

- [ ] The full Electron suite passes in dev and on the packaged build (`pnpm run package:e2e`, `WHISPER_E2E_APP=packaged`); a failing test may be rerun alone once; counts recorded
- [ ] No earlier ticket ran the Electron suite (owner, 2026-11-29), so every window that drifts from its screenshot or fails a smoke test is fixed here, in the window, not the baseline; each fix is recorded
- [ ] The dashboard screenshot script and pixel diff run once against the current images; results recorded
- [ ] A grep confirms no component writes a color, shadow or radius of its own outside the theme files; any hit is fixed
- [ ] The spec's Further Notes lists every behaviour change kept on purpose; the spec is set to `Status: resolved` with a results line
- [ ] The map's line for this spec changes from open to done, with the results
- [ ] `pnpm lint`, `pnpm type-check`, `pnpm test` and `pnpm run build:all` pass; counts recorded
- [ ] Work on the integration branch `step-5-6`

## Comments

- 2026-11-30, owner: no code review for this spec. The product may change direction soon, so a review now would mostly polish code that may be rewritten. Oxlint (merged from dev in ticket 17) covers the mechanical standards; the Electron suite here covers behaviour.
