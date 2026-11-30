# 17: dev's Oxlint work merged into step-5-6, and the new code passes it

**What to build:** `step-5-6` carries everything `dev` has (PRs #17, #18 and #19: Oxlint and oxfmt, the whole-repo format, kebab-case file names, named exports, `type` over `interface`, `@/` imports, one object argument, no console, the bug rules), and every file this spec added or changed passes `pnpm lint` and `pnpm format:check`, so the PR into `dev` merges without conflicts.

**Blocked by:** 15

**Status:** open

**Label:** ready-for-agent

**Model:** Opus. A large merge: `dev` renamed and reformatted most files this spec touched.

- [ ] `origin/dev` is merged into `step-5-6` (a merge, not a rebase). Each conflict keeps this spec's behaviour and dev's naming and style; files Lit deleted stay deleted
- [ ] Every file this spec added follows dev's rules: kebab-case names, named exports, `type`, `@/` imports, object arguments, no console. Lint errors are fixed in the code; no lint rule is added, changed or silenced
- [ ] `pnpm format` is run once on the result, and `pnpm format:check` passes
- [ ] The scripts take dev's names (`typecheck`, not `type-check`); the spec, tickets 16 and the map are updated where a line names a renamed file or script
- [ ] The Electron suite is not run here (ticket 16 runs it)
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm run build:all` pass; counts recorded in Comments
- [ ] Work on its own branch from `step-5-6`; merged back by the orchestrator

## Comments

- 2026-11-30: added by the orchestrator. `dev` gained 21 commits after this spec began (Oxlint, oxfmt, style and bug rules). Merging them before ticket 16 lets the final Electron run test what will actually ship, and makes lint the standards check in place of a code review.
