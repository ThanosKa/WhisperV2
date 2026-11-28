# 05: Settings and shortcuts as factories, the first composition root

**What to build:** `settingsService` and `shortcutsService` are built by factories in one composition root, and each registers its own IPC channels. The `previousResponse` and `nextResponse` keys are free for other apps again. This ticket sets the pattern that tickets 06-08 and 13 follow. Follows [the spec](../spec.md), "Services and the composition root", "IPC" and "Kept bugs fixed in their features".

**Blocked by:** 04

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Sets the factory, composition-root and per-feature IPC pattern that every later feature copies.

- [x] `createSettingsService` and `createShortcutsService` each take one object of dependencies and return the service's public methods. Neither imports another service, `auth`, `windowManager` or a module-level singleton; values from `electron-store` or `config.json` arrive as dependencies
- [x] Dependency types are derived from what they stand for (`Pick`, `ReturnType`), not written as new interfaces
- [x] The composition root builds them in dependency order, after the single-instance lock and the env parse. It is the only file that knows every service
- [x] Each feature has an `ipc` module (`registerSettingsIpc({ settingsService })`) that registers its channels through the typed helper; those channels leave `featureBridge` and `windowBridge`. Payload parsing, the rejection on a failed parse and `window.api` are unchanged (the preload test passes)
- [x] `previousResponse` and `nextResponse` are no longer registered, shown first by a failing test. Their stored keys and the shortcut settings window stay as they are if removing them would change that window
- [x] The six screenshots run once to decide the point above; the result is recorded in this ticket's comments (runs in ticket 14; decided from the code, see the comments)
- [x] The `settingsService` test is rewritten at seam 2 (real repositories on `:memory:`, the `windows` recorder). The `bridges.test` checks for these channels move to the per-feature `ipc` tests
- [x] Counts recorded against the start (main 269), with each deleted test named
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

**The pattern (tickets 06, 07, 08 and 13 copy it)**

- A service is `createXService(dependencies)`: one object in, the service's public methods out, with `type XService = ReturnType<typeof createXService>` as the one type callers, the IPC list and other dependencies use. It imports no other service, no `auth`, no `windowManager` and no singleton; it may `import type` them to derive its dependency types.
- Dependency types are derived: `src/main/settings/settingsService.ts` takes `{ store: Pick<Store<Record<string, unknown>>, 'get' | 'set'>, repository: ReturnType<typeof createSettingsRepository>, currentUser: Auth['currentUser'], windows: Pick<Windows, 'send' | 'isOpen' | 'isVisible'> }`; `src/main/shortcuts/shortcutsService.ts` takes `{ globalShortcut: Pick<GlobalShortcut, 'register' | 'unregisterAll'>, windows: Pick<Windows, ...>, ask: Pick<typeof askService, 'toggleAskButton'> }`.
- Each feature has `xIpc.ts` with `registerXIpc({ xService })`, which registers the feature's channels through `handle`/`on` from `ipc/typedIpc` (so the zod parse and the rejection stay as before). `src/main/settings/settingsIpc.ts` owns `settings:get-auto-update`, `settings:set-auto-update`, `settings:get-app-version`, `settings:open-db-path`; `src/main/shortcuts/shortcutsIpc.ts` owns `settings:getCurrentShortcuts`, `shortcut:toggleAllWindowsVisibility`. An `ipc` module may import `electron` (`app`, `shell`): it is the adapter.
- The composition root is in `index.ts`'s `whenReady`, after the database opens and `auth` starts (so after `entry.ts`'s lock and the env parse): `createRepositories({ db })` -> `createSettingsService` -> `provideLiveSettings` -> `createShortcutsService` -> `registerSettingsIpc`, `registerShortcutsIpc`, `featureBridge.initialize({ auth, settingsService })`, `windowBridge.initialize()` -> `listenService.initialize()` -> `startDashboard({ auth, repositories, settingsService })` -> `createWindows({ shortcuts: shortcutsService })`. The `activate` handler moved inside, after the first `createWindows`, since it needs `shortcutsService` (if startup fails, `activate` no longer opens windows over a broken start).
- `src/main/db/createRepositories.ts` (`createRepositories({ db })`, `type Repositories`) is the permanent builder; `liveRepositories.ts` now only caches it. The composition root and the web stack use `createRepositories`; `liveRepositories` is left only for ask, listen, summary and `liveAuth`.
- Tests build a service at seam 2: real repositories on `:memory:`, real electron-store in a temp folder (`vi.importActual`), the `windows` recorder, and a stand-in of the same type only for what cannot run (`globalShortcut`, Ask). `tests/support/fromRenderer.ts` (`fromRenderer`, `channelsRegisteredWith`) drives what was registered on the `ipcMain` stand-in; use it in each feature's `ipc` test.

**Stop-gaps for the next tickets**

