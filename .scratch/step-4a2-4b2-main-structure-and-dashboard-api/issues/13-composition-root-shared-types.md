# 13: The final composition root, bridges deleted, `shared` independent

**What to build:** `index.ts` is only the composition root and the app lifecycle. Every IPC channel is registered by its own feature, `featureBridge` and `windowBridge` are gone, and `src/shared/` imports nothing from main. No import cycle is left. Follows [the spec](../spec.md), "IPC" and "Startup, deep links, auto-update".

**Blocked by:** 06, 08, 09, 12

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Sets the final startup order, which only the end-of-spec run can catch if wrong, and moves the IPC types into `shared` as new schemas.

- [x] `index.ts` holds the composition root and the lifecycle (ready, activate, quit). The web stack, deep links and auto-update each live in their own module
- [x] Every remaining channel (permissions, auth, windows and the rest) is registered by its feature's `ipc` module. `featureBridge` and `windowBridge` are deleted; `bridges.test` goes with them, its checks already in the per-feature `ipc` tests
- [x] Each `result` and event payload type the IPC list needs (`AskState`, `StrandedSessionInfo`, the permission results, and the rest) is defined in `shared` as a zod schema or a type, and main implements it. `shared` imports nothing from main; preload still imports it for types only
- [x] Every dynamic `import()` and `require` that existed only to dodge a cycle is deleted. A cycle check of main finds none; the result is recorded in this ticket's comments
- [x] `window.api` is unchanged; the preload test passes
- [x] The order in which the composition root builds things is recorded in this ticket's comments
- [x] `pnpm build` passes
- [x] Counts recorded against the start (main 269, dashboard 62), with each deleted test named
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

**What changed**

- `src/main/index.ts` is the composition root and the lifecycle only (ready, activate, quit). What it still held went to its own module:
  - `startDashboard` -> `src/main/webStack/startDashboard.ts` (`startDashboard({ auth, repositories, settingsService })`). Behaviour unchanged: the static folder, quit when the build is missing, `before-quit` closes the server. Deep links (`deepLinks.ts`) and auto-update (`autoUpdate.ts`) already had their modules (ticket 12).
  - `broadcastUserState` -> `src/main/auth/authIpc.ts`, which subscribes it to `auth` when it registers the auth channels.
  - The display-media handler and `systemAudioPath` -> `src/main/listen/audioSources.ts` (`handleDisplayMediaRequests({ session, desktopCapturer, windows })`, `systemAudioPath()`), moved unchanged.
- Every remaining channel is registered by its feature's `ipc` module, through `handle`/`on`, so the zod parse and the rejection are as before:
  - `src/main/appIpc.ts`: `registerAppIpc({ quit })` registers `quit-application` and `model:re-initialize-state`.
  - `src/main/auth/authIpc.ts`: `registerAuthIpc({ auth, windows })` registers `get-current-user`, `start-webapp-auth`, `reset-auth-state`, `sign-out`, the `auth-started` send (one window starting sign-in tells every window), and the `user-state-changed` notice.
  - `src/main/permissions/permissionsIpc.ts`: `registerPermissionsIpc({ permissionService })` registers the three permission channels. `permissionService` stays the module it was, since it was not in the spec's factory list. The root passes it in.
  - `src/main/autoUpdateIpc.ts`: `registerAutoUpdateIpc({ updater, windows, isDevelopment })` registers `app:check-for-updates` and `app:install-update`. It takes `autoUpdater` and the development flag as dependencies instead of importing them. `Updater` gained `quitAndInstall`.
  - `src/main/window/windowIpc.ts`: `registerWindowIpc({ dashboardUrl })` registers the 15 invoke and 11 send channels `windowBridge` had. It takes the dashboard's address as a value instead of ticket 10's getter, because the root now registers the channels after the dashboard starts.
  - `src/main/registerIpc.ts`: `registerIpc(...)` calls all nine `registerXIpc`. Its argument type is the intersection of theirs (`Parameters<typeof registerXIpc>[0] & ...`). The root calls it once, so a test can check what startup registers.
