# Code review of step-4a2-4b2: what was fixed

Branch `review-fixes-4a2-4b2`, from `step-4a2-4b2` at df89690. The review (origin/dev...HEAD, 2026-11-28) had two parts, Standards and Spec. The rule for every fix: nothing changes for the user. `window.api`, the IPC channels and payloads, and every dashboard URL, status and body stay the same. The route tests (`routes.test.ts`, `webStack.test.ts`), the preload test, `src/shared/ipc.ts` and `src/preload/` are unchanged.

## Tests

- Before: 45 files, 463 tests (main 400, dashboard 63).
- After: 46 files, 479 tests (main 414, dashboard 65).
- Added:
  - `tests/unit/webStack/inputs.test.ts` (5): limit and offset that are not numbers, `5abc`, an unknown scope, scope case and spaces. Written against the code before the change, and green there.
  - `auth.test` (1): a uid of `'undefined'` or `'null'` does not parse. Seen failing first.
  - `settingsService.test` (1): the analysis preset reads back, also when cleared, and a stored preset that is not text reads as the default. Seen failing first.
  - `askService.test` (7 rows): each pill the Listen analysis writes, sent to Ask, asks for its profile. Green before the change.
  - dashboard `lib/api.test` (2): a stored user that is not JSON is dropped, and one with no uid sends no `X-User-ID`.
- Replaced: "an analysis round writes no file" (stubbed `fs`) became "an analysis round leaves no file in the folder the app runs from". It runs in an empty temporary folder. It failed with the old `response.txt` append put back.
- Deleted: none.
- `pnpm type-check` and `pnpm test` pass. `pnpm lint` was not run: ESLint finds no config file until the oxlint effort. No disable comment or lint rule was added.
- The Electron suite and the screenshot script were not run (ticket 14).

## Standards

