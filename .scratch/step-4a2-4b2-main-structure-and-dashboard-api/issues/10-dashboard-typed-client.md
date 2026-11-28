# 10: The dashboard on Hono's typed client

**What to build:** the dashboard calls the API through Hono's typed client at relative `/api/...`, so a route change that breaks a page fails at type-check. Nothing is left of the two-server split. Follows [the spec](../spec.md), "Dashboard on the typed client (4b-2)".

**Blocked by:** 09

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Follows the route types from ticket 09 and keeps today's function names. If the dashboard's type-check of main's types fails for a reason that is not obvious, stop and switch to Opus.

- [ ] One typed client, `hc<AppType>`, at a relative base. One module per feature on top of it: `conversations`, `user`, `presets`, `auth`. They keep today's function names and object arguments, so page code changes only in its imports
- [ ] Response types come from the client (`InferResponseType` or the zod schemas); the hand-written copies are deleted
- [ ] `whisper_web`'s tsconfig resolves main's types without bundling main's code
- [ ] Deleted: `runtime-config.json` and its fetch; `__resetApiTestState` and its call in the test setup; the four `whisper_*` variables in main and the dashboard; CORS
- [ ] The `devMock` branches stay as they are; ticket 11 removes them
- [ ] The MSW handlers answer relative `/api/...`, their data is typed from the route types, and unknown requests still fail the test
- [ ] The login, activity and settings page tests stay green, with only their handlers and imports changed
- [ ] The screenshot script with its pixel diff runs once against the `dashboard-after-*` images
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
