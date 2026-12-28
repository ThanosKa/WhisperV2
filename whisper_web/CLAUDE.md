# Dashboard (`whisper_web`)

The dashboard is a Next.js 16 / React 19 site (package `whisper-web`) that the desktop app shows inside its header window: activity, session details, personalize, settings and login. It is not a deployed site.

## How it runs

- `next.config.mjs` sets `output: "export"`, so `pnpm build:web` (from the repo root) writes a static site to `whisper_web/out/`. There is no Next server, so no server components, route handlers or rewrites.
- Main serves `out/` and `/api/...` on one random localhost port (`src/main/dashboard/`: `start-dashboard.ts` picks the folder, `dashboard-app.ts` builds the Hono app). Every call from the dashboard is therefore a relative `/api/...` URL.
- `pnpm dev` here starts `next dev`, which has no `/api`. To see a change in the real app, run `pnpm build:web` and then `pnpm dev` at the root; `scripts/prepare-dev.js` builds the site once if `out/index.html` is missing, and does not rebuild a stale one.
- Pages are static, so every page is `"use client"` and reads data in effects. Dynamic ids go in the query string (`app/activity/details/page.tsx`), not in a path segment.

## The API is typed from main

- `lib/api/client.ts` builds a Hono RPC client, `hc<AppType>("/")`, with `AppType` imported from `src/main/dashboard/dashboard-app`. A route change in main changes the types here, and `pnpm typecheck` at the root catches it (the `types:web` step).
- Response types come from `InferResponseType` on that client (`lib/api/types.ts`), never hand-written.
- Share code with main only through `@desktop/*` (alias for `../src/*`). Today that is `AppType` and the plain modules in `shared/` (`session-id`, `session-title`, `preset`, `plan`). Test files under `__tests__/` may also import `createDashboardApp` and `@desktop-tests/support/memory-dashboard-data` (alias for `../tests/*`). Import nothing else from `src/main` or `src/renderer`.

## Signed-in state

- `lib/signed-in-user.tsx` is the one place that knows who is signed in. `SignInProvider` (in `ClientLayout`) reads `GET /api/me` once per page load into a `SignInState`: `checking`, `signedIn`, `signedOut`, `noDesktop` (404: a plain browser tab) or `failed` (any other error). Switch on `kind`, with a `never` default.
- Pages other than `/login` render inside `SignedInOnly`: they call `useSignedInUser()` and never see a missing user. Signed out and no desktop go to `/login`; a failed read shows a "Try again" screen. The login page and the sidebar read `useSignIn()`.
- The dashboard keeps no user of its own (its one cookie, `whisper-theme`, holds only light or dark) and signs no one in: the user signs in to the desktop app.

## Look: tokens only

- The look is Kosmos UI with the Soft preset. `globals.css` imports `@whisper/ui/styles/kosmos.css` (the shared package `packages/ui`), which owns every Kosmos name, light and `.dark`, from the preset its last line imports. `app/theme.css` holds only the dashboard's own tokens: the two code-block colors, the empty radio's outline and the default ring color. `globals.css` defines no colors of its own. `packages/ui/DESIGN.md` (its Dashboard section) lists every value and token; read it before changing a look, and change it in the same commit.
- Light or dark follows the system until the user picks one on `/settings` (Appearance). `lib/theme-script.ts`, run in `<head>` by `app/layout.tsx`, is the one place that sets `.dark` on `<html>`; `lib/theme.ts` stores the choice. It is a cookie, not `localStorage`, because the desktop serves the dashboard on a new port each start. Check a look change in both.
- Pages and `components/` write no hex, `hsl()`, Tailwind palette class (`text-gray-500`), arbitrary shadow, or pixel radius. They use Kosmos token classes (`bg-background`, `text-muted-foreground`, `rounded-lg`). `__tests__/theme.test.ts` fails on a violation. It also checks that `theme.css` and `globals.css` redefine no Kosmos name and declare only the four tokens above, and that Kosmos defines every token the shared components and the dashboard read.
- The Kosmos components live in `packages/ui/components` and are imported as `@whisper/ui/components/<name>` (`cn` from `@whisper/ui/lib/cn`). They are Kosmos source, installed with the shadcn CLI into `packages/ui` (`packages/ui/components.json`) or copied by hand from it, trimmed only where the repo lint bans an effect, manual memo or comment, or where the strict types or the pinned `lucide-react` force it (`packages/ui/DESIGN.md` lists each trim). To change their look, change the token value they read and leave their classes as installed.
- Tailwind 4 changed `space-x-*` and `space-y-*`; `globals.css` restores the Tailwind 3 behavior. Leave those rules in.
- `lucide-react` stays on 0.294 on purpose (`pnpm-workspace.yaml` explains), so a newer icon name may not exist.

## Tests

- `pnpm test` at the root runs this folder as the Vitest project `whisper_web` (jsdom), and the shared components' tests in `packages/ui` as the project `ui`. It never opens Electron.
- Tests use the real `client`. `vitest.setup.ts` starts MSW (`__tests__/support/msw-desktop.ts`) with one handler that forwards every `/api/*` call to the real `createDashboardApp` over the in-memory `DashboardData` (`tests/support/memory-dashboard-data.ts`). With `desktop.mode = "web"` it answers 404, as a plain browser tab gets. It also stubs what jsdom lacks and Base UI calls: `IntersectionObserver` (tests reveal the list end through it), `getAnimations` (`__tests__/support/get-animations.ts`) and `matchMedia` (always a desktop-wide window, so the sidebar never turns into its drawer; `__tests__/support/match-media.ts`).
- Tests change the desktop through the exported `desktop` object before rendering (`seedDetails` adds a session with its transcripts, messages and summary). It resets after each test.
- `pnpm break-ui:dashboard` (after `pnpm build:web`) serves the built dashboard on `http://127.0.0.1:5179` over made-up data, with a toggle for Demo, Worst case, Empty, One, 1,000+, Loading and Error (`?data=worst` keeps it over a reload). It lives in `tests/break-ui/dashboard/`, wraps `createDashboardApp`, and is never part of `out`. Check a layout change there in light, dark, at 320px and at 200% text. `markdown-samples.ts` there holds one sample of everything the Markdown renderer supports.
- `pnpm seed:dashboard --db <path> --user <account id>` writes the same made-up conversations into a copy of a `whisper.db` (`--data demo|worst|empty|one|many`, default `worst`). A second run replaces its own rows only. It refuses the installed app's data folder.
- A new route needs no test change here. Its rules go in `tests/unit/dashboard/routes.test.ts`, which runs every case on both the SQLite and the in-memory data.

## Code

- `reportError({ context, error })` in `lib/report-error.ts` is the only place that logs to the browser console; the dashboard has no logger.
- The shadcn-style components in `packages/ui/components` keep their own positional signatures.
