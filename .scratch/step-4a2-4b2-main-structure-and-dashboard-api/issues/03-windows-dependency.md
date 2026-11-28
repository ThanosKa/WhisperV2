# 03: The `windows` dependency, without `internalBridge`

**What to build:** only `windowManager` touches windows. Services talk to the UI through a small `windows` object, `internalBridge` is gone, and quitting during a window fade-out no longer throws `Object has been destroyed`. Follows [the spec](../spec.md), "Windows".

**Blocked by:** 02

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). New structure every later ticket builds on, and two timing bugs that need a failing test first.

- [x] `windowManager` is the only module that imports `BrowserWindow` or reads `windowPool`; the layout and movement managers are its private helpers
- [x] The `windows` object has `send({ window, channel, args })`, typed by the IPC list's events, plus the show, hide, move and resize requests that services and shortcuts make today through `internalBridge` or `windowPool`
- [x] A send to a closed or destroyed window is dropped and logged at debug level
- [x] Test support has a `windows` recorder that keeps every request it receives, for the seam-2 tests
- [x] `internalBridge` is deleted; no window request travels as a string event
- [x] Each of the two `Object has been destroyed` errors is reproduced by a test that fails on today's code (with the Electron stand-in), then fixed
- [x] The `screenshotWindow` test is rewritten at seam 2, with no `vi.mock` of the module under test
- [x] Until their factory tickets (05-08), the singleton services take the `windows` object from the window module; those tickets turn it into a passed dependency
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- `windows` lives in `src/main/window/windowManager.ts` (`export const windows`, `type Windows = typeof windows`, `type WindowName`). Methods: `send`, `broadcast`, `openWindowNames`, `isOpen`, `isVisible`, `setVisibility`, `toggleAllVisibility`, `moveStep`, `moveToEdge`, `moveToDisplay`, `appDisplayId`, `focus`, `focusApp`, `loadUrl`, `executeJavaScript`, `reload`, `setIgnoreMouseEvents`, `destroyAll`. A send to a closed or destroyed window is dropped with `log.debug` ('Dropped an event for a closed window'). `windowPool` is no longer exported; nothing outside `src/main/window/` imports `BrowserWindow`. `index.ts`, `authService`, both bridges and every service go through `windows`.
- `internalBridge` is deleted. Its handlers are now plain functions in windowManager; `reregister-shortcuts` is a direct `shortcutsService.registerShortcuts()` call, and `shortcutsService.initialize(windowPool)` is gone.
- The two bugs: `smoothMovementManager` no longer calls an animation's `onComplete` when the window was destroyed mid-animation (the fade-out's `win.hide()` and the height animation's `setResizable` threw). Both reproduced first in `tests/unit/window/windowManager.test.ts` on `tests/support/fakeElectronWindow.ts`, a stand-in that throws `Object has been destroyed` like Electron (commit "fix(window): ...", red before green).
- Test support: `tests/support/windowsRecorder.ts` (`createWindowsRecorder({ open, visible })`) keeps every request (`requests`), the events that reached an open window (`eventsTo`), and typed payloads per channel (`argsSentTo`, parsed with the new `eventArgSchemas` in `src/shared/ipc.ts`). `tests/support/fakeElectronWindow.ts` has `installFakeElectronWindows()` for tests that run the real windowManager. Until tickets 05-08, service tests plug the recorder in with `vi.mock('.../windowManager', () => ({ windows }))` and `const windows = await vi.hoisted(...)`.
- `screenshotWindow.test.ts` is deleted; its two tests are rewritten in `windowManager.test.ts` through `createWindows` and `showScreenshotWindow`, without reading the pool. `bridges.test` now checks the real window effect (Ask height, header position, plan window shown) instead of bus events.
- Behaviour changes, none visible in normal use: (1) `handleListenRequest` no longer throws when the header or Listen window is missing (the send is dropped); (2) settings notices target `['settings', 'listen']`: the old list also named a `main` window that never existed; (3) the dev-only recovery-toast DevTools code in `index.ts` was dead (the window is never open at that point) and is deleted; (4) a duplicate set of bus listeners on a second `createWindows()` (macOS `activate`) can no longer happen.
- Kept for later tickets: `authService` now imports `windows` (ticket 04 moves the broadcast to the startup file); the windowManager import cycle (windowManager imports askService and shortcutsService) stays until the factory tickets. The `update-downloaded` kept bug is untouched (ticket 12).
- Results: `pnpm type-check` passes; `pnpm test`: 34 files, 356 tests pass (was 34 / 347: windowManager.test 9 replace screenshotWindow's 2, settingsService +2). `pnpm lint` not run: no ESLint config until the oxlint effort. Electron suite not run.
- Merged the `step-4a2-4b2` tip (ticket 09, Hono web stack). One conflict, in `index.ts` (imports and the two deep-link navigations): kept `windows.focus` / `windows.loadUrl` with ticket 09's `dashboardUrl`. After `pnpm install`: `pnpm type-check` passes; `pnpm test`: 36 files, 404 tests pass.
