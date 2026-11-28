# 05: Settings and shortcuts as factories, the first composition root

**What to build:** `settingsService` and `shortcutsService` are built by factories in one composition root, and each registers its own IPC channels. The `previousResponse` and `nextResponse` keys are free for other apps again. This ticket sets the pattern that tickets 06-08 and 13 follow. Follows [the spec](../spec.md), "Services and the composition root", "IPC" and "Kept bugs fixed in their features".

**Blocked by:** 04

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Sets the factory, composition-root and per-feature IPC pattern that every later feature copies.

- [ ] `createSettingsService` and `createShortcutsService` each take one object of dependencies and return the service's public methods. Neither imports another service, `auth`, `windowManager` or a module-level singleton; values from `electron-store` or `config.json` arrive as dependencies
- [ ] Dependency types are derived from what they stand for (`Pick`, `ReturnType`), not written as new interfaces
- [ ] The composition root builds them in dependency order, after the single-instance lock and the env parse. It is the only file that knows every service
- [ ] Each feature has an `ipc` module (`registerSettingsIpc({ settingsService })`) that registers its channels through the typed helper; those channels leave `featureBridge` and `windowBridge`. Payload parsing, the rejection on a failed parse and `window.api` are unchanged (the preload test passes)
- [ ] `previousResponse` and `nextResponse` are no longer registered, shown first by a failing test. Their stored keys and the shortcut settings window stay as they are if removing them would change that window
- [ ] The six screenshots run once to decide the point above; the result is recorded in this ticket's comments
- [ ] The `settingsService` test is rewritten at seam 2 (real repositories on `:memory:`, the `windows` recorder). The `bridges.test` checks for these channels move to the per-feature `ipc` tests
- [ ] Counts recorded against the start (main 269), with each deleted test named
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
