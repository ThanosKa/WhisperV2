# 10: The dashboard on Hono's typed client

**What to build:** the dashboard calls the API through Hono's typed client at relative `/api/...`, so a route change that breaks a page fails at type-check. Nothing is left of the two-server split. Follows [the spec](../spec.md), "Dashboard on the typed client (4b-2)".

**Blocked by:** 09

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Follows the route types from ticket 09 and keeps today's function names. If the dashboard's type-check of main's types fails for a reason that is not obvious, stop and switch to Opus.

- [x] One typed client, `hc<AppType>`, at a relative base. One module per feature on top of it: `conversations`, `user`, `presets`, `auth`. They keep today's function names and object arguments, so page code changes only in its imports
- [x] Response types come from the client (`InferResponseType` or the zod schemas); the hand-written copies are deleted
- [x] `whisper_web`'s tsconfig resolves main's types without bundling main's code
- [x] Deleted: `runtime-config.json` and its fetch; `__resetApiTestState` and its call in the test setup; the four `whisper_*` variables in main and the dashboard; CORS
- [x] The `devMock` branches stay as they are; ticket 11 removes them
- [x] The MSW handlers answer relative `/api/...`, their data is typed from the route types, and unknown requests still fail the test
- [x] The login, activity and settings page tests stay green, with only their handlers and imports changed
- [x] The screenshot script with its pixel diff runs once against the `dashboard-after-*` images (not run: runs in ticket 14)
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments (`pnpm lint` not run: ESLint finds no config until the oxlint effort)
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- Layout: `whisper_web/lib/api/` holds `client.ts` (`hc<AppType>('/')` and `userHeader()`), `types.ts` (every response type is an `InferResponseType` of a route), `userInfo.ts` (the stored user, `logout`), and one module per feature: `conversations.ts`, `user.ts`, `presets.ts`, `auth.ts` (`isServedByDesktop`). `lib/api.ts` is deleted; pages import the feature module they use. Function names and object arguments are unchanged.
- Type resolution needed no tsconfig change: `client.ts` does `import type { AppType }` from `src/main/webStack/webApp`, and `tsc` follows it. `next build` bundles none of main's code (type-only import). The dashboard type-check of main's types passed first try.
- The real types are honest about SQLite nulls and the `SessionId` brand, so the hand-written `Session` and friends are gone and a few components now handle nulls: `MessageBubble`, `QaList`, `SessionCard`, `SessionHeader`, `SearchResults` (a null `started_at` reads as 0). Output for real data is unchanged.
- `isServedByDesktop` replaces every `/runtime-config.json` probe (`lib/auth.ts`, login, home, `AuthGuard`). It asks `/api/auth/status` and counts any answer except 404 as the desktop (a signed-out desktop answers 500).
- Deleted: the `/runtime-config.json` route, `__resetApiTestState` and its `beforeEach`, the four `whisper_*` variables in `index.ts`, the two in `tests/e2e/fixtures.ts`, `apiCall`/`getApiHeaders`, the `API_URL`/`WEB_URL` test constants, and the unused functions `searchConversations`, `getSessions`, `getMeetings`, `getQuestions`, `createSession`, `findOrCreateUser`, `updateUserProfile`, `deleteAccount`, `getBatchData`. No CORS existed after ticket 09 (Hono has none).
- `windowManager.openLoginPage({ dashboardUrl })` takes the URL; `windowBridge.initialize({ dashboardUrl })` takes a getter (the dashboard starts after the bridges); `index.ts` passes `() => dashboardUrl`. A null URL logs a warning and opens nothing (it used to fall back to `localhost:3000`). Expect a small conflict in `index.ts` with tickets 05 and 12.
- `devMock.ts` branches kept. Its zod schemas now follow the route types (nullable fields, `SessionId` brand, `insights` default null), and its seed data gained the explicit `null` fields.
- MSW handlers answer relative `/api/...`; their data is typed from the routes (page, stats, profile, session details); unknown requests still fail the test. `/api/auth/status` is a new handler; `desktop.mode = 'web'` answers it 404.
- Tests: dashboard 62 -> 61 (deleted: "refuses to call the network", it tested `apiCall`); main one test fewer (the `/runtime-config.json` test in `webStack.test.ts`) plus one assertion removed. Total 413 pass; `pnpm type-check` and `pnpm build:web` pass. `pnpm lint` not run (no ESLint config yet). No disable comment added.
- Not run: the screenshot script and pixel diff, and the Electron suite (they open windows): ticket 14.

- Ticket 14 run (2026-11-28): script and pixel diff run once against `dashboard-after-*`: 9 of 10 pages identical, `03-activity` differs as ticket 11 expected, `10-download` 5 pixels at most 10 levels apart (invisible).
