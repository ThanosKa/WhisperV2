# 02: Repositories without the `index` layer

**What to build:** each table group has one repository made from the typed database, and the caller passes the user id. Repositories no longer ask `auth` who is signed in, so the cycle between `authService` and the user repository ends, and the Hono routes (ticket 09) get repositories they can call. Follows [the spec](../spec.md), "Repositories and auth".

**Blocked by:** 01

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Deletes one layer and adds a parameter; the type-check lists every call site. If the cycle does not end, or a call site needs more than passing the user id, stop and switch to Opus.

- [ ] Every repository `index` file is deleted. Each table group has one repository made by a factory over the typed `better-sqlite3` database (`createSessionRepository({ db })`)
- [ ] Repository methods take the user id where the `index` layer added it; no repository imports `auth`
- [ ] Callers pass the user id. For now they read it from `auth` as today; the factory tickets (05-08) make it a passed dependency
- [ ] The cycle between `authService` and the user repository is gone, and any dynamic `import()` or `require` that existed only to dodge it is deleted
- [ ] Row parsing with zod is unchanged; the schema stays the source of the tables
- [ ] Repository tests at seam 2 on SQLite `:memory:` with the real schema, through each repository's public methods, including that one user's rows never come back for another user
- [ ] The Listen integration test and the five crash-recovery files still pass
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
