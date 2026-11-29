# 12: The listen window in React

**What to build:** the listen window (live transcript and summary) is React, with the same look and behaviour, and drives ticket 07's audio module. Follows [the spec](../spec.md) and ticket 06's patterns.

**Blocked by:** 11, 07

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). The audio is already TypeScript (07) and the patterns are set; this is the transcript and summary display. If capture or the session lifecycle misbehaves, stop and switch to Opus.

- [ ] One entry and folder; transcript and summary are components; capture starts and stops through ticket 07's module
- [ ] Live transcript, summary, preset select, Show Transcript and the window's sizing work as today
- [ ] If the summary renders markdown, this ticket makes the shared markdown component (`react-markdown`, `remark-gfm`, `rehype-highlight`, github-dark from the package) in the shared folder, for ticket 13 to reuse
- [ ] Its Lit code and its view-named preload groups (when no Lit code uses them) are deleted
- [ ] The listen screenshot passes at today's tolerance with no re-baseline; the Listen smoke tests and the fake-server tests pass
- [ ] - [ ] At the end, the screenshots spec and the smoke spec run once (the spec's exception for window tickets); results recorded in the comments. A failing test may be rerun alone once
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
