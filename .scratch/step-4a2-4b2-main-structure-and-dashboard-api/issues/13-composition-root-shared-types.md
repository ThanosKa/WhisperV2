# 13: The final composition root, bridges deleted, `shared` independent

**What to build:** `index.ts` is only the composition root and the app lifecycle. Every IPC channel is registered by its own feature, `featureBridge` and `windowBridge` are gone, and `src/shared/` imports nothing from main. No import cycle is left. Follows [the spec](../spec.md), "IPC" and "Startup, deep links, auto-update".

**Blocked by:** 06, 08, 09, 12

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Sets the final startup order, which only the end-of-spec run can catch if wrong, and moves the IPC types into `shared` as new schemas.

- [ ] `index.ts` holds the composition root and the lifecycle (ready, activate, quit). The web stack, deep links and auto-update each live in their own module
- [ ] Every remaining channel (permissions, auth, windows and the rest) is registered by its feature's `ipc` module. `featureBridge` and `windowBridge` are deleted; `bridges.test` goes with them, its checks already in the per-feature `ipc` tests
- [ ] Each `result` and event payload type the IPC list needs (`AskState`, `StrandedSessionInfo`, the permission results, and the rest) is defined in `shared` as a zod schema or a type, and main implements it. `shared` imports nothing from main; preload still imports it for types only
- [ ] Every dynamic `import()` and `require` that existed only to dodge a cycle is deleted. A cycle check of main finds none; the result is recorded in this ticket's comments
- [ ] `window.api` is unchanged; the preload test passes
- [ ] The order in which the composition root builds things is recorded in this ticket's comments
- [ ] `pnpm build` passes
- [ ] Counts recorded against the start (main 269, dashboard 62), with each deleted test named
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
