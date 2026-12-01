# 15: End of spec: suites once, PRs, map

**What to build:** Both repos pass their full checks once, the WhisperV2 integration branch is merged into `dev`, and the map records the spec as done.

**Blocked by:** All of 01-14

**Status:** done

**Model:** Sonnet (run `/model sonnet` before `/implement`). Running checks and git work.

- [x] WhisperV2: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm run build:all` pass; tests the change broke are updated to the new path or, where they only checked the relay, deleted; no new tests
- [x] WhisperAPP: `npm run lint`, `npm run type-check`, `npm test`, `npm run build` pass, under the same rule
- [x] The Electron suite is not run (step 9)
- [x] WhisperV2 PR into `dev` written with the `pr` skill, pushed and merged (standing yes); WhisperAPP pushed and its PR into `dev` opened only after asking the owner
- [x] The map's spec line and the work order record the spec as done, with test counts
- [x] No code review (owner, 2026-11-30)

**Done** 2026-12-01. WhisperV2: lint, format, typecheck, build pass; `pnpm test` 783/783 in 59 suites (47 failures in 6 suites on the first run, all from the relay path; two relay-retry tests deleted). One real bug fixed: a quota refusal at start was retried 10 times. WhisperAPP: lint (3 old warnings), format, typecheck pass; `pnpm test` 689/689 in 52 suites; `pnpm build` needs Clerk keys in the environment (passes with dummy keys). WhisperV2 PR #25 and WhisperAPP PR #83 merged into their `dev` (#83 merged without waiting for CI, owner, 2026-12-01).
