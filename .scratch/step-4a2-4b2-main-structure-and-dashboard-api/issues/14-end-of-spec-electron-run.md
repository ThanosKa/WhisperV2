# 14: End-of-spec run of the Electron suite

**What to build:** the whole Electron suite (4 smoke, 6 screenshots, 4 fake-server tests) passes against the step-3 baseline in dev and on the packaged build, after the code-review fixes. This closes the spec. Follows [the spec](../spec.md), Testing Decisions, seam 1.

**Blocked by:** 11, 13

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Running and recording the suite is mechanical. If a test fails for a reason that is not obvious, stop and switch to Opus for the fix.

- [ ] The 14 tests pass in dev and on the packaged build; a failing test is rerun alone once before it counts as failed
- [ ] Any screenshot difference is fixed, or re-baselined once only if it is anti-aliasing, with the diff image and reason saved in the step-3 `assets/`
- [ ] The dashboard screenshot script and pixel diff run once more
- [ ] Final counts (type-check, lint, main and dashboard Vitest, Electron suite) recorded here and in the spec; the spec is set to `Status: resolved` and a line is added to the map's "Decisions so far"
- [ ] `step-4a2-4b2` goes to `dev` as one PR, merged only when the owner says
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
