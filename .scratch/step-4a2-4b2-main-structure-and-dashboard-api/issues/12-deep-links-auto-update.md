# 12: Deep links and auto-update in their own modules

**What to build:** deep links and auto-update leave `index.ts` for their own modules, and work as today. The update notice shows the real version, date and name of the downloaded update. Follows [the spec](../spec.md), "Startup, deep links, auto-update".

**Blocked by:** 04

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Moves working code into its own file, plus one small fix with a test.

- [x] `deepLinks` owns protocol registration, the custom URL handler, the sign-in callback (through `auth`'s sign-in) and the personalize link
- [x] `autoUpdate` owns electron-updater
- [x] `update-downloaded` sends the version, date and name from the one info object electron-updater passes. A test with a fake updater fails on today's code first
- [x] `entry.ts` still takes the single-instance lock before anything else loads; the single-instance test passes (`entry.ts` untouched; `tests/unit/main/singleInstance.test.ts` passes; the Electron suite runs in ticket 14)
- [x] `index.ts` only calls the two modules for these jobs
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments (`pnpm lint` not run: no ESLint config until the oxlint effort)
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- `src/main/deepLinks.ts`: `setupDeepLinks({ app, windows, platform, argv, execPath, defaultApp })` registers `whisper://` (including the Windows dev registry entry), listens for `second-instance` and `open-url`, and returns `{ start({ auth, dashboardUrl }) }`. The dashboard address is passed in at `start`, not read from an env var (ticket 10 deletes them). A link that comes before `start` (open-url, a Windows launch link, a second instance during startup) is kept and handled on `start`: ticket 04's behaviour. `start` takes `auth: Pick<Auth, 'completeSignIn'>`. The sign-in callback, personalize link (`<dashboardUrl>/settings`) and navigation to `<dashboardUrl>/<action>` are as before.
- `src/main/autoUpdate.ts`: `startAutoUpdate({ updater, windows, currentVersion, releaseUrl, isDevelopment })`, with `updater` a small `Updater` type that electron-updater's `autoUpdater` satisfies.
- The fix: `update-downloaded` now sends `info.version`, `info.releaseDate`, `info.releaseName`. Before, a second listener (`initAutoUpdater`) also sent three `undefined`s, so windows got two notices. Seen failing first: the test failed with the old `undefined`s before the fix.
- Small behaviour changes from merging the two listener sets: `app:update-available` is sent once (with `releaseUrl`), where it was sent twice; the second `checkForUpdates()` is gone (`checkForUpdatesAndNotify()` already checks); in production `downloadUpdate()` still runs after `update-available`; a failing check or download is logged instead of an unhandled rejection. I removed the "all three are undefined" comment in `shared/ipc.ts`.
- `index.ts` now only calls `setupDeepLinks` (at import, as before), `deepLinks.start` after the dashboard starts, and `startAutoUpdate` on ready. The module-level `auth` and `dashboardUrl` variables are gone. Note for ticket 05: the composition root keeps these as locals inside the ready handler. If startup fails before the dashboard starts, queued links stay unhandled (before, they were re-queued and never handled either).
- Tests: `tests/unit/main/autoUpdate.test.ts` (6, fake updater on a real EventEmitter), `tests/unit/main/deepLinks.test.ts` (11, fake app and auth, `windowsRecorder`). No test deleted.
- Results: `pnpm type-check` passes; `pnpm test`: 39 files, 432 tests pass (was 37 / 415: +17 in 2 files). `pnpm lint` not run: no ESLint config until the oxlint effort. No disable comment added. Electron suite not run (ticket 14 runs it).

