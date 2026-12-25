# Dashboard architecture review: plan

Goal: carry out the dashboard review (whisper_web + src/main/webStack) on `dev`, item by item, each item verified first. Resume from `decisions.tsv` in this folder.

Work happens in the worktree `../WhisperV2-dashboard`. The desktop run owns the main checkout, src/main/db, the renderer and the preload.

## PRs in landing order

| PR | Branch | Items | Waits for |
| --- | --- | --- | --- |
| 1 | fix/dashboard-one-line-bugs | S1 S2 S13 S14 | - |
| 2 | refactor/dashboard-api-dead-weight | Y3 Y4, 4 default_user checks, S10 | 1 |
| 3 | chore/dashboard-junk | safe junk files, deps, config, CSS, Y18 | 1 (parallel with 2) |
| 4 | refactor/dashboard-data-seam | Y2, ADR docs/adr/dashboard-test-data-seam.md | 2 |
| 5 | fix/dashboard-session-ownership | Y11 S5, Y14 S6 | 4 |
| 6 | refactor/dashboard-signed-in-user | Y1 S3 S8 S9 S11 S12, /api/me | 4 |
| 7 | refactor/dashboard-loading-and-settings-layout | Y9 Y20 | 6 |
| 8 | refactor/dashboard-paged-list | Y5 Y10 S4 S15 | 6 |
| 9 | refactor/dashboard-session-modules | Y6 Y7 Y8 S7 | 8 |
| 10 | refactor/dashboard-details-page | Y16 S17 | 9 |
| 11 | refactor/dashboard-small-modules | Y13 Y15 Y17 Y19, Y12 if unblocked | 10 |
| 12 | chore/dashboard-tooling-experiments | postcss, lucide pin, tsconfig | 3 |
| 13 | refactor/dashboard-renames | every R row | all, plus the desktop run's PRs merged |

## Dependency graph

```
1 ─┬─ 2 ── 4 ─┬─ 5
   │          └─ 6 ─┬─ 7
   │                └─ 8 ── 9 ── 10 ── 11
   └─ 3 ── 12
all ── 13
```

## Shared files

PR 2 and PR 3 both edit `sidebar.tsx` and `lib/api/*`. PR 3 rebases on PR 2.

## Every PR is done when

- [ ] `pnpm check`, `pnpm test:integration` and `pnpm build` pass on the branch, rebased on origin/dev
- [ ] every bug in it has a test that was red before the fix and green after
- [ ] `screens/run.sh --build` diff is zero, or every changed snapshot is listed as intended in the PR
- [ ] CI on the PR is green, then squash-merge into dev
- [ ] decisions.tsv rows updated with the PR number

## Findings that shape the plan

- `createWebApp` cannot be imported from the whisper_web Vitest project today. `desktop-data.ts` imports `mergeCloudPlan` from src/main/db, which imports the logger, which imports Electron. Y2 therefore moves the SQLite adapter out of web-app.ts's import graph: start-dashboard.ts builds it and passes `data` in. A prototype with Electron stubbed showed the rest of the graph runs in jsdom in about 1s.
- The desktop run is building a conversations module in src/main/db (ownership, cascade delete, stats count). Y12 waits for it. Until then, stats stay as they are.
