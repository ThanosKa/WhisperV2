# 06: Ask as a factory, and a clean reset on close

**What to build:** `askService` is built by a factory that receives Listen's conversation history as a dependency, and registers its own IPC channels. Closing and reopening Ask keeps its screen capture and web search settings. Follows [the spec](../spec.md), "Services and the composition root" and "Kept bugs fixed in their features".

**Blocked by:** 05

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). The biggest service (over 1,000 lines), its state type changes shape, and a kept bug needs a failing test first.

- [ ] `createAskService({ db, llm, windows, currentUser, listenHistory })` follows ticket 05's pattern
- [ ] `listenHistory` is typed as a `Pick` of the Listen service; the dynamic `import()` of `listenService` is deleted. Until ticket 08, the composition root passes today's Listen singleton
- [ ] An Ask `ipc` module registers its channels; they leave the two bridge files
- [ ] One function builds the initial Ask state, and closing Ask resets through it, so `useScreenCapture` and the search fields keep their defaults. A test fails on today's code first. The state type has no optional fields
- [ ] The text-only retry after any error with a screenshot stays as it is today
- [ ] The `askService` and `askService.webSearch` tests are rewritten at seam 2: real repositories on `:memory:`, the `windows` recorder, a fake `llm` of the same type
- [ ] Counts recorded, with each deleted test named
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
