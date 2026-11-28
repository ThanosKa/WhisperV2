# 09: The dashboard API in main, on Hono

**What to build:** main serves the dashboard pages and `/api/...` from one Hono app on one port, at the same URLs, status codes and bodies as today. `whisper_web/backend_node` and the second server are gone. Follows [the spec](../spec.md), "Dashboard API in main (Hono)".

**Blocked by:** 02

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). A new server, route tests at a new seam, and the `AppType` that tickets 10 and 11 build on.

- [ ] Route tests through `app.request()` are written first against today's `backend_node` behaviour (status codes, shapes, paging with `nextOffset`, 404 `User not found`), then pass against the Hono app
- [ ] Hono and `@hono/node-server` on their latest stable releases, listening on `127.0.0.1` at a free port chosen as today
- [ ] Every route's input (params, query, body, the `X-User-ID` header) is parsed with zod through Hono's validator middleware; the `default_user` fallback stays
- [ ] Routes ported one to one: auth status; user profile, find-or-create and batch; conversations (list, meetings, questions, create, rename, delete, stats, search, search page, details); presets (list, update). Each calls the repositories and services directly; the owner check (`isCurrentUsersSession`) moves with them
- [ ] The app is made by a factory (`createWebApp({ ..., staticDir })`); tests build it on an in-memory database with no static folder
- [ ] The routes are chained so `AppType` carries every route's input and output. It is exported for the dashboard to import with `import type` only
- [ ] One port serves the static Next export from the same path as today, in dev and packaged. "Open dashboard" opens the address the web stack returns at startup
- [ ] Each failed request is logged with its method, path and status
- [ ] Until ticket 10: `/runtime-config.json` is served by the same app and points at its own origin, and the four `whisper_*` variables stay set
- [ ] Deleted: `whisper_web/backend_node/` with its `dist` and build; the `web-data-request` handlers, the `eventBridge` and the second server in `index.ts`; `backendNode.d.ts`; root `express`, `@types/express` and `cors`; the `backend_node` build in `prepare-dev.js` (the script goes too if nothing is left in it)
- [ ] The dashboard page tests (seam 3) pass, and the screenshot script with its pixel diff runs once against the `dashboard-after-*` images
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
