# 11: The header window in React, with its three states

**What to build:** the header window is React, with its three states (main header, sign-in, permission setup) as components and the state picked by a small `kind` union. Same look and behaviour. Follows [the spec](../spec.md), "Header", and ticket 06's patterns.

**Blocked by:** 10

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). About 1,700 lines with three states, sign-in, permissions and window sizing.

- [x] One entry and folder; the three states are components, and the controller becomes a state on a `kind` union (`main` | `auth` | `permission`)
- [x] Listen, Ask, settings and plan controls, sign-in, permission setup and the force-show-permission command work as today; window sizes and resize requests as today
- [x] It uses `window.api.<feature>` and `useIpcEvent` only, values only from the theme file, spacing on Tailwind's scale
- [x] Its Lit code and its view-named preload groups (when no Lit code uses them) are deleted
- [ ] The header screenshots (main, signed out, and permission if ticket 02 added it) pass at today's tolerance with no re-baseline; the smoke tests pass
- [x] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [x] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [x] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

Done on branch `ticket-11-header-window`. Electron suite not run (ticket 16).

- Checks, after merging the `step-5-6` tip (498c43d, already in) and `pnpm install`: `pnpm type-check` passes; `pnpm test`: 53 files, 675 tests pass (new: `tests/unit/renderer/headerState.test.ts`, 29 tests written test-first; one more windowManager test; the preload test lists the new groups). Once, a full run failed to load `settingsService.test.ts` (passed alone and in the next full run: a load flake, as ticket 06 saw). `pnpm run build:all` builds (`out/renderer/header/index.html`). `pnpm lint` skipped; no lint rule touched.
- Seams tested (as tickets 06-10): the window-to-page map (windowManager), preload's shape and calls, and the header's logic as pure functions: `header-state.ts` (the `kind` union `main | auth | permission`, which state a user state and permission check give, the window size of each), `main-header-state.ts` (Listen text and status, plan label, tooltip and pricing link, the STT quota and its countdown, the shortcut key caps), `permission-state.ts` (the two steps' button). No React component tests (spec).
- Window: `src/renderer/header/` (`index.html`, `main.tsx`, `header.css`, `header.tsx` = the controller, `main-header.tsx` with the drag handle, `auth-header.tsx` with the refresh button, `permission-setup.tsx`, `header-styles.ts`, the three state modules). `WINDOW_PAGES.header` is `react`; entry added to electron.vite.config.mjs; build.js builds only the content page now.
- Preload: `headerController`, `mainHeader`, `permissionHeader` and `common.onUserStateChanged/removeOnUserStateChanged` (only the Lit header used them) are deleted. New feature groups, object arguments: `header.{getPosition,moveTo,resize,notifyState}`, `auth.notifyStarted`, `permissions.{check,requestMicrophone,openSystemPreferences}`, `model.reInitializeState`, `listen.{changeSession,isWindowVisible,setWindowVisibility,getStrandedSession}`, `ask.toggle`, `shortcuts.toggleAllWindowsVisibility`; added `settings.show`, `plan.setVisible`, `recovery.showToast`. Shortcuts come from the existing `settings.getCurrentShortcuts`. Main's channels are unchanged.
- Kept for the locators: Listen's `aria-label` (Listen/Stop/Resume/Done), Done's text, `aria-label="Settings"`, "Upgrade to Pro", the text "Ask", "Open browser to login", the heading "Permissions". Screenshot names unchanged (`header`, `header-signed-out`, `permission-setup`).
- Look: copied value by value from the Lit CSS (capsule 45px with the `content-box` glass `::before`, the 95px Listen button with its gradient ring, the key caps, the 24px round buttons, the 950x750 setup with every entrance, delay and fill mode). Only theme variables; spacing on Tailwind's scale; the ring, the setup's gradients, glow and button motion are `@utility` rules in header.css. Not checked in pixels.
- e2e: `isView` finds the header at `/header/index.html`; the screenshot spec's toast helper calls `header.getPosition` and `recovery.showToast`.

### Dead in the Lit header (proved from the code; not ported)
- The header's show/hide and slide-in: `toggleVisibility()` is never called, so `.hiding`/`.showing`/`.hidden` were never set and `header-animation-finished` was never sent (`sendHeaderAnimationFinished` is gone from preload; main's channel stays). `.sliding-in` named the keyframes `fadeIn`, and `slideUp`/`slideDown`, which no header stylesheet defines, so nothing animated. The host `transition`s had nothing to transition.
- `MainHeader.handleMouseDown` returned at once, so its drag state and `wasJustDragged` were never set (every `wasJustDragged` guard was a no-op); same for `AuthHeader.wasJustDragged`. `DragHandle`'s `moved` was never read.
- The plan's "Loading..." state and `_fetchUserProfile` (a `fetch` to `/api/auth/user-by-session`): both needed `currentUser.sessionUuid`, which `UserState` never carries (same finding as ticket 09). `strandedSession` was stored and never read.
- `DEV_HEADER_OVERRIDE` (always `null`) and its `applyDevOverride`/`disableDevOverride`, the `!window.api` fallbacks, the `auth-failed` log in the controller, and `checkPermissions`' error text (never shown).
- Permission setup: the `.exiting` class was wiped by Lit's next render of `class="step-content ..."` before a frame drew, so the step slide-out never showed (the step just switches after 150 ms, then slides in, as now). `.continue-button`, `.footnote`, `:host(.sliding-out)`, `:host(.hidden)` match nothing rendered. The auth header's `.water-drop-ripple` styles, the capsule's transparent `::after`, and all `has-glass` rules are dead.
- DESIGN.md: `--ease-power1-in` and `--green-500-a85` are now unused (rows say so); the header was dropped from the "slide down/up" line; the React windows are marked React.

### Decisions for the owner to review
- **Same resize requests as Lit**, including the permission setup's own: one on first draw and one each time its user check flips between failing and answering (the Lit `userMode` changed from `'local'` to `undefined`, a field `UserState` lacks). They ask for the size the window already has.
- **A status main has never sent** (`nextStatus` other than beforeSession/inSession/paused/afterSession) shows as before the session; Lit kept the raw string, which also read as Listen.
- **Continue from the setup** checks the user once before the main header (Lit asked `get-current-user` twice in a row).
- **Sign-in started from the setup's Login** runs once even under React StrictMode (a ref guard). In `pnpm dev`, StrictMode runs the other mount effects twice (shortcut, user and stranded-session reads, so a stranded session's toast is offered twice there only).
- **Accessible names unchanged**: the sign-in refresh button and the drag handle still have none, as in Lit.
- **Fixed in the e2e fixture (not run):** `waitForStartupWindows` matched windows by `?view=` only, so since tickets 09/10 it waited forever for the React `settings` and `plan` windows when signed in. It now uses the same page rule as `isView`.
- Failed calls are swallowed where Lit logged to the console (no renderer logger); main logs its own failures.
- Not run: the header, header-signed-out and permission-setup screenshots and the smoke tests (ticket 16).

