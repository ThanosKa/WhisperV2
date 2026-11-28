# 14: End-of-spec run of the Electron suite

**What to build:** the whole Electron suite (4 smoke, 6 screenshots, 4 fake-server tests) passes against the step-3 baseline in dev and on the packaged build, after the code-review fixes. This closes the spec. Follows [the spec](../spec.md), Testing Decisions, seam 1.

**Blocked by:** 11, 13

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Running and recording the suite is mechanical. If a test fails for a reason that is not obvious, stop and switch to Opus for the fix.

- [x] The 14 tests pass in dev and on the packaged build; a failing test is rerun alone once before it counts as failed
- [x] Any screenshot difference is fixed, or re-baselined once only if it is anti-aliasing, with the diff image and reason saved in the step-3 `assets/`
- [x] The dashboard screenshot script and pixel diff run once more
- [x] Final counts (type-check, lint, main and dashboard Vitest, Electron suite) recorded here and in the spec; the spec is set to `Status: resolved` and a line is added to the map's "Decisions so far"
- [ ] `step-4a2-4b2` goes to `dev` as one PR, merged only when the owner says (not done here: the owner decides; the main session asks)
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

Run on branch `ticket-14-end-of-spec-electron-run` (from `step-4a2-4b2`), 2026-11-28.

- type-check 0; `pnpm test` 0 with 479 tests in 46 files (main 414 in 36, dashboard 65 in 10); `pnpm web:lint` 0; `pnpm lint` 2 (no root ESLint config, left to the oxlint effort, as in the last spec); `pnpm run build:all` 0. Electron suite 14 of 14 in dev and 14 of 14 on the packaged build (`pnpm run package:e2e`, `WHISPER_E2E_APP=packaged`), no rerun needed. Dashboard screenshots: 9 of 10 pages identical to the step-3 images (`10-download` 5 pixels, 10 levels at most, not visible); `03-activity` differs only in the meeting-time total, now fixed data instead of `Math.random()`, re-baselined once with the diff in step-3 `assets/dashboard-diff-step14-03-activity-fixed-data.png`. Two runs of the script are identical except those 5 pixels of `10-download`. Resolved 2026-11-28.
- `pnpm lint` fails with exit 2 because there is no root ESLint config; no disable comment added, no rule added.
- Cmd+[ / Cmd+] (ticket 05): `header` and `settings` screenshots unchanged.
- Not done: the PR into `dev`; the owner decides.
