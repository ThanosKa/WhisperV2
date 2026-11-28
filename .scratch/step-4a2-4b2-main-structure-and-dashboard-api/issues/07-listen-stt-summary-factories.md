# 07: Listen part 1, STT and summary as factories

**What to build:** `sttService` and `summaryService` are built by factories. A quick Done then Listen, or a relay retry, no longer breaks the new session's audio. The app no longer writes `response.txt`, and the Ask context no longer carries the never-filled `definedTerms` and `detectedQuestions`. Follows [the spec](../spec.md), "Services and the composition root" and "Kept bugs fixed in their features".

**Blocked by:** 05

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). A socket timing bug, and two large services (about 1,650 lines) change shape.

- [x] `createSttService` and `createSummaryService` follow ticket 05's pattern. `listenService` stays a singleton until ticket 08 and builds them through their factories
- [x] The relay protocol and `STT_RELAY_URL` are unchanged
- [x] A relay socket's `close` only tears down state that the same socket owns. A test with the fake relay fails on today's code first, for both a quick Done then Listen and a relay retry
- [x] `writeDebugLog` and `./response.txt` are deleted; a test shows an analysis round writes no file
- [x] `definedTerms` and `detectedQuestions` are deleted from the context Ask receives, in its type and where it is built
- [x] The `sttService` and `summaryService.smartTrigger` tests are rewritten at seam 2
- [x] The Listen integration test passes
- [x] Counts recorded, with each deleted test named
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

**What changed**

- `src/main/listen/stt/sttService.ts`: `createSttService({ relayUrl, maxUtteranceChars, languageOverride, systemAudioPath, currentUser, windows })`, `type SttService`. Public: `setCallbacks`, `initializeSttSessions({ language })`, `sendMicAudioContent`, `sendSystemAudioContent`, `startMacOSAudioCapture`, `stopMacOSAudioCapture`, `isSessionActive`, `closeSessions`. No `electron`, `env`, `config`, `liveAuth` or `windowManager` import. The relay protocol (OPEN, AUDIO, CLOSE, the `X-Session-UUID` header) and how `STT_RELAY_URL` is read are unchanged.
- `src/main/listen/summary/summaryService.ts`: `createSummaryService({ llm, sessions, summaries, presets, windows, triggers })`, `type SummaryService`, and the pure `parseAnalysisAnswer` (the 17 copy-pasted section branches are one `SECTION_RULES` table, same prefixes, including the two old quirks: `questions` and `defines` keep an empty item). `triggers` is config's `analysisStep`, `recapStep`, `smartTrigger`, read once. Public: `setSessionId`, `setAnalysisPreset({ presetId })`, `hydrateConversation({ transcripts })`, `hydrateInsights({ payload })`, `addConversationTurn` (now resolves when the analysis it started is done), `getConversationHistory` (a copy), `resetConversationHistory`, `getCurrentAnalysisData`, `getCurrentContext`.
- `listenService` is still the singleton. It builds both through their factories in `createListenParts()`, with adapters over the stop-gaps read at call time (`liveRepositories()`, `liveSettings()`, `liveAuth.currentUser`), `env` and `config`, and the SystemAudioDump path from `app`.

**Kept bugs**

- Late relay close: each socket now has its own connection record (`socket`, `relaySessionId`, `ready`). Its `message`, `close` and quota handling act only while it is the current connection, so a late `close` from an old socket (a quick Done then Listen, or the socket of a failed retry attempt) no longer clears the new session. Red first: commit 4d6c760 adds the two tests in `listenSession.test.ts` ("Restarting fast"), both failing on today's code with `isSessionActive()` false. The fake relay got `holdIncoming` / `releaseIncoming` (pauses its TCP reads, so the app's close handshake stalls until the test releases it), which makes the late close deterministic.
- `writeDebugLog` and `./response.txt` are deleted. "an analysis round writes no file" (spies on `fs.appendFileSync` and `fs.writeFileSync`) failed first (4 appends), now passes; the `appendFileSync` mock in the test's `beforeEach` is gone.
- `definedTerms` and `detectedQuestions` are deleted from summary's state, `getCurrentContext`, `getCurrentAnalysisData` (so from `listenService.getCurrentSessionData()` too), and from Ask: `SummaryContextSchema` is gone and Ask sends `previousItems: []`, as it always did in practice.

