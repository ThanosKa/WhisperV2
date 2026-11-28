# 12: Deep links and auto-update in their own modules

**What to build:** deep links and auto-update leave `index.ts` for their own modules, and work as today. The update notice shows the real version, date and name of the downloaded update. Follows [the spec](../spec.md), "Startup, deep links, auto-update".

**Blocked by:** 04

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Moves working code into its own file, plus one small fix with a test.

- [ ] `deepLinks` owns protocol registration, the custom URL handler, the sign-in callback (through `auth`'s sign-in) and the personalize link
- [ ] `autoUpdate` owns electron-updater
- [ ] `update-downloaded` sends the version, date and name from the one info object electron-updater passes. A test with a fake updater fails on today's code first
- [ ] `entry.ts` still takes the single-instance lock before anything else loads; the single-instance test passes
- [ ] `index.ts` only calls the two modules for these jobs
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
