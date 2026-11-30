# Dashboard (`whisper_web`)

The dashboard is a Next.js 16 / React 19 site (package `whisper-frontend`) that the desktop app shows inside its header window: activity, session details, personalize, settings, help, download and login. It is not a deployed site. Rules for all of WhisperV2 are in the root `CLAUDE.md`; this file holds what only this folder needs.

## How it runs

- `next.config.mjs` sets `output: "export"`, so `pnpm build:web` (from the repo root) writes a static site to `whisper_web/out/`. There is no Next server, so no server components, route handlers or rewrites.
- Main serves `out/` and `/api/...` on one random localhost port (`src/main/webStack/`: `start-dashboard.ts` picks the folder, `web-app.ts` builds the Hono app). Every call from the dashboard is therefore a relative `/api/...` URL.
- `pnpm dev` here starts `next dev`, which has no `/api`. To see a change in the real app, run `pnpm build:web` and then `pnpm dev` at the root; `scripts/prepare-dev.js` builds the site once if `out/index.html` is missing, and does not rebuild a stale one.
- Pages are static, so every page is `"use client"` and reads data in effects. Dynamic ids go in the query string (`app/activity/details/page.tsx`), not in a path segment.

## The API is typed from main

- `lib/api/client.ts` builds a Hono RPC client, `hc<AppType>("/")`, with `AppType` imported from `src/main/webStack/web-app`. A route change in main changes the types here, and `pnpm typecheck` at the root catches it (the `web:typecheck` step).
- Response types come from `InferResponseType` on that client (`lib/api/types.ts`). Do not hand-write a type for an API answer.
- Each route declares an `X-User-ID` header. Send it with `userHeader()` from `lib/api/client.ts`, as the other `lib/api/*.ts` files do.
- Share code with main only through `@desktop/*` (alias for `../src/*`). Today that is `AppType` and `shared/session-id`. Import nothing else from `src/main` or `src/renderer`.

## Signed-in state

- The dashboard works both in the desktop and in a plain browser tab, and `isServedByDesktop()` (`lib/api/auth.ts`) tells them apart: only the desktop answers `/api/auth/status` with something other than 404. Branch on that, not on the user agent.
- Inside the desktop, the user comes from `/api/user/profile`. In a browser tab it comes from `localStorage` key `whisper_user`, read and validated by `lib/api/user-info.ts`.
- In `useAuth`, `mode: "webapp"` means "signed in", not "running in a browser". The uid `default_user` is the signed-out desktop user and counts as not signed in.

## Look: tokens only

- `app/theme.css` is the one place for colors, radii, shadows, type roles and motion. `globals.css` imports it and defines no values. `DESIGN.md` lists every value and token; read it before changing a look, and change it in the same commit as `theme.css`.
- Pages and `components/` (outside `components/ui/`) write no hex, `hsl()`, Tailwind palette class (`text-gray-500`), arbitrary shadow, or pixel radius. They use token classes (`bg-canvas`, `text-ink-subtle`, `rounded-lg`). `__tests__/theme.test.ts` fails on a violation. It also checks that `theme.css` keeps Kosmos's variable names and values and defines every Kosmos token that `components/ui` reads.
- `components/ui/` is Kosmos source, installed with the shadcn CLI (`components.json`, style `new-york`). Do not edit its classes; change the token value it reads. A new Kosmos part goes in with the CLI, then add any token it needs to `theme.css`.
- Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` restores the Tailwind 3 behavior. Leave those rules in.
- `lucide-react` stays on 0.294 on purpose (`pnpm-workspace.yaml` explains), so a newer icon name may not exist.

## Tests

- `pnpm test` at the root runs this folder as the Vitest project `whisper_web` (jsdom). It never opens Electron.
- Tests do not mock `client`. `vitest.setup.ts` starts MSW (`__tests__/support/desktop.ts`) with one handler for every `/api/*` call that forwards to `answerApi` in `__tests__/support/fixture.ts`, a fake of the desktop's API. A route the fake does not answer fails the test with "no MSW handler knows". When a page calls a new route, teach `answerApi` that route.
- Tests change the fake desktop through the exported `desktop` object before rendering. It resets after each test.
- `fixtureState()` and `FIXTURE_NOW` (2026-01-15T12:00:00Z) are a fixed dataset meant to give the same pages on every run, for dashboard screenshots. Keep it stable: `__tests__/fixture.test.ts` pins it.

## Style rules that lint does not cover

- `reportError({ context, error })` in `lib/report-error.ts` is the only place that logs to the browser console; the dashboard has no logger.
- Functions take one object argument. The shadcn-style `components/ui/` files keep their own signatures.