**Decisions**

- Ask no longer imports a summary singleton (there is none). It reads `listenService.getAnalysisContext()` (`{ analysisProfile, selectedPresetId, roleText }`) through its existing `loadListenService()`: three lines in `askService.ts` plus the `ListenApi` type. `featureBridge`'s `ask:sendQuestionFromSummary` reads it too. `roleText` replaces the `selectedRoleText` field Ask read directly.
- The 120 s "quiet" fallback in `addConversationTurn` is deleted as dead: the trigger it called cleared the timer straight after it was set, so it never fired. The `force` path went with it. A real quiet-time analysis would be a new feature.
- `onAnalysisComplete` (a no-op callback from listenService) is deleted. `customSystemPrompt` was write-only and is gone; its length is still logged.
- `sttService.setCallbacks` stays: ticket 08's `createListenService` receives the STT service, so the STT callbacks into Listen are set after both exist.
- Small, not user-visible: relay messages from an old socket are ignored (logged at debug); the usage log is per speaker (`Stream usage`), it was logged for "Them" only.

**Notes for ticket 08**

- Move `createListenParts()` into the composition root: `relayUrl: env.STT_RELAY_URL ?? config.get('sttRelayUrl')`, `maxUtteranceChars`, `languageOverride: env.OPENAI_TRANSCRIBE_LANG`, `systemAudioPath` (needs `app`), `currentUser: auth.currentUser`, `repositories.session` / `repositories.summary`, `presets: settingsService`, `llm`. Then `src/main/settings/liveSettings.ts` is used only by `listenService.initializeNewSession` (`getSettings`) and the adapter above; pass `settingsService` in and delete the file.
- Ask's `listenHistory` `Pick` (ticket 06) needs `'getAnalysisContext'` as well, or hand Ask `Pick<SummaryService, 'getCurrentContext'>` directly.
- The crash-recovery files now mock `createSttService` / `createSummaryService` instead of the default exports (and `getCurrentContext` instead of `selectedPresetId`; `hydrateInsights` takes `{ payload }`). Their `SttServiceMock.mockImplementation` in `beforeEach` never reached the instance listenService built at load; the seam-2 rewrite can drop it.
- The three Listen preset channels are still in `featureBridge` (Listen's `ipc` module takes them).

**Tests** (`pnpm type-check` passes; `pnpm build:app` passes)

- Start of this ticket: main 33 files / 390, whole repo 43 / 453 (dashboard 10 / 63). After: main 33 / 398, whole repo 43 / 461. Start of the spec: main 269.
- `tests/unit/listen/sttService.test.ts` rewritten at seam 2 on the fake relay (4 -> 8). Deleted, each covered by a new one: `forces splits when partial text exceeds configured limit` (-> a partial over the limit is sent as finals of at most 50 characters), `returns untouched text when below limit` (-> stays partial until the turn ends, then final once), `handles single-character partial without emitting final utterance` (-> a one-character partial is shown as partial and not handed on), `splits deterministic long text into multiple utterances` (-> 250 characters become four finals of 50). New: no limit (0), the 3 s save without a turn end, a late close from the previous socket, signed-out.
- `tests/unit/listen/summaryService.smartTrigger.test.ts` rewritten at seam 2 (`:memory:` repositories, `windows` recorder, a fake `llm`), through `addConversationTurn` (7 -> 8). Deleted: `force flag triggers analysis even with a single utterance` (the force path was only reachable from the dead timer above). `maxWaitUtterances forces analysis after six short turns` passed on content size, not the max wait; its replacement sets the content thresholds out of reach. The other five are ported one to one. New: only the utterances since the last analysis are sent; the analysis is shown and saved.
- `listenSession.test.ts` +3 (the two late-close tests, no file written); its preset and context checks use `getAnalysisContext`.
- `askService.test`: `includes both role and previousItems in payload` became `includes the role, and no previous items, in the payload` (the previous items came only from the deleted fields).
- `pnpm lint` was not run: ESLint finds no config until the oxlint effort (as in tickets 01-05). No disable comment and no rule added. The Electron/Playwright suite was not run (runs in ticket 14).
