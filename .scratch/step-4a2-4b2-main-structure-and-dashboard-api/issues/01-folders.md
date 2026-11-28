# 01: Main in its new folders

**What to build:** main's files sit in the folders the spec chose, with no change in what any of them does. An agent finds each feature in one folder directly under `src/main/`. Follows [the spec](../spec.md), "Folders".

**Blocked by:** None (can start immediately)

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). A mechanical move by an exact list. If a move would need a logic change, stop and switch to Opus.

- [ ] The `features/` level is gone: `ask`, `listen` (with `stt` and `summary` inside), `settings`, `shortcuts` and `window` sit directly under `src/main/`. `webStack` arrives with ticket 09
- [ ] `features/common/` is split by job: `auth`, `db` (the client, the schema, the initializer and the shared `session`, `user` and `preset` repositories), `config` (env and the settings file), `llm`, `permissions`, and the logger
- [ ] `ipc/` keeps the typed helper
- [ ] File names keep today's style: no kebab-case renames
- [ ] Tests mirror the new folders
- [ ] The diff only moves files and updates import paths; git shows each file as a rename
- [ ] `pnpm build` passes
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