- `src/main/settings/liveSettings.ts` (`provideLiveSettings`, `liveSettings()`): Listen (`getSettings`) and its summary (`getPresets`) are still singletons, so the composition root hands them its one `settingsService` here. Tickets 07-08 pass `settingsService` into their factories and delete the file. Tests that run Listen call `provideLiveSettings(createSettingsService(...))` (see `listenSession.test.ts`; load those modules after the env stub, since the logger parses `env`).
- `windowManager` keeps the `shortcuts` passed to `createWindows` in module state (it re-registers on the header's `dom-ready` and on each header state change). Ticket 13 can fold that into the windows' own dependencies.
- `featureBridge.initialize` now takes `settingsService` for the three Listen preset channels; ticket 07/08 moves them to Listen's `ipc` module.
- `liveAuth.ts` and `liveRepositories.ts` stay: ask, listen, stt, summary and `llmClient` still use them. Nothing in settings or shortcuts does.
- `shared/ipc.ts` now types the settings and shortcuts results from `SettingsService[...]` / `ShortcutsService[...]` (still an `import type` from main, which ticket 13 removes).

**Behaviour**

- `previousResponse` and `nextResponse` are no longer registered, so Cmd+[ and Cmd+] are free. Shown first by a failing test on today's singleton (`globalShortcut.register` received 12 keys, including `CommandOrControl+[`), then green on the factory (`registers the app shortcuts, and leaves Cmd+[ and Cmd+] to other apps`).
- The screenshots were not run (rule: they open windows; ticket 14 runs them). Decided from the code instead: no window shows those two keys. The header (`MainHeader.js`) and Settings (`SettingsView.js`, `getMainShortcuts`) read only `toggleVisibility` and `nextStep` from `settings:getCurrentShortcuts`; the stored `keybinds` default in settingsService is read by nothing; there is no shortcut settings window (`openShortcutSettingsWindow` has no preload method). So both keys were removed from the keybinds and from the settings defaults, and the `header` and `settings` screenshots should not change. Ticket 14 confirms.
- Deleted as dead: the monitor-switching shortcuts behind `ALLOW_MONITOR_SWITCHING = false` (the only use of `screen` in shortcuts). `registerShortcuts(true)` became the private `registerToggleVisibilityOnly`; `registerShortcuts`, `loadKeybinds` and `toggleAllWindowsVisibility` are now synchronous (the IPC results are the same once awaited). `setAutoUpdateSetting` takes `{ isEnabled }`.
- The settings electron-store is now opened in `whenReady` instead of when the module first loaded. Same file name and defaults.

**Tests** (`pnpm type-check` passes; `pnpm build:app` passes)

- Start of the spec: main 269. Start of this ticket: main 28 files / 353, whole repo 37 / 415. After: main 31 files / 374, whole repo 40 / 436 (dashboard 9 / 62, unchanged).
- `tests/unit/settings/settingsService.test.ts` rewritten (6 -> 10). The six old tests are deleted, each covered by a new one: `merges defaults with stored values for authenticated user` (-> keeps what a user saves, after a restart), `returns defaults when store throws` (-> defaults when the stored settings are not an object), `writes merged settings for user key` (-> a save merges / users kept apart), `returns success indicator`, `tells the Settings window and a visible Listen window, once the debounce ends` (-> once per burst), `skips a hidden Listen window`. New: presets per user, auto-update per user, the preset notice.
- New: `tests/unit/settings/settingsIpc.test.ts` (4), `tests/unit/shortcuts/shortcutsService.test.ts` (7), `tests/unit/shortcuts/shortcutsIpc.test.ts` (4), `windowManager.test` +1 (shortcuts registered again on a header state change).
- `bridges.test`: +1 (the bridges leave the settings and shortcuts channels to their features); its two "every channel" tests now register the bridges plus both feature `ipc` modules, as startup does.
- `pnpm lint` was not run: ESLint finds no config file until the oxlint effort (as in tickets 01-04). No disable comment and no rule added. The Electron/Playwright suite and the six screenshots were not run (ticket 14).

- Merged the `step-4a2-4b2` tip (tickets 10, 11, 12). Conflicts in `index.ts` (imports; the composition-root block with ticket 12's `windowBridge.initialize({ dashboardUrl })` and `const dashboardUrl`; ticket 12 deleted the deep-link handlers, and the top-level `activate` stays inside `whenReady` as above) and `bridges.test` (kept the derived bridge types, with `dashboardUrl: () => null`). After `pnpm install`: `pnpm type-check` and `pnpm build:app` pass; `pnpm test`: 43 files, 453 tests pass (main 33 / 390).

- Ticket 14 run (2026-11-28): the six screenshots pass against the step-3 baseline in dev and packaged, with no change to `header` or `settings`. So removing Cmd+[ and Cmd+] changed no window, as decided from the code.
