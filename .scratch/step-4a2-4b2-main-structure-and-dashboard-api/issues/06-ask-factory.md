# 06: Ask as a factory, and a clean reset on close

**What to build:** `askService` is built by a factory that receives Listen's conversation history as a dependency, and registers its own IPC channels. Closing and reopening Ask keeps its screen capture and web search settings. Follows [the spec](../spec.md), "Services and the composition root" and "Kept bugs fixed in their features".

**Blocked by:** 05

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). The biggest service (over 1,000 lines), its state type changes shape, and a kept bug needs a failing test first.

- [x] `createAskService({ db, llm, windows, currentUser, listenHistory })` follows ticket 05's pattern
- [x] `listenHistory` is typed as a `Pick` of the Listen service; the dynamic `import()` of `listenService` is deleted. Until ticket 08, the composition root passes today's Listen singleton
- [x] An Ask `ipc` module registers its channels; they leave the two bridge files
- [x] One function builds the initial Ask state, and closing Ask resets through it, so `useScreenCapture` and the search fields keep their defaults. A test fails on today's code first. The state type has no optional fields
- [x] The text-only retry after any error with a screenshot stays as it is today
- [x] The `askService` and `askService.webSearch` tests are rewritten at seam 2: real repositories on `:memory:`, the `windows` recorder, a fake `llm` of the same type
- [x] Counts recorded, with each deleted test named
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

**What changed**