| Finding | Result |
| --- | --- |
| console: `whisper_web/lib/auth.ts:23`, `app/login/page.tsx:72`, `lib/api/userInfo.ts:10` | Fixed: removed. The dashboard has no logger. Its other 34 `console` calls are older than this step, and the review did not name them. |
| console: `src/main/auth/authIpc.ts:46,48`, in the script injected into a window | Fixed: the script returns `{ cleared, error }`, and main logs that through the logger. |
| Parse at boundary: `userInfo.ts:11`, `JSON.parse` cast to `UserProfile` | Fixed: `UserProfileSchema` (zod) parses it, and `UserProfile` is the schema's type. `useAuth`'s web mode reads through `getUserInfo` too. As before, text that is not JSON is dropped and a value with no uid is no user. A missing name or email reads as `''`. |
| Parse at boundary: `settingsService.ts` stored settings spread over defaults; `Settings` claims unchecked fields; `saveSettings(Record<string, unknown>)` | Fixed: `SettingsSchema` parses `analysisPresetId`, the one field main reads (text or `null`). The rest are `unknown`. `saveSettings` takes `Partial<Settings>`. A stored preset that is not text now reads as the default; only a hand-edited store can hold one. |
| Parse at boundary: `preset.ts:11` `normalizeUid` in the repository | Fixed: the `'undefined'`/`'null'` checks leave the preset, settings and user repositories. The profile schema refuses such a uid where it comes in from WhisperAPP or the store. No real uid is affected. |
| Parse at boundary: `webStack/inputs.ts` limit/offset `parseInt` (NaN passes) | Fixed: the schema gives numbers. Text that is not a number reads as the value that gives today's answer: 0 for `limit` (no rows), past the end for `offset` (no rows, no next page). Pinned by `inputs.test.ts`. |
| Parse at boundary: `routes/conversations.ts:19` `scope: z.string()` | Fixed: an enum `title`/`summary`/`all`, after trimming and lowercasing. Any other text reads as `title`, as today. |
| Branded: `session.ts:31` `getById(id: string)` | Skipped: `shared/sessionId.ts` lets lookups take any string on purpose. The unchanged route tests call `getById('m1')` with plain strings. |
| Branded: `user.ts:44` `SessionIdRowSchema` uses `z.string()` | Fixed: `SessionIdSchema`. |
| Branded: uid and sessionUuid as plain strings | Skipped: a user id passes through the IPC payloads (`get-current-user`), electron-store, the dashboard header and every repository. Branding it would cross the IPC boundary and every test call site, which is not cheap. |
| Discriminated unions: `UserState` and `AskState` flags | Skipped: both are IPC payloads, and a union would change their shape. |
| Discriminated unions: `listenService.ts:60-63`, four state variables | Skipped: they are two pairs that overlap. A session id is set while initialization still connects the relay. A found stranded session and the dismissed flag are both set when recovery runs again after a dismiss. One union would add states or change what runs. |
| satisfies: `settingsService.ts:50` `DEFAULT_KEYBINDS` untyped | Fixed: `satisfies Keybinds`. The values stay as they are (`Cmd+`, not shortcutsService's `CommandOrControl+`), because only the defaults object holds them. |
| Derived: `summaryService.ts:404` hand-written outcome | Fixed: the shared `Outcome`. |
| Derived: `whisper_web/lib/api/types.ts:18,21` `PagedResult` and `UserProfile` | Fixed: `SessionPage` comes from the meetings route, and `UserProfile` from its schema. |
| Derived: `desktopData.ts:14-21` rebuilds the repository types | Fixed: `Pick<Repositories, ...>`. |
| Object arguments: `crashRecovery.test.ts` `sentTo`, `insight` | Fixed. |
| Object arguments: `listenService.ts:202` `initializeSession(language = 'en')` | Fixed: `initializeSession({ language })`. |
| Real tests: `listenSession.test.ts:409` stubs `fs` | Fixed: see Tests. |
| Duplicated: try/catch + log + 500 in the routes, x19 | Fixed: `webStack/answerOrFail.ts`. |
| Duplicated: `windowManager.ts:331-364` managers-and-window guard, x5 | Fixed: `movable({ name })`. |
| Duplicated: `Math.floor(Date.now()/1000)`, about 17 times | Fixed: `db/nowSeconds.ts`, at the 15 call sites in main. The two dashboard test files keep their own `NOW` for their test data. |
| Duplicated: `desktopData.ts:51-52` `getById` called twice | Fixed: read once. A missing session still logs nothing, and another user's session still logs the blocked access. |
| Repeated switches: preset to profile in `summaryService.ts:210` and `askRouting.ts:54` | Fixed: `llm/presetProfiles.ts` `profilePresetOf`. |
| Primitive obsession: intent/mode as plain strings (`askRouting.ts`) | Fixed: an `Intent` union. |
| Primitive obsession: `speaker: string` (`summaryService.ts:462`) | Fixed: `Speaker`. The smart-trigger test sends `'Me'`/`'Them'`; the history still lowercases them. |
| Primitive obsession: `name: string` (`windowManager.ts:83`) | Fixed: `WindowName`. `window:set-visibility` narrows its string and drops an unknown name with the same answer as before. |
| Primitive obsession: the "📘 Define" string protocol between two modules | Fixed: `llm/actionPills.ts` holds every pill prefix that summaryService writes and askRouting reads. |
| Pattern drift: `permissionsIpc.ts:2` imports a singleton | Fixed: `createPermissionService({ systemPreferences, shell, desktopCapturer, platform })`, built in the composition root. |

## Spec

| Finding | Result |
| --- | --- |
| (a) Story 47: MSW answers only partly typed (`ApiAnswer` `json: unknown`; auth status, rename, delete, preset PUT untyped) | Fixed: each answer `satisfies` its route's type. `ApiAnswer`'s `json` is the union of those bodies. A fake renamed to `{ chnges }` failed the type-check. |
| (a) Story 44: `PagedResult<T>` hand-written | Fixed: `SessionPage`. |
| (a) Ticket 01: table schema still in `config/schema.ts` | Fixed: moved to `db/schema.ts`, with the row comments and ticket 01's note updated. |
| (a) Services import `userIdOf` from `../auth/auth` at runtime | Fixed: `db/currentUser.ts` holds the profile schema, `CurrentUser`, `ReadCurrentUser` and `userIdOf`. No service, `llmClient` or `sttService` imports `auth` now. |
| (b) Behaviour changes in tickets 04, 09 and 12 | Kept on purpose, not reverted. Listed with the reasons under "Behaviour changes kept on purpose" in the spec's Further Notes. |
| (c) `README.md:51` says standalone `next dev` "uses mocks" | Fixed: standalone `next dev` has no API, so the pages show a signed-out browser. |
| (c) Ticket 11's two open boxes | Fixed: marked "runs in ticket 14". |

## For ticket 14

- The script injected at sign-out now returns a value. `windows.executeJavaScript` resolves with it, and main logs `Local webapp user data cleared` per window.
- `createPermissionService` is built in `index.ts` from Electron's real `systemPreferences`, `shell` and `desktopCapturer`. The smoke tests check the permission header.
