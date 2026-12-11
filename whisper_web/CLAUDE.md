# Dashboard (`whisper_web`)

The dashboard is a Next.js 16 / React 19 site (package `whisper-web`) that the desktop app shows inside its header window: activity, session details, personalize, settings and login. It is not a deployed site.

## How it runs

- `next.config.mjs` sets `output: "export"`, so `pnpm build:web` (from the repo root) writes a static site to `whisper_web/out/`. There is no Next server, so no server components, route handlers or rewrites.
- Main serves `out/` and `/api/...` on one random localhost port (`src/main/dashboard/`: `start-dashboard.ts` picks the folder, `dashboard-app.ts` builds the Hono app). Every call from the dashboard is therefore a relative `/api/...` URL.
- `pnpm dev` here starts `next dev`, which has no `/api`. To see a change in the real app, run `pnpm build:web` and then `pnpm dev` at the root; `scripts/prepare-dev.js` builds the site once if `out/index.html` is missing, and does not rebuild a stale one.
- Pages are static, so every page is `"use client"` and reads data in effects. Dynamic ids go in the query string (`app/activity/details/page.tsx`), not in a path segment.

## The API is typed from main

- `lib/api/client.ts` builds a Hono RPC client, `hc<AppType>("/")`, with `AppType` imported from `src/main/dashboard/dashboard-app`. A route change in main changes the types here, and `pnpm typecheck` at the root catches it (the `typecheck:web` step).
- Response types come from `InferResponseType` on that client (`lib/api/types.ts`), never hand-written.
- Share code with main only through `@desktop/*` (alias for `../src/*`). Today that is `AppType` and `shared/session-id`. Test files under `__tests__/` may also import `createDashboardApp` and `@desktop-tests/support/memory-dashboard-data` (alias for `../tests/*`). Import nothing else from `src/main` or `src/renderer`.

## Signed-in state

- `lib/signed-in-user.tsx` is the one place that knows who is signed in. `SignInProvider` (in `ClientLayout`) reads `GET /api/me` once per page load into a `SignInState`: `checking`, `signedIn`, `signedOut`, `noDesktop` (404: a plain browser tab) or `failed` (any other error). Switch on `kind`, with a `never` default.
- Pages other than `/login` render inside `SignedInOnly`: they call `useSignedInUser()` and never see a missing user. Signed out and no desktop go to `/login`; a failed read shows a "Try again" screen. The login page and the sidebar read `useSignIn()`.
- The dashboard keeps no user of its own (no `localStorage`) and signs no one in: the user signs in to the desktop app.

## Look: tokens only

- `app/theme.css` is the one place for colors, radii, shadows, type roles and motion. `globals.css` imports it and defines no values. `DESIGN.md` lists every value and token; read it before changing a look, and change it in the same commit as `theme.css`.
- Pages and `components/` (outside `components/ui/`) write no hex, `hsl()`, Tailwind palette class (`text-gray-500`), arbitrary shadow, or pixel radius. They use token classes (`bg-canvas`, `text-ink-subtle`, `rounded-lg`). `__tests__/theme.test.ts` fails on a violation. It also checks that `theme.css` keeps Kosmos's variable names and values and defines every Kosmos token that `components/ui` reads.
- `components/ui/` is Kosmos source, installed with the shadcn CLI (`components.json`, style `new-york`). To change its look, change the token value it reads and leave its classes as installed. A new Kosmos part goes in with the CLI, then add any token it needs to `theme.css`.
- Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` restores the Tailwind 3 behavior. Leave those rules in.
- `lucide-react` stays on 0.294 on purpose (`pnpm-workspace.yaml` explains), so a newer icon name may not exist.

## Tests

- `pnpm test` at the root runs this folder as the Vitest project `whisper_web` (jsdom). It never opens Electron.
- Tests use the real `client`. `vitest.setup.ts` starts MSW (`__tests__/support/msw-desktop.ts`) with one handler that forwards every `/api/*` call to the real `createDashboardApp` over the in-memory `DashboardData` (`tests/support/memory-dashboard-data.ts`). With `desktop.mode = "web"` it answers 404, as a plain browser tab gets.
- Tests change the desktop through the exported `desktop` object before rendering (`seedDetails` adds a session with its transcripts, messages and summary). It resets after each test.
- A new route needs no test change here. Its rules go in `tests/unit/dashboard/routes.test.ts`, which runs every case on both the SQLite and the in-memory data.

## Code

- `reportError({ context, error })` in `lib/report-error.ts` is the only place that logs to the browser console; the dashboard has no logger.
- The shadcn-style `components/ui/` files keep their own positional signatures.
