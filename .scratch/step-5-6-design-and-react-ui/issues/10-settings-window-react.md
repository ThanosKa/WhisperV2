# 10: The settings window in React

**What to build:** the settings window (account, presets, shortcuts, options) is React, with the same look and behaviour. Follows [the spec](../spec.md) and ticket 06's patterns.

**Blocked by:** 09

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Larger, but by now three windows show the patterns. If shortcut editing or presets need a pattern ticket 06 did not set, stop and switch to Opus.

- [ ] The window has its own folder and entry; `windowManager` points it at the React entry
- [ ] It uses `window.api.<feature>` and `useIpcEvent` only, values only from the theme file, spacing on Tailwind's scale; shared pieces go to the shared folder
- [ ] Account, presets, shortcut editing and every option work as today, including the hover show and hide from the header
- [ ] Its Lit code and its view-named preload group (when no Lit code uses it) are deleted
- [ ] Its screenshot passes at today's tolerance with no re-baseline, and the settings smoke test passes
- [ ] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

Done on branch `ticket-10-settings-window`. Electron suite not run (ticket 16).

- Checks: `pnpm type-check` passes; `pnpm test`: 52 files, 624 tests pass (after merging the step-5-6 tip with ticket 07) (new: `tests/unit/renderer/settingsState.test.ts`, 9 tests, written test-first; the preload test lists the `settings` group); `pnpm run build:all` builds (`out/renderer/settings/index.html`). `pnpm lint` skipped.
- Window: `src/renderer/settings/` (`index.html`, `main.tsx`, `settings.css`, `settings.tsx`, `settings-state.ts`). The account label and the shortcut keys are pure functions in `settings-state.ts`; `settings.tsx` is the view. Deleted: `SettingsView.js`, `settings-view.css.js`, the unused `lens2.svg`, the `settings-view` case and import in `WhisperApp.js`, and the whole `settingsView` preload group (with `listenToPayload`, used only by it). Preload now has `window.api.settings.{cancelHide,hide,getAppVersion,checkForUpdates,installUpdate,getContentProtectionStatus,toggleContentProtection,getCurrentShortcuts,getDisplays,moveToDisplay,moveWindowStep,openPersonalizePage,openDbPath,showPermissionOnboarding,signOut}`; user, sign-in and quit use `window.api.common`; events use `useIpcEvent`. `isView` in `tests/e2e/fixtures.ts` knows `settings`; `windowPages.ts` and `electron.vite.config.mjs` point at the React entry.
- Same CSS values as the Lit file (glass `black-a80`, `white-a40` border, blur 12px, `shadow-card` blur layer, 240px wide, 12px padding, 6px scrollbar, switch 32x16, key chips 16px high on content-box, buttons, monitor list, logout dots). Text strings unchanged, so `Account: <email>` (exact) and the role/name locators keep working; the `settings.png` name is unchanged.
- The container is as high as its content and scrolls past `max(300px, window height)`, as the Lit `maxHeight` did (the Lit host had `height: 100%` of an auto-height parent, so it never filled the window). `#root` keeps `contain: layout style paint`, which clips the blurred shadow layer as the Lit `whisper-app` host did.

### Dead in the Lit window (proved from `SettingsView.js`; not ported)
- Shortcut editing and presets: the render has no editor and no preset list. `openShortcutEditor` is never called and `openShortcutSettingsWindow` was never in preload; `onPresetsUpdated` was never registered. The "presets" block is the monitor list, ported. The window shows two read-only shortcuts (Show / Hide, Ask Anything).
- Auto-update toggle: its markup is commented out. `handleToggleAutoUpdate`, `loadAutoUpdateSetting`, `autoUpdateEnabled`, `autoUpdateLoading` are read nowhere in `render()`; `settings:get-auto-update` only reads. `getAutoUpdate`/`setAutoUpdate` are gone from preload (main handlers stay).
- Update state: only `updateReady` reaches `render()`. `updateAvailable`, `isDownloading`, `updateVersion`, `releaseUrl`, `isWindows`, `handleDownloadUpdate` and the `app:update-error` listener (it only set `updateAvailable`) are never rendered, so the error event is no longer listened to. `available` and `not-available` set `updateReady` false, `downloaded` true, as before.
- The `settings-updated` listener stored `this.settings`, read nowhere. `wasJustDragged` in the login handler was never set. `updateScrollHeight` and the resize handler only set the max height described above. Lit CSS for `.danger`, `.preset-toggle`, `.preset-count`, `.preset-item-plain`, `.no-presets-message`, `.hidden`, `.bottom-buttons`, `.cmd-key` and `body.has-glass` matches nothing rendered.

### Decisions for the owner to review
- The renderer's `console.log/error` lines were dropped (lint rule). Failed calls are swallowed (`.catch(() => undefined)`) where Lit logged; main logs its own failures. The alert on a failed update install is kept.
- `checkForUpdates` runs at mount, not after 100 ms (listeners already exist since `mountWindow` flushes the first render). In `pnpm dev`, StrictMode runs the effect twice, so the check runs twice there only.
- A user-state event still shows "Loading..." while the window reloads its data, as Lit did.
- The monitor row's transparent border is `border-white-a0` (there is no `transparent` token); same look.
- Not run: the `settings.png` screenshot comparison and the settings smoke test (ticket 16).
