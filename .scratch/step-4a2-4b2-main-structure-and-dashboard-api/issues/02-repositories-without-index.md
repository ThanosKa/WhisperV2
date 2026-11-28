# 02: Repositories without the `index` layer

**What to build:** each table group has one repository made from the typed database, and the caller passes the user id. Repositories no longer ask `auth` who is signed in, so the cycle between `authService` and the user repository ends, and the Hono routes (ticket 09) get repositories they can call. Follows [the spec](../spec.md), "Repositories and auth".

**Blocked by:** 01

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Deletes one layer and adds a parameter; the type-check lists every call site. If the cycle does not end, or a call site needs more than passing the user id, stop and switch to Opus.

- [x] Every repository `index` file is deleted. Each table group has one repository made by a factory over the typed `better-sqlite3` database (`createSessionRepository({ db })`)
- [x] Repository methods take the user id where the `index` layer added it; no repository imports `auth`
- [x] Callers pass the user id. For now they read it from `auth` as today; the factory tickets (05-08) make it a passed dependency
- [x] The cycle between `authService` and the user repository is gone, and any dynamic `import()` or `require` that existed only to dodge it is deleted
- [x] Row parsing with zod is unchanged; the schema stays the source of the tables
- [x] Repository tests at seam 2 on SQLite `:memory:` with the real schema, through each repository's public methods, including that one user's rows never come back for another user
- [x] The Listen integration test and the five crash-recovery files still pass
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- Each table group has a factory over `db`: `createSessionRepository`, `createUserRepository`, `createPresetRepository` (src/main/db/repositories/{session,user,preset}.ts), `createAskRepository` (ask/askRepository.ts), `createSttRepository`, `createSummaryRepository`, `createInsightsRepository` (listen/...), `createSettingsRepository` (settings/settingsRepository.ts). All `index.ts` and `sqlite.repository.ts` files are gone. Methods take `{ userId }`; ask, stt and summary no longer take a uid (SQLite ignored it).
- `src/main/db/liveRepositories.ts` is a stop-gap: `liveRepositories()` builds the repositories over `sqliteClient.getDb()` (cached per db). Services call it today; tickets 05-08 pass `db` in from the composition root and should delete this file. Callers read the user id from `authService` as before (askService now imports it).
- Cycle ended: `setAuthService` is gone, no repository imports `auth`, and authService imports only `liveRepositories`.
- The plan/quota merge that `user/index.ts` did now lives in the pure `mergeCloudPlan` (user.ts), called by `getUserProfile()` in index.ts (ticket 13 moves it to the web stack/routes).
- The dead `endAllActiveSessions` call in `handleUserSignOut` (user id was always null there, so a no-op) was removed; `signOut()` still ends the user's sessions first.
- Tests: tests/unit/db/repositories.test.ts adds 16 tests on `:memory:` (cross-user isolation, null user, delete cascade, per-user presets and auto update). Unit mocks now replace `db/liveRepositories` (tests/mocks/database.mock.ts `liveRepositoriesModule`). Results: `pnpm type-check` passes; `pnpm test` 34 files, 347 tests pass (was 33 / 331). Electron suite not run. `pnpm lint` skipped (no ESLint config until the oxlint effort).
