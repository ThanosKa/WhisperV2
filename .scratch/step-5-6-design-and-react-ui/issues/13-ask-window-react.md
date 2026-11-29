# 13: The ask window in React, with streaming markdown

**What to build:** the ask window is React: streaming answers, markdown and code with the same github-dark colors, copy, the screenshot indicator, and the same look. Follows [the spec](../spec.md), "Markdown", and ticket 06's patterns.

**Blocked by:** 12

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). The largest window (about 3,500 lines with its CSS), streaming markdown, and the text-only retry after an error with a screenshot.

- [ ] One entry and folder; the answer, the input and the screenshot indicator are components
- [ ] Markdown through the shared component (made by ticket 12 if the summary needed it, otherwise made here): `react-markdown` + `remark-gfm` + `rehype-highlight` component, no raw HTML, code colors from the `highlight.js` package's github-dark theme
- [ ] Streaming re-renders as text arrives; a long answer shows no visible lag, and finished blocks are memoised if needed (the comments say whether)
- [ ] Copy of answers and code blocks, the screenshot indicator and hover preview, the text-only retry and keyboard handling work as today
- [ ] Its Lit code and its view-named preload groups (when no Lit code uses them) are deleted
- [ ] The ask and screenshot screenshots pass at today's tolerance with no re-baseline; the Ask smoke test passes
- [ ] - [ ] At the end, the screenshots spec and the smoke spec run once (the spec's exception for window tickets); results recorded in the comments. A failing test may be rerun alone once
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