- `src/main/ask/askService.ts`: `createAskService({ repositories, llm, windows, currentUser, listenHistory, captureScreen })`, `type AskService = ReturnType<typeof createAskService>`. It imports no service, no `auth` singleton, no `windowManager` and no `liveRepositories`/`liveAuth` (only `import type`). The dynamic `import()` of `listenService` is deleted. Public methods: `sendMessageManual({ userPrompt, useScreenCapture, webSearchEnabled })` (Ask window), `sendMessage({ userPrompt })` (summary pills), `toggleAskButton({ fromShortcut? })`, `setUseScreenCapture({ useScreenCapture })`, `closeAskWindow`, `closeIfEmpty`, `interruptStream`, `getState`.
- Dependencies, all derived: `repositories: Pick<Repositories, 'session' | 'ask'>`, `llm: Pick<typeof llmClient, 'stream'>`, `windows: Pick<Windows, ...>`, `currentUser: Auth['currentUser']`, `listenHistory: Pick<ListenService, 'getConversationHistory' | 'getCurrentSessionData' | 'getAnalysisContext'>` (the preset and role text come from ticket 07's `getAnalysisContext`), `captureScreen`. Until ticket 08, `index.ts` passes the Listen singleton.
- Two decisions against the ticket's literal wording: (1) `repositories` instead of `db`, as ticket 05's settings took `repository`: the composition root builds the repositories once. (2) One more dependency than the ticket lists: `captureScreen` (macOS screen capture cannot run in a test; the spec lists it among the fakes).
- Ask reads the conversation history itself from `listenHistory`; the IPC handlers no longer fetch it and pass it in. `sendMessage` takes no `presetId`: the only caller passed Listen's analysis preset, which Ask already fell back to. The "History preview" log line (the last two transcript lines) is gone with the handler; the history length is still logged.
- `_forceDefaultProfileOnce` (a flag set around a call) is now a `manual` field of the question, so two questions at once cannot leak it.
- New files: `askIpc.ts` (`registerAskIpc({ askService })`, the six `ask:*` channels, removed from `featureBridge`), `askRouting.ts` (the intent and profile tables, moved unchanged as pure functions with object arguments), `screenCapture.ts` (`captureScreenshot({ windows })`, moved unchanged).
- `windowManager` no longer imports `askService`: `createWindows({ shortcuts, ask })` takes `Pick<AskService, 'closeIfEmpty'>` for the Ask window's blur. `shortcutsService` calls `ask.toggleAskButton({ fromShortcut: true })`.
- `shared/ipc.ts` types the Ask results from `AskService[...]` (still `import type` from main until ticket 13).

**The kept bug**

- `initialAskState({ useScreenCapture })` builds the state at startup and on close; `AskState` has no optional fields. Closing keeps the user's `useScreenCapture` (the Ask window is hidden, not destroyed, so its toggle still shows the user's choice) and sends `isSearching: false`, `searchCompleted: false`, `searchQuery: null`, `citations: []`.
- Red first (commit 9bd8d11, on today's singleton): after `closeAskWindow` the state had only eight fields, so `useScreenCapture` was `undefined` and Cmd+Enter fell back to the default `true` and captured the screen although the user had turned capture off. Both halves failed (missing fields; `desktopCapturer.getSources` called once). Green as `closing Ask > keeps the screen capture setting, and sends the search fields at their defaults`.
- Dropped from the state as never read: `searchQueries` and `webSearchEnabled` (AskView keeps its own; `webSearchEnabled` was never set in main).
- The text-only retry is unchanged: any failure of the request (or a body-less answer) with a screenshot retries once as `User Request: ...`; a closed Ask window still ends the question without a retry or an error event (now a returned `noWindow` result instead of an early return).

**Tests** (`pnpm type-check` passes, `pnpm build:app` passes)

- Before: whole repo 43 files / 453, main 33 / 390 (`askService.test` 34, `askService.webSearch.test` 13). After: 44 / 462, main 34 / 399 (`askService.test` 37, `askService.webSearch.test` 12, new `askIpc.test` 7). Dashboard unchanged.
- Both files now build Ask at seam 2 (`tests/unit/ask/askSetup.ts`): real repositories on `:memory:`, the `windows` recorder, `tests/support/fakeLlm.ts` (the `llm` type, answering with real `Response` SSE streams, honoring abort), stand-ins for Listen's history and summary and the screen capture. No `vi.mock`.
- Deleted from `askService.test`, each covered by a new test: the four `_detectIntentFromClickPill`, three `_resolveProfileForIntent` and five `shouldIncludeRole` tests (-> `a question clicked in the summary` table of eight prompt/preset/profile cases, and the role and transcript tests); the three `_deriveTitleFromPrompt` tests (-> the saved session's title); `interruptStream aborts...` (-> `interrupting stops the stream...`, through a held-open answer); the nine `useScreenCapture` tests (`defaults to true`, `state can be updated directly`, the five `sendMessage captures/does not capture...`, the two `toggleAskButton...`) (-> `screen capture` describe, six tests); the nine role tests (-> `an action goes with the transcript and the role` (which also checks `previousItems: []`), `a definition goes without...`, the recap/summary pair, `with no role set`, the whisper-profile test). New: saved question and answer, joining the Listen session, quota broadcast, dropped answer with no window, the three Ask-button cases, close stops the stream, blur closes only an empty window, the retry with and without a screenshot, quota exceeded.
- Deleted from `askService.webSearch`: `includes forceSearch=true when prompt starts with "Search:"` and `parses suggested search format` (-> one suggested-search test); `broadcasts state updates via _broadcastState() after each event` (-> `"searching" shows the search...`); `handles multiple {status: "searching"} events` and `accumulates content between multiple searches` (-> `show each query in turn, and keep the answer between them`). New: a suggested search without a query, unknown lines skipped, a new question clears the search.
- `tests/mocks/llmClient.mock.ts` and `tests/mocks/database.mock.ts` are deleted (only the Ask tests used them).
- `tests/support/windowsRecorder.ts` now copies each event when sent (`structuredClone`), as Electron serializes it; before, a state object mutated after sending changed what the test saw.
- `bridges.test` registers `registerAskIpc` in its "every channel" tests and checks the bridges register no `ask:` channel.
- `pnpm lint` was not run: ESLint finds no config file until the oxlint effort. No disable comment and no rule added. The Electron/Playwright suite and the screenshots were not run (runs in ticket 14); the Ask smoke test and the `ask` screenshot should be unchanged, since the state the window reads is the same apart from the two unread fields.

**Notes for later tickets**

- `liveRepositories.ts` and `liveAuth.ts` stay: listen, summary, stt, `llmClient` and `liveAuth` itself still use them. Ask uses neither.
- `llmClient` is still a module (reads `liveAuth` and `env`); Ask takes its `stream`. A later ticket can make it `createLlmClient({ apiBaseUrl, currentUser })`.
- Ticket 08: pass the built Listen service from the composition root instead of the singleton; `listenHistory` keeps its type if `getConversationHistory`, `getCurrentSessionData` and `getAnalysisContext` stay.
- Merged the `step-4a2-4b2` tip: already up to date at 9dc22a7 (ticket 07 not merged yet), so no conflicts. After `pnpm install`: `pnpm type-check` passes; `pnpm test`: 44 files, 462 tests pass.
- Merged the new `step-4a2-4b2` tip (ce54699, ticket 07). Conflicts in `askService.ts`, `featureBridge.ts` and the two Ask test files: kept the factory, the `askIpc` module and the seam-2 tests, and took ticket 07's side in each: the `summary` dependency is gone and `listenHistory` picks `getAnalysisContext` as well (preset and `roleText`); `SummaryContextSchema` and `definedTerms`/`detectedQuestions` are gone from Ask and `askSetup.ts`, and Ask sends `previousItems: []`; `featureBridge` keeps 07's `setAnalysisPreset({ presetId })`. Deleted `lists the terms and questions the analysis already surfaced` (07 removed those fields; `an action goes with the transcript and the role` checks `previousItems: []`). After `pnpm install`: `pnpm type-check` and `pnpm build:app` pass; `pnpm test`: 44 files, 469 tests pass (main 34 / 406; the tip had 43 / 461, main 33 / 398).
