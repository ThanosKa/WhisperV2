# 03: The `windows` dependency, without `internalBridge`

**What to build:** only `windowManager` touches windows. Services talk to the UI through a small `windows` object, `internalBridge` is gone, and quitting during a window fade-out no longer throws `Object has been destroyed`. Follows [the spec](../spec.md), "Windows".

**Blocked by:** 02

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). New structure every later ticket builds on, and two timing bugs that need a failing test first.

- [ ] `windowManager` is the only module that imports `BrowserWindow` or reads `windowPool`; the layout and movement managers are its private helpers
- [ ] The `windows` object has `send({ window, channel, args })`, typed by the IPC list's events, plus the show, hide, move and resize requests that services and shortcuts make today through `internalBridge` or `windowPool`
- [ ] A send to a closed or destroyed window is dropped and logged at debug level
- [ ] Test support has a `windows` recorder that keeps every request it receives, for the seam-2 tests
- [ ] `internalBridge` is deleted; no window request travels as a string event
- [ ] Each of the two `Object has been destroyed` errors is reproduced by a test that fails on today's code (with the Electron stand-in), then fixed
- [ ] The `screenshotWindow` test is rewritten at seam 2, with no `vi.mock` of the module under test
- [ ] Until their factory tickets (05-08), the singleton services take the `windows` object from the window module; those tickets turn it into a passed dependency
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
