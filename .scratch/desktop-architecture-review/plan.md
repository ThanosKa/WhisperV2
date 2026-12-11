# Desktop architecture review: plan and outcome

Goal: carry out the architecture review of the WhisperV2 desktop app on `dev`. The run treated each proposal, deletion, rename and bug in the review as a claim to check against the code first. An Opus re-check of the review ruled before any PR started. Nothing went to `main`, and the version in `package.json` did not change.

- `decisions.tsv` is the run's decision log, one row per decision: what was decided, why, the evidence and the result.
- `review-corrections.md` lists what the review got wrong.

A separate run owned the dashboard (`whisper_web/` and `src/main/dashboard/`). Its plan is `.scratch/dashboard-review/plan.md`. Bug B13 and the dashboard renames went to that run.

## Landing order

Two lanes ran side by side and joined at the IPC channels PR. An arrow means "rebases on, after merge".

```
DB lane:    C database ─► D presets ─► E auth ─► F conversations ─► G drop-dead-schema ─► G2 users table (waits for the dashboard run)
Code lane:  A contracts ─► B1 dead-main-ipc ─► B2 dead-renderer-scripts ─► I stt ─► K audio
Join:       J listen ‖ L ask ─► M pills ‖ N plan ─► O windows ─► P shortcuts ─► Q1 follow-ups ─► H ipc-channels ─► Q2 renames ─► R docs
```

Two changes to the first plan:

- H (IPC channels) moved after the feature PRs. Its channel rename is a rerunnable codemod, so it ran once over the final code instead of every feature PR rebasing over renamed channels.
- Q split in two. Q1 took the review follow-ups and ran beside H. Q2 (file renames) waits for H, because both codemods touch the same files.

## Rows and outcomes

| id | branch | proposal and bugs | outcome |
| --- | --- | --- | --- |
| A | chore/whisper-app-contracts | pin the WhisperAPP contracts | #42 merged. The branch is `chore/`, because the remote has a branch named `test`. |
| B1 | chore/delete-dead-main-ipc | dead IPC channels and main code; `app:update-error` shown in Settings | #44 merged |
| B2 | chore/delete-dead-renderer-scripts | dead renderer code, assets and scripts; B17 | #47 merged |
| C | feat/database-migrations | P01; B14 | #40 merged |
| D | refactor/presets-module | P03; B11, B12, B21 | #58 merged |
| E | refactor/auth-owns-user | P04, desktop side; B20 | #63 merged |
| F | feat/conversations-module | P02, module only; B09 | #68 merged |
| G | chore/drop-dead-schema | drop `provider_settings`, `shortcuts`, `permissions` | #66 merged. `prompt_presets` moved to G2, because the dashboard test harness still writes it. |
| G2 | chore/drop-user-table | drop `users`, `default_user`, `prompt_presets` and the dead columns the dashboard reads | #99 merged. Migration 005 drops `users`, `prompt_presets` and `sync_state`; `default_user` was only a uid, and its `preset_append_overrides` rows stay, unread. |
| H | refactor/ipc-channels | P05; channel rename codemod; generated preload | #71 merged |
| I | refactor/stt-audio-streams | P07; B03 | #59 merged |
| J | refactor/listen-session-machine | P08; B05, B10, B18, B22, B23, B26 | #67 merged |
| K | fix/audio-capture-platforms | P13; B04 | #61 merged |
| L | refactor/ask-main-owns-thread | P09; B01, B02, B15, B19 | #65 merged. B16 is not a bug (see `review-corrections.md`). |
| M | refactor/summary-prompts | P10; B06 | #62 merged |
| N | refactor/plan-module | P11; B24 | #70 merged |
| O | refactor/window-modules | P06; B07, B08 | #64 merged |
| P | refactor/keybinds | P12; B25 | #69 merged. #64 had already fixed B25. |
| Q1 | fix/review-follow-ups | follow-ups from the PR reviews | #72 merged |
| Q2 | refactor/file-renames | the renames the re-check kept | In flight. |
| R | docs/architecture-review-log | this folder, GLOSSARY, ADR index | This PR. |

#60 also landed outside the plan. It fixed a flaky crash-recovery integration test that blocked every merge.

## Left out, with the reason

- B13 (dashboard routes answer 200 on failure) and the renames R01, R02, R04, R31 and R32 went to the dashboard run. They change code it owns.
- Renames R05, R06, R16 and R23 were dropped. Each one breaks a wire value, stored data or the packaged build for a naming gain.
- B27 is unverified. The header's Move button has two drag paths, and only a manual drag on macOS and Windows can show which one runs. Both stay.
- #67 left out: the utterance-assembler tests that pin internals, fake Soniox's `last_request` count, a change to the recovery toast's close button (Listen offers the toast again, so the close does no harm), and a Soniox close of an open stream, which leaves the session in `listening`.
- H left out D-IPC-14 (`plan.setVisible(false)` duplicates `plan.hide`) and D-IPC-16 (the unread `mimeType` in the audio payload). They change payloads and behaviour, not the channel list.
- `endLease` at quit stays fire-and-forget. Waiting for it would slow every Stop.
- The Listen statechart was not model-checked with TLC: running a downloaded JRE was denied. A depth-9 walk of every event order in `tests/unit/listen/listen-session.test.ts` checks its rules instead.

## Problems found and not fixed here

- `PUT /api/presets/<id>` answers 500 for an id that is not one of the five presets, where 404 is right. The dashboard run owns the route.
- `src/main/dashboard/current-user-data.ts` logs the full uid. The dashboard run owns the file.
- `pnpm release` on a new branch with no upstream fails at `git push`, so the release commit and tag stay local. The run never ran a release.
- Two Electron screenshot baselines on `dev` are stale: `listen-darwin.png` still shows the old relay text, and `permission-setup-darwin.png` differs by antialiasing. Update both in the final full Electron run, after checking each diff by eye.
- Ask loses `ask:screenshot` when the user asks before the Ask page has loaded.

## Verification limits

- No PR targeted performance, and the run measured none.
- No live Soniox, WhisperAPP or audio hardware. The Linux and Windows audio fixes are proven only through the fake `media` seam in `tests/unit/renderer/audio/capture.test.ts`.
- Each window fix ran its own Electron test alone. The full Electron suite has not run.
