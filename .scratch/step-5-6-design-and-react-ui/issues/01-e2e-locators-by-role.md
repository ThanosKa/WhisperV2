# 01: The Electron tests find elements by role and name

**What to build:** the 14 Electron tests find every element the way a user does, by role and accessible name, or visible text, so the same test can check a Lit window and its React replacement. Follows [the spec](../spec.md), Testing Decisions, "Prefactor of the Electron suite".

**Blocked by:** None (can start immediately)

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). A fixed list of locators in the e2e flows and specs. If a control has no role, name or text and a `data-testid` will not do, stop and switch to Opus.

- [ ] Every locator that names a Lit element, id or class (`main-header .listen-button`, `#textInput`, `.msg-assistant`, `.screenshot-indicator`, `.preset-select` and the rest) is replaced by role and accessible name, or visible text
- [ ] Only where neither exists, a `data-testid` is added to the Lit markup, and the comments list each one so the React windows keep it
- [ ] The screenshot CSS injection into shadow roots stays for now (Lit still renders); the comments note it goes in ticket 15
- [ ] The suite is still 14 tests and checks the same things
- [ ] The full Electron suite runs once at the end, in dev, and passes 14/14 on Lit (this ticket's exception to the end-of-spec rule); results recorded in the comments
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- Locators moved to role and name or visible text in `tests/e2e/flows.ts`, `smoke.spec.ts`, `screenshots.spec.ts`. Still 14 tests, same checks. No `data-testid` was needed.
- Two accessible names added to the Lit header (`MainHeader.js`), because the buttons were icon-only: `aria-label` on the Listen button (Listen / Stop / Resume / Done, the same word as its text; the React header must keep it) and `aria-label="Settings"` on the settings button. No pixel change.
- Remaining non-role spots: the preset select is found as the Listen window's only `combobox` (it has no name); the Ask screenshot label by its visible start "Screenshot •"; Ask's "Ask" action by its text.
- The screenshot CSS injection into shadow roots stays (it uses class names such as `.screenshot-indicator`); it goes in ticket 15.
- Results: `pnpm type-check` passes, `pnpm test` 467/467 (46 files), `pnpm run build:all` builds. `pnpm lint` skipped.
- Electron suite not run: runs once at the end of the spec (ticket 16), owner 2026-11-29. So the new locators are untested against the real windows.
