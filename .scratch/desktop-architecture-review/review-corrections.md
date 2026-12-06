# What the review got wrong

The run checked each claim in the review against the code before changing anything. An Opus re-check ruled first, and the PRs found more. Each bullet gives the review's id, the evidence (paths as they were on `dev` before the PR named), and where the correction landed. `decisions.tsv` has the full rows.

## Deletions that were not dead code

- D-MAIN-09, `getConversationHistory`: both methods have callers, `src/main/ask/ask-service.ts:239` and `src/main/listen/listen-service.ts:791`. Kept in #44.
- D-MAIN-13, the `early` lease-switch phase: it is the initial phase (`stt-service.ts:649`), and `phaseRank` compares against it. Removing its case fails the `switch-exhaustiveness-check` lint rule. Kept in #44.
- D-MAIN-33, `ipc/send-event.ts`: it was the only compile-time pairing of an event channel with its arguments, with 7 callers in `window-manager.ts`. Kept in #44 and #71.
- D-REN-12, the renderer's `cleanSttText`: the recovery replay (`listen-service.ts:536-551`) sends raw text, so the renderer copy is the only cleaning step on that path. Kept in #47.
- D-REN-16, `selectedPresetId` in two places: two different values. In `listen.tsx` it is the select's value. In `summary-state.ts` it is the title of the last insights round. Kept in #47.
- D-REN-17, the `sessionActive` ref: the `sessionChange` handler in `listen.tsx` reads it synchronously. Kept in #47.
- D-REN-32, duplicate `pulse` keyframes: the six keyframes differ (`header.css`, `recovery-toast.css`, `ask.css`, `settings.css`). Only `spin` was a real duplicate. Dropped from the plan.
- D-REN-38, `notarize: false` next to `afterSign`: `electron-builder` skips its own notarization only when `notarize` is `false` (`electron-builder.yml:45,87`, `app-builder-lib` `MacTargetHelper.js:258`). Not redundant. Kept in #47.
- R06, column renames: `whisper_web` reads `session_type`, `bullet_json`, `action_json` and `uid` as JSON fields, so a rename breaks the dashboard and stored data. Dropped.

## Bugs that held only in part, or not at all

- B03, the STT language setting: dead plumbing, not a user bug. Only a dev env var set it, and Soniox detects the language itself (`soniox-stream.ts:11-19`). Deleted in #59.
- B08, screen listeners added on each `createWindows`: latent. A second `createWindows` needs an `activate` with zero windows, and the app quits when its last window closes. Fixed in #64.
- B09, deleting a conversation: only `session_insights` rows survived (`session.ts:93-101`). The empty-session half could not happen. Fixed in #68.
- B11 and B21, preset title changes and custom presets: latent. No screen renames a default preset, and the app cannot create a custom one. Fixed in #58.
- B16, the empty-history context sent with Ask: not a bug. WhisperAPP drops that text from the prompt (`WhisperAPP` `src/app/api/llm/stream/route.ts:39,53`). Sending `null` instead would switch to another system prompt and change answers. Kept in #65.
- B18, the recovery toast spinner: it stays on only after a rejected IPC call. A refused resume already cleared it. Fixed in #67.
- B22, Pause looking like Done: the look is intended. Only the timer reset on Resume was a bug (`listen.tsx:188-199`). Fixed in #67.
- B24, the reset time in the Listen quota notice: an omission, not wrong data. The header already showed the countdown (`main-header.tsx:340-351` at the time, now `control-bar.tsx`). Fixed in #70.
- B25, two sources of truth for window visibility: no live path hid the header outside the toggle. #64 fixed it on the way.
- B26, the analysis round counter: across sessions in one app run, rounds only start at a higher number. It matters only after a restart, when resuming a stranded session. Fixed in #67.

## Proposals with the wrong size or premise

- P02: 4 shallow repositories, not 6. #55 had already fixed part of the search N+1. A foreign-key rebuild would rewrite 5 tables of users' files and could not be undone, so the cascade runs in code. #68.
- P04: the `CurrentUser` union and `auth.currentUser()` as the only source already existed (`src/main/db/current-user.ts`). #63 took only the leftovers.
- P05: about 90 channels, not about 40 (81 after #44), and 10 dead ones, not 12. #71.
- P11: WhisperAPP's profile has no unlimited field and the desktop needs no guessed free fallback. No new service or channel was needed. `mergeCloudPlan` is not dead: the dashboard's `desktop-data.ts` and `dashboard-data.ts` use it. #70.

## Where the re-check was wrong

- It missed a leak in audio capture on every platform: a Stop while the microphone prompt was open left the stream running. It also asked for a `vi.mock` that the tests did not need. Fixed in #61.
- B20 was wider than its row. The users repository logged the email on every `/api/me`, and the session repository logged the uid at sign-out. Fixed in #63.
- D-SQL-35 said to keep the summary saved after each analysis round as a crash safety net. The `session_insights` rows are that safety net, and the per-round write was bug B10. Only Done or finalize writes the summary now. #67.
