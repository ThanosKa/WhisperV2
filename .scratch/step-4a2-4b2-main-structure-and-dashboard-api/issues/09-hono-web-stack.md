# 09: The dashboard API in main, on Hono

**What to build:** main serves the dashboard pages and `/api/...` from one Hono app on one port, at the same URLs, status codes and bodies as today. `whisper_web/backend_node` and the second server are gone. Follows [the spec](../spec.md), "Dashboard API in main (Hono)".

**Blocked by:** 02

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). A new server, route tests at a new seam, and the `AppType` that tickets 10 and 11 build on.

- [x] Route tests through `app.request()` are written first against today's `backend_node` behaviour (status codes, shapes, paging with `nextOffset`, 404 `User not found`), then pass against the Hono app
- [x] Hono and `@hono/node-server` on their latest stable releases, listening on `127.0.0.1` at a free port chosen as today
- [x] Every route's input (params, query, body, the `X-User-ID` header) is parsed with zod through Hono's validator middleware; the `default_user` fallback stays
- [x] Routes ported one to one: auth status; user profile, find-or-create and batch; conversations (list, meetings, questions, create, rename, delete, stats, search, search page, details); presets (list, update). Each calls the repositories and services directly; the owner check (`isCurrentUsersSession`) moves with them
- [x] The app is made by a factory (`createWebApp({ ..., staticDir })`); tests build it on an in-memory database with no static folder
- [x] The routes are chained so `AppType` carries every route's input and output. It is exported for the dashboard to import with `import type` only
- [x] One port serves the static Next export from the same path as today, in dev and packaged. "Open dashboard" opens the address the web stack returns at startup
- [x] Each failed request is logged with its method, path and status
- [x] Until ticket 10: `/runtime-config.json` is served by the same app and points at its own origin, and the four `whisper_*` variables stay set
- [x] Deleted: `whisper_web/backend_node/` with its `dist` and build; the `web-data-request` handlers, the `eventBridge` and the second server in `index.ts`; `backendNode.d.ts`; root `express`, `@types/express` and `cors`; the `backend_node` build in `prepare-dev.js` (the script goes too if nothing is left in it)
- [x] The dashboard page tests (seam 3) pass, and the screenshot script with its pixel diff runs once against the `dashboard-after-*` images
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- Versions: `hono` 4.13.23, `@hono/node-server` 2.1.11, `@hono/zod-validator` 0.9.1 (latest stable on 2026-11-28). Root `express`, `@types/express`, `cors` removed, and also `express`, `cors`, `@types/express`, `@types/cors` from `whisper_web/package.json` (only `backend_node` used them). `whisper_web`'s `build:backend` script is gone; `build` is `next build`. `prepare-dev.js` stays: it still builds the Next export when it is missing.
- Layout: `src/main/webStack/` holds `webApp.ts` (`createWebApp({ repositories, currentUserId, currentCloudUser, notifyPresetUpdate, log, staticDir })` and `export type AppType`), `webStack.ts` (`startWebStack({ app })` serves on `127.0.0.1`, port 0 so the system picks a free one, as the old probe did; returns `{ port, url, close }`, `url` is `http://localhost:<port>`), `desktopData.ts` (shared reads, the owner check, and the `WebAppDependencies` type, derived from the repository factories' `ReturnType`), `inputs.ts` (the `X-User-ID` header validator and paging), `routes/{auth,user,conversations,presets}.ts`. `index.ts`'s `startDashboard()` builds the app from `liveRepositories()` and `authService`, starts it, and sets the four `whisper_*` variables to the one origin.
- Route tests first: `tests/unit/webStack/routes.test.ts` (40 tests) was written and run green against the built `backend_node` behind a copy of the `web-data-request` handlers (commit fcdd8f1), then pointed at `createWebApp` and made green there; the old-app harness was deleted with `backend_node`. `tests/unit/webStack/webStack.test.ts` (8 tests) covers static pages, the trailing-slash redirect, `/runtime-config.json` at its own origin, the failed-request log, a malformed JSON body, and the real server on 127.0.0.1.
- Kept as today, on purpose: whose data comes back is still `authService`'s current user. The `X-User-ID` header (default `default_user`) is parsed on every route and only logged. A rename or delete of another user's session still answers 200 (`{ success: false, error: 'Unauthorized' }` for rename, the usual message for delete). Each validation failure answers backend_node's status and body (for example 500 `Failed to update profile`, 400 `title is required`), through the validator hooks.
- Small differences from today: `GET /` now serves the dashboard page, not the API's `{ message: 'whisper API is running' }`. A request with no `Content-Type: application/json` body is read as `{}` where Express read `undefined`; only `PUT /api/presets/:id` with no body notices (it now answers 200 with no change, before 500). The dashboard always sends JSON. Malformed JSON is still a 400. `/runtime-config.json` is built per request (its `timestamp` is the request time).
- For ticket 10: every route declares the header validator, so `hc<AppType>` requires a `header` argument on each call (`{ header: { 'x-user-id'?: string } }`); `InferResponseType` gives each route's body by status (checked with a probe). `/runtime-config.json` and the four `whisper_*` variables go in ticket 10. `windowManager.openLoginPage` still reads `whisper_WEB_URL` (set from the address `startWebStack` returns); I left `windowManager` alone because ticket 03 is changing it, so when ticket 10 deletes the variables it must pass the dashboard URL in, for example through the `windows` dependency or the composition root (ticket 13). `handleCustomUrl` and the personalize link use that address directly.
- For tickets 05-08 and 13: `createWebApp` takes `notifyPresetUpdate` and the current-user reads as dependencies, so the settings factory and the small `auth` module only change the call in `index.ts`.
- Results: `pnpm type-check` passes. `pnpm test`: 36 files, 395 tests pass (main 27 files / 333, was 285 after ticket 02 (+48 webStack); dashboard 9 files / 62, unchanged, including the seam 3 page tests). `pnpm build:all` passes; the main bundle `require`s `hono`, `@hono/node-server` and `@hono/zod-validator` from node_modules, and all three load as CommonJS. A probe served the real `whisper_web/out` through `createWebApp`: `/`, `/settings/`, `/activity/`, `/login/` and a `_next` chunk answer 200, and `/settings` answers 301 to `/settings/`. `pnpm lint` was not run: ESLint finds no config file until the oxlint effort (as in tickets 01 and 02). No disable comment was added.
- Not run: the Electron/Playwright suite and the dashboard screenshot script with its pixel diff (they open windows). That box stays unticked; ticket 14 runs them once at the end of the spec.

- Ticket 14 run (2026-11-28): dashboard page tests pass (65). Screenshot script and pixel diff run once: 9 of 10 pages identical to `dashboard-after-*`; `03-activity` differs only in the meeting-time total (see ticket 11).
