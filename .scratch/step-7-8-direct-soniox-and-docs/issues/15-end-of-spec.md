# 15: End of spec: suites once, PRs, map

**What to build:** Both repos pass their full checks once, the WhisperV2 integration branch is merged into `dev`, and the map records the spec as done.

**Blocked by:** All of 01-14

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Running checks and git work.

- [ ] WhisperV2: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm run build:all` pass; tests the change broke are updated to the new path or, where they only checked the relay, deleted; no new tests
- [ ] WhisperAPP: `npm run lint`, `npm run type-check`, `npm test`, `npm run build` pass, under the same rule
- [ ] The Electron suite is not run (step 9)
- [ ] WhisperV2 PR into `dev` written with the `pr` skill, pushed and merged (standing yes); WhisperAPP pushed and its PR into `dev` opened only after asking the owner
- [ ] The map's spec line and the work order record the spec as done, with test counts
- [ ] No code review (owner, 2026-11-30)
