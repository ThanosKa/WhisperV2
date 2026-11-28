# 08: Listen part 2, `listenService` as a factory

**What to build:** `listenService` is built by a factory that receives the STT and summary services, and registers its own IPC channels. No singleton is left in Listen. Ask gets Listen's history from the composition root. Crash recovery works as today. Follows [the spec](../spec.md), "Services and the composition root" and Testing Decisions, seam 2.

**Blocked by:** 07

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Rewrites five crash-recovery test files at a new seam, and wires the service that others depend on.

- [ ] `createListenService` follows ticket 05's pattern and receives the STT and summary services, the repositories, `windows` and `currentUser`
- [ ] A Listen `ipc` module registers its channels; they leave the two bridge files
- [ ] The composition root passes Listen's history to Ask as the `Pick` from ticket 06, instead of the singleton
- [ ] The five crash-recovery files are rewritten at seam 2 on `:memory:` with the fake relay. Checks only the old mocks covered are deleted and named
- [ ] Resuming a stranded session sends the same payloads as today
- [ ] Counts recorded, with each deleted test named
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
