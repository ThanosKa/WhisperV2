# 10: The settings window in React

**What to build:** the settings window (account, presets, shortcuts, options) is React, with the same look and behaviour. Follows [the spec](../spec.md) and ticket 06's patterns.

**Blocked by:** 09

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Larger, but by now three windows show the patterns. If shortcut editing or presets need a pattern ticket 06 did not set, stop and switch to Opus.

- [ ] The window has its own folder and entry; `windowManager` points it at the React entry
- [ ] It uses `window.api.<feature>` and `useIpcEvent` only, values only from the theme file, spacing on Tailwind's scale; shared pieces go to the shared folder
- [ ] Account, presets, shortcut editing and every option work as today, including the hover show and hide from the header
- [ ] Its Lit code and its view-named preload group (when no Lit code uses it) are deleted
- [ ] Its screenshot passes at today's tolerance with no re-baseline, and the settings smoke test passes
- [ ] - [ ] At the end, the screenshots spec and the smoke spec run once (the spec's exception for window tickets); results recorded in the comments. A failing test may be rerun alone once
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
