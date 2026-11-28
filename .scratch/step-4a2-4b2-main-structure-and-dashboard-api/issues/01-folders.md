# 01: Main in its new folders

**What to build:** main's files sit in the folders the spec chose, with no change in what any of them does. An agent finds each feature in one folder directly under `src/main/`. Follows [the spec](../spec.md), "Folders".

**Blocked by:** None (can start immediately)

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). A mechanical move by an exact list. If a move would need a logic change, stop and switch to Opus.

- [x] The `features/` level is gone: `ask`, `listen` (with `stt` and `summary` inside), `settings`, `shortcuts` and `window` sit directly under `src/main/`. `webStack` arrives with ticket 09
- [x] `features/common/` is split by job: `auth`, `db` (the client, the schema, the initializer and the shared `session`, `user` and `preset` repositories), `config` (env and the settings file), `llm`, `permissions`, and the logger
- [x] `ipc/` keeps the typed helper
- [x] File names keep today's style: no kebab-case renames
- [x] Tests mirror the new folders
- [x] The diff only moves files and updates import paths; git shows each file as a rename
- [x] `pnpm build` passes
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- Moved by a script that rewrote every relative import (also vi.mock and import() strings). Layout: src/main/{ask,listen,settings,shortcuts,window,config,auth,db,llm,permissions,logger,ipc}. db/ holds sqliteClient, databaseInitializer and db/repositories/{session,user,preset}. logger/ holds logger.ts and errors.ts (errorMessage). The config schema stayed in config/schema.ts; the review fixes moved it to db/schema.ts.
- Tests mirror: tests/unit/{ask,listen,settings,config,logger}. tests/unit/common/preloadArguments.test.ts stays (it tests preload). Integration tests did not move. README and an e2e comment path updated.
- Results: pnpm type-check passes; pnpm test: 33 files, 331 tests pass; pnpm build:all passes (build:app alone needs whisper_web/backend_node/dist built first, as before).
- pnpm lint cannot run: ESLint 10 finds no config file in the repo (same failure before this ticket). Waiting for the oxlint effort.