- Deleted: `src/main/bridge/featureBridge.ts`, `src/main/bridge/windowBridge.ts` (the folder is gone), `tests/unit/ipc/bridges.test.ts`.
- `shared` imports nothing from main.
  - New `src/shared/ipcTypes.ts` holds every result and payload type the list needs, and main implements them: `Outcome` (moved from `ipc.ts`), `UserState`, `SignInStart`, `MediaAccessStatus`, `SystemPermissions`, `PermissionResult`, `KEYBIND_ACTIONS`/`KeybindAction`/`Keybinds`, `ScreenshotData`, `AskState`, `StrandedSessionInfoSchema`/`StrandedSessionInfo`, `ListenResult` (was Listen's `HandlerResult`), `RectangleSchema`/`Rectangle`, `DisplayList`.
  - New `src/shared/preset.ts` holds `PresetRowSchema` and `ResolvedPresetSchema`, moved from the preset repository, which still parses its rows with them.
  - `ipc.ts` types every result from these types. The `Returns<Service[...]>` helper is gone.
  - Main implements them by annotation: `toUserState(): UserState`, `startSignIn(): Promise<SignInStart>`, the settings results, `closeAskWindow(): Promise<{ success: true }>`, `toggleAskButton(): Promise<void>`, and the window results (`Outcome` for `setWindowVisibility`, `moveToDisplay` and `forceShowPermissionOnboarding`; `DisplayList` for `listDisplays`). The typed `handle` also checks each handler's return against the list.
  - Some types are narrower than before, with the same values at runtime. The four window results were inferred as `{ success: boolean; error?: ... }` and `closeAskWindow` as `{ success: boolean }`; they now use the `success` literal. `openSystemPreferences` takes `string`, which the schema already parsed it as.
- The last type-level cycles are gone. `windowManager` imported the types of `ShortcutsService` and `AskService` for `createWindows`, while both services import `Windows`. `createWindows` now names the two calls it makes back (`{ shortcuts: { registerShortcuts: () => void }; ask: { closeIfEmpty: () => void } }`), with a comment saying why. The module state that holds them (ticket 05's note) stays: removing it would make `windowManager` a factory, which is a bigger change than this ticket.
- `preload.ts` is not touched. `window.api` is the same object, still typed from the list (`import type`), and `preload.test` passes unchanged.

**Dynamic imports and the cycle check**

- No dynamic `import()` or `require` was left that dodged a cycle, so there was nothing to delete. The two that remain are on purpose: `entry.ts`'s `import('./')` (the app loads only after the single-instance lock) and `screenCapture.ts`'s `import('sharp')` (an optional dependency).
- `pnpm dlx madge@8.0.0 --circular --extensions ts --ts-config tsconfig.json src/main src/shared src/preload`, which counts type imports too:
  - Before (tip 80778c2): `Processed 57 files`, `Found 12 circular dependencies!`. Every one ran through `shared/ipc.ts`'s `import type` from main, plus `askService > screenCapture > windowManager` (types only).
  - After: `Processed 65 files (1 warning)`, `No circular dependency found!`. The warning is `dotenv/config`, an npm module that madge skips.
- The same command with `skipTypeImports` for ts and es6 (set in a `.madgerc` in a scratch folder) checks only runtime imports. It found no cycle before (ticket 03 and the factories had already ended them) and none after.

**Startup order** (what the composition root builds, in order; ticket 14 checks it)

1. `entry.ts`: the app name, the single-instance lock, then `index.ts` loads.
2. At import: `dotenv/config`, the `env` parse, `setupDeepLinks` (protocol registration, the `second-instance` and `open-url` listeners). Links wait until step 17.
3. `whenReady`: `startAutoUpdate` (one check).
4. `handleDisplayMediaRequests` (the loopback audio handler).
5. `databaseInitializer.initialize()`.
6. `createRepositories`.
7. `startAuth`, which waits for WhisperAPP to check the stored session.
8. `createLlmClient`.
9. `createSettingsService` (opens the `whisper-settings` store).
10. `createSttService` and `createSummaryService`, then `createListenService` (kept for `before-quit`).
11. `createAskService`, with Listen as its history.
12. `createShortcutsService`.
13. `startDashboard`, which waits for the server. Without the dashboard build it returns `null` and calls `app.quit()`.
14. `registerIpc`: app, auth (the user notice is subscribed here), permissions, auto-update, settings, shortcuts, Ask, Listen, windows.
15. `createWindows`.
16. The `activate` handler.
17. `deepLinks.start({ auth, dashboardUrl })`, which handles the links that waited.
18. `listen.bootstrapRecovery()`, not awaited.

- On `before-quit`: Listen stops its audio, the database closes, then `app.exit(0)`. The dashboard closes its server on its own `once('before-quit')`.
- Two changes from ticket 08's order, both before any window exists:
  - The dashboard now starts before the IPC registration; it used to start after.
  - `auth.subscribe` for the user notice moved from right after `startAuth` into `registerIpc`.
  - Nothing is missed: before step 14 no window is open, so no renderer can call a channel, and no sign-in can finish, because deep links wait for step 17.
  - If `startDashboard` throws, no channel is registered and no window opens. Before, the channels were registered but no window opened either, so the user sees the same error dialog.

**For ticket 14 to watch**

- The header's first calls (`get-current-user`, `check-system-permissions`, `settings:getCurrentShortcuts`) arrive after step 15. Every channel is registered at step 14.
- Sign-in from the browser link, and sign-out: the `user-state-changed` notice and the reload after sign-out now come from `authIpc`.
- `open-personalize-page` uses the address that step 14 received. With no dashboard it logs a warning and opens nothing, as in ticket 10.
- Installing an update: `registerAutoUpdateIpc` calls `autoUpdater.quitAndInstall(false, true)` as a method of the object passed in, as before.
- Windows only: the display-media handler moved to another file, but keeps its place in the order (right after `startAutoUpdate`).

**Tests**

- At the start of the spec: main 269, dashboard 62. At the start of this ticket (tip 80778c2): whole repo 40 files / 444 tests, main 30 / 381, dashboard 10 / 63. After: whole repo 45 / 463, main 35 / 400, dashboard 10 / 63 (unchanged). The first full run at the start had a file that failed to load (433 passed), as ticket 08 also saw. The rerun passed 444.
- Deleted: `tests/unit/ipc/bridges.test.ts` (7 tests). Each check, and what covers it now:
  - `leave the settings, shortcuts, Ask and Listen channels to their features`: no bridges are left. `registerIpc.test` checks that each channel is registered once, and each feature's `ipc` test lists its own channels.
  - `with the feature ipc modules, register a handler for every invoke channel in the list, and nothing else` -> `registerIpc.test`: `registers a handler for every invoke channel in the list, once, and nothing else`.
  - `... a listener for every send channel ...` -> `registerIpc.test`: `registers a listener for every send channel in the list, once, and nothing else`.
  - `pass the window height the Ask view asks for on to the window layout`, `pass a header drag on as the new position`, `pass the plan tooltip hover on`, `reject a malformed payload before it reaches the window layout` -> the same four tests in `tests/unit/window/windowIpc.test.ts`, on the real window manager with the Electron stand-in's windows.
- New:
  - `tests/unit/window/windowIpc.test.ts` (6): the channel lists, the four tests above, and the personalize page opened at the dashboard's address.
  - `tests/unit/auth/authIpc.test.ts` (5), on the real `auth` over `:memory:`: the channels; sign-in through the fake WhisperAPP, after which every window shows the user; sign-out, which tells every window, clears the dashboard's stored user and reloads the window; the `auth-started` broadcast; the reset no-op.
  - `tests/unit/permissions/permissionsIpc.test.ts` (5), on the real `permissionService`. On every platform: the channels, and a rejected section. On macOS: a missing screen permission, a refused microphone, the screen-recording pane. Only `systemPreferences` is faked; it was added to `tests/setup/electronMocks.ts`, with everything granted by default.
  - `tests/unit/main/autoUpdateIpc.test.ts` (5), with a fake updater: the channels, a check, a failed check, an install (every window destroyed, then `quitAndInstall(false, true)`), and development refusing both.
  - `tests/unit/main/appIpc.test.ts` (3).
  - `tests/unit/ipc/registerIpc.test.ts` (2), described above.
- Red first: each new test file failed on the missing module before the module was written. The moved checks then passed on the moved code.
- `pnpm type-check` passes.
- `pnpm build` passes: `build:all`, then electron-builder writes the signed universal `.app`, zip and dmg to `dist/`, which git ignores. Notarization is skipped by the config.
- `pnpm lint` was not run: ESLint finds no config file until the oxlint effort, as in tickets 01-12. No disable comment and no rule were added.
- The Electron/Playwright suite and the screenshots were not run, because they open windows. They run in ticket 14.
- Merged the `step-4a2-4b2` tip: already up to date at 80778c2, so no conflicts. After `pnpm install`: `pnpm type-check` passes; `pnpm test`: 45 files, 463 tests pass.

- Ticket 14 run (2026-11-28): the startup order above was checked by the full Electron suite: 14 of 14 pass in dev and on the packaged build, with every window opening and Ask, Listen and the restart test working. No change to the order needed.
