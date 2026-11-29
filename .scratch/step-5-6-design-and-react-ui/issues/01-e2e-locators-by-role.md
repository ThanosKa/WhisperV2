# 01: The Electron tests find elements by role and name

**What to build:** the 14 Electron tests find every element the way a user does, by role and accessible name, or visible text, so the same test can check a Lit window and its React replacement. Follows [the spec](../spec.md), Testing Decisions, "Prefactor of the Electron suite".

**Blocked by:** None (can start immediately)

**Status:** open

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
