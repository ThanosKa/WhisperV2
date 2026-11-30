# 08: The screenshot window in React

**What to build:** the screenshot preview window is React, with the same look and behaviour. Follows [the spec](../spec.md), "Step 6: the React UI", and the patterns ticket 06 set.

**Blocked by:** 06

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). A small window following ticket 06's patterns. If the screenshot does not match after following them, stop and switch to Opus.

- [x] The window has its own folder and entry; `windowManager` points it at the React entry
- [x] It uses `window.api.<feature>` and `useIpcEvent` only, values only from the theme file, spacing on Tailwind's scale
- [x] Size, resize requests, fades, keyboard handling and text are as today
- [x] Its Lit code and its view-named preload group (when no Lit code uses it) are deleted
- [x] Its screenshot passes at today's tolerance with no re-baseline
- [x] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [x] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [x] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

### Implementer (branch ticket-08-screenshot-window)

Built: `src/renderer/screenshot/` (index.html, main.tsx, screenshot.css, screenshot.tsx); `WINDOW_PAGES.screenshot` is `react`; entry added to electron.vite.config.mjs. `window.api.screenshot.{cancelHide, hide}` (sends); the image arrives through `useIpcEvent({ channel: 'screenshot:data' })`. The `screenshotView` preload group is deleted (the header and Ask groups keep their own `showScreenshotWindow`/`hideScreenshotWindow`). Lit `ScreenshotView.js`, `screenshot-view.css.js` and its WhisperApp.js import/render case are deleted.

Look: copied value by value from the Lit CSS: glass container (`--background`, `rounded-lg`, 1px `white-a40` border, 25px backdrop blur, `p-3`, `overflow-auto`), the `::before` shadow layer (`black-a15`, `shadow-card`, `rounded-xl`, 10px blur, behind), the image (`rounded-md`, `shadow-screenshot`, contain, max 100%), loading text (`text-caption`, `white-a70`, `p-5`), 6px scrollbar with track/thumb/hover colours, `cursor: default`, `user-select: none`, system font. Kept for the locators: image `alt="Screenshot"` (role img, name Screenshot), text `Loading screenshot...`. Mouse enter/leave on the container call cancelHide / hide as before. Not checked in pixels (no Electron run); ticket 16 compares with `screenshot-darwin.png` at the existing tolerance.

Tests (TDD): windowManager (Screenshot window loads `out/renderer/screenshot/index.html`; the send-after-load test finds the window by order), preload (shape: `screenshotView` gone, `screenshot` group; both sends), `tests/e2e/fixtures.ts` `isView` knows the React URL. `theme.test.ts`: the "Lit sources found" floor `>= 15` became `> 0` (the floor drops with every deleted Lit file; ticket 07 hits the same line).

Checks after merging the `step-5-6` tip (already up to date) and `pnpm install`: `pnpm type-check` clean; `pnpm test` 50 files, 563 tests passed (562 before this ticket plus 1 new); `pnpm run build:all` built. `pnpm lint` skipped; Electron suite not run (ticket 16).

#### Decisions for the owner to review
- The Lit `body.has-glass` bypass rules were not ported: nothing in the repo ever sets that class (dead CSS).
- html/body/#root are `height: 100%` (as the toast); the Lit chain relied on the same percentages and the baseline shows the container filling the 400x300 window.
- Empty-string image data shows the loading text, like the Lit `!data` check.
