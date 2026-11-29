# 02: Screenshots for the window states that have none

**What to build:** the screenshots spec has a baseline image, taken on today's Lit UI, for every window state the rewrite touches that has none today and that the fake server can produce offline, so the React windows have a "before" to match. Follows [the spec](../spec.md), Testing Decisions, "Screenshots added on Lit".

**Blocked by:** 01

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Adds screenshots in the style of the existing six, on the existing fake server. If a state needs a change to main to reach offline, stop and switch to Opus.

- [ ] New screenshots for the recovery toast and the header when signed out, taken on Lit, at today's tolerance (threshold 0.1, at most 5 pixels)
- [ ] The permission setup gets a screenshot too if the app can be forced into it offline without changing main's behaviour; the comments record whether it could and how
- [ ] Each new image is created by Playwright's `toHaveScreenshot`, which waits for two identical shots in a row before it saves
- [ ] The smoke tests are unchanged
- [ ] The Electron app opens once, for the new screenshots only (the owner's one exception, 2026-11-29: they cannot be taken after Lit is deleted). No smoke spec, no full suite; those run in ticket 16
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
