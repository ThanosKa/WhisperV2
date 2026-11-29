# 09: The plan window in React

**What to build:** the plan window (remaining responses and the upgrade link) is React, with the same look and behaviour. Follows [the spec](../spec.md) and ticket 06's patterns.

**Blocked by:** 08

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). A small window following ticket 06's patterns. If the screenshot does not match after following them, stop and switch to Opus.

- [ ] The window has its own folder and entry; `windowManager` points it at the React entry
- [ ] It uses `window.api.<feature>` and `useIpcEvent` only, values only from the theme file, spacing on Tailwind's scale
- [ ] The remaining responses and the upgrade link show and act as today; the window makes no network call
- [ ] Its Lit code and its view-named preload group (when no Lit code uses it) are deleted
- [ ] Its screenshot passes at today's tolerance with no re-baseline
- [ ] - [ ] At the end, the screenshots spec and the smoke spec run once (the spec's exception for window tickets); results recorded in the comments. A failing test may be rerun alone once
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
