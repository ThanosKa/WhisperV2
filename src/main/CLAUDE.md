# Main process

The Electron main process. It owns every window, all state, the database, and every network call (WhisperAPP and Soniox). Renderers only draw what main sends.

## Layout

- One folder per feature (`ask`, `auth`, `listen`, `presets`, `settings`, `shortcuts`, `permissions`, `window`, `llm`, `webStack`, `db`). A feature has a `*-service.ts` (logic) and a `*-ipc.ts` (its IPC handlers); its SQLite is in `db/` (see Database). `presets/` is the exception: its logic is `presets.ts` and its channels are in `listen/listen-ipc.ts`.
- `presets/` owns the analysis presets: the five defaults as constants (`default-presets.ts`, with the WhisperAPP profile each selects), the user's appended text (`db/repositories/preset.ts`, table `preset_append_overrides`), the chosen preset (`presets.ts` `selected`/`select`, in the `whisper-settings` store; a saved id that is not one of the five reads as Meetings) and the `listen:presets-updated` notice. Nothing reads `prompt_presets` any more.
- `auth/` owns the signed-in user: `auth.currentUser()` returns a `CurrentUser` (`auth/current-user.ts`, signed out or signed in with WhisperAPP's profile), and `userIdOf` gives its uid or `null`. The `auth-session` store keeps only the session id; the profile is fetched from WhisperAPP at each start. Windows get the user as `UserState` (`auth/user-state.ts`), whose `plan` is the profile parsed once by `src/shared/plan.ts` (`planOf`); an answer's `X-RateLimit-*` headers reach the windows as `quota:update` through `responseQuotaOf`. No window reads the raw profile quotas. Auth, deep-link, session-repository and users-repository logs carry no uid, email, name or full session id; where a log needs one (auth, presets), it logs `shortId` (`logger/short-id.ts`), its first eight characters.
- `index.ts` is the composition root: it builds every service with its dependencies passed in, then calls `registerIpc` (`register-ipc.ts`) once. Wire a new service there; a feature does not import another feature's singleton.
- Only `window/window-manager.ts` creates or touches a `BrowserWindow`. Each window's page, parent and options are one entry in `window-catalog.ts`; `window-layout.ts` holds the pure position math (tested in `tests/unit/window/window-layout.test.ts`) and `window-animator.ts` the animations. Everyone else goes through the `windows` object: `windows.send` to one window, `windows.broadcast` to all.
- `shortcuts/` registers the keybinds of `src/shared/keybinds.ts` as global shortcuts. It registers again at start, on a header state change and each time Show / Hide toggles the windows: all of them if the header is visible then, only Show / Hide if it is hidden. A macOS app-hide does not register again. Add or change a keybind in that file only; the windows draw their key caps from it too.
- Every call to WhisperAPP goes through `whisper-app/whisper-app-fetch.ts`, which adds `X-App-Version` and `X-OS-Version`. Build a new WhisperAPP client on the `fetch` it wraps, not on bare `fetch`.

## IPC

- The channel list and payload schemas live in `src/shared/ipc.ts`: `invoke` (renderer asks, main answers), `send` (renderer tells main) and `event` (main tells a window, through `ipc/send-event.ts`). A channel is named `feature:kebab-action`, which `tests/unit/ipc/channel-names.test.ts` enforces.
- Each feature's `*-ipc.ts` returns `registerHandlers({ ... } satisfies Partial<IpcHandlers>)` from `ipc/typed-ipc.ts`, one entry per channel taking the parsed payload. An invoke payload that fails its schema throws to the caller; a send payload is logged and dropped. `register-ipc.ts` spreads every feature's map and checks it with `satisfies IpcHandlers`, so a channel without a handler fails the typecheck.
- A new channel: add it to `src/shared/ipc.ts`, add its handler to the feature's map, then run `pnpm generate:preload` and commit `src/preload/channel-api.generated.ts` (a test fails when it is stale). The preload method is `window.api.<feature>.<camelCase action>`. A new event channel needs only the list and a `useIpcEvent` in the window that listens; main sends it with `windows.send` or `windows.broadcast`.
- Renamed channels: `scripts/codemods/ipc-channels.js` holds the old-to-new table. Rerun it after a rebase brings in an old name; a second run prints "already applied".

## Database

- `db/database.ts` `openDatabase({ path })` opens `userData/whisper.db` (or `":memory:"`) and returns the `better-sqlite3` database; `index.ts` opens it once and hands it to `createRepositories`. Every connection runs with `foreign_keys = ON`. Tests open their own `":memory:"` database each, never a shared one.
- `db/conversations.ts` owns every conversation (see `GLOSSARY.md`): `record` writes transcript lines, ask turns, insights and the summary; `of(sessionId)` reads them back; `forUser(uid)` lists, pages, searches, counts, renames and removes only that user's, logging and refusing another user's. Removing one deletes its rows in every table in one transaction. `db/repositories/` holds sessions, users and presets. `createRepositories` returns both under `conversations`, `session`, `user` and `preset`. Its `session.deleteWithRelatedData` and its `ask`, `stt` and `summary` keys exist only for `webStack/desktop-data.ts`; they go when it reads `conversations`.
- Migration `003-delete-orphaned-conversation-rows.ts` deletes, once, the conversation rows whose session is gone (older builds left a conversation's insights behind when it was deleted). After that, removing a conversation (`forUser(uid).remove`) is the only thing that deletes its rows; rows an older build leaves after a downgrade stay, as a migration never runs twice.
- A schema change is a new file in `db/migrations/`, appended to the list in `migrations.ts`; never edit one that has shipped. A migration's version is its place in the list, kept in `PRAGMA user_version`; all pending ones run in one transaction with foreign keys off, which is rolled back if any step throws or leaves a dangling reference. `001-baseline.ts` brings every released database (and an empty one) to the same schema, by adding what is missing.
- Before migrating an existing file, `openDatabase` copies it to `whisper.db.backup-v<old version>` and keeps only that newest copy. If the copy fails, it throws `BackupError` and migrates nothing (`index.ts` asks the user to free disk space and quits).
- A file a newer build migrated (user_version above this build's) opens without migrating or writing while every table and column this build's migrations create is still there and no known table has a new `NOT NULL` column without a default, and is refused with `NewerDatabaseError` otherwise (`index.ts` then asks the user to update and quits). Why: `docs/adr/desktop-database-migrations.md`.
- `tests/fixtures/db/` holds each release's database and a 0.2.4 dev build's (before `session_insights` and preset overrides existed), and the last release's start-up database code (`release-client/`), all built by `scripts/build-db-fixtures.js`; `tests/unit/db/database.test.ts` migrates every one, then starts the last release on it. Rerun the script when a release changes the database code.

## Recovery and updates

- Crash recovery: a listen session without an end time is stranded. `listen-service.ts` (`bootstrapRecovery`, run at the end of startup in `index.ts`) finds the latest one with transcripts and shows the `recoveryToast` window; the user's choice comes back through `recovery:handle-action`. A resume that gets no lease leaves the session stranded, so the toast can try again.
- Quit: `before-quit` in `index.ts` stops audio capture, which ends capture and the lease and saves the last words (the session stays open, so the next start offers it); quit waits at most 5 seconds in total for that and for a Done still in progress, which writes its summary and then ends the session (a Done cut off leaves its session open, so the next start offers it); then it closes the database. New shutdown work belongs in that path.
- Auto-update (`auto-update.ts`, `auto-update-ipc.ts`) checks once at startup and broadcasts what happens. Whisper needs macOS 13; the update feed's `minimumSystemVersion` is Darwin `22.0.0`, so an older Mac is never offered an update (see `docs/agents/release.md`).

## Permissions

`permissions/permission-service.ts` reads microphone and screen access (and opens the settings pane) on macOS only. On Windows and Linux it returns fixed values. Check the `platform === "darwin"` branch when you change it. System audio on macOS comes from the native `SystemAudioDump` binary started by `listen/stt/system-audio-dump.ts`; `listen/audio-sources.ts` answers `getDisplayMedia` for Windows loopback.

## Web stack

`webStack/` serves the dashboard (`whisper_web/out`) and its Hono API on `127.0.0.1` with a random port, one origin for pages and `/api`. `start-dashboard.ts` starts it and returns the URL (`registerWindowIpc` hands it to windows); it quits the app when the dashboard build is missing. Routes are in `webStack/routes/`, each reading the current user from `auth`. The renderer's `window.api` and the dashboard never share a transport: change one without assuming the other.

## Listen

Live transcription (leases, the two Soniox streams, reconnects, timing) is `listen/stt/`. Before changing it, or anything that starts or ends a lease, read `listen/stt/CLAUDE.md`.

The Listen session is a state machine: `listen/listen-session.ts` (`step`) is pure and says, for each event, the next state and the effects; `listen-service.ts` runs those effects and turns their results into the next events. Add a behaviour as a transition there first, and keep `tests/unit/listen/listen-session.test.ts` (a depth-9 walk of every event order against the chart's rules) green. The session summary has one writer, `listen/summary/session-summary.ts`.
