# Spec: Steps 4a-2 and 4b-2, the new main structure and the dashboard API in main

Status: resolved
Label: ready-for-agent

Steps 4a-2 and 4b-2 of [Order of the work](../whisper-cleanup/issues/07-work-order.md), from the [Whisper cleanup map](../whisper-cleanup/map.md), run as one spec (owner, 2026-11-28). They share one spec because 4b-2 needs the Hono server that 4a-2 builds. Once that server exists, the dashboard track runs in parallel with the rest of 4a-2. Decisions come from [Code structure for main and preload](../whisper-cleanup/issues/15-main-code-structure.md), [whisper_web cleanup scope](../whisper-cleanup/issues/18-whisper-web-cleanup.md), [Which tests to delete](../whisper-cleanup/issues/09-which-tests-to-delete.md) and `CODING_STANDARDS.md` at the workspace root. The spec starts from the state recorded in [Spec: Steps 4a-1 and 4b-1](../step-4a1-4b1-typescript-and-dashboard/spec.md), whose tickets 04-07 list the bugs kept for this step.

## Problem Statement

After 4a-1, main and preload are strict TypeScript, but the code keeps the shape it had as JavaScript. That shape makes the next steps risky: the React UI (step 6), direct-to-Soniox (step 7), and any change an agent makes.

- **Services find their own dependencies.** `askService`, `listenService`, `sttService`, `summaryService`, `settingsService` and `shortcutsService` are module-level singletons. They import one another, `authService` and `windowManager`, and reach for windows themselves. A test cannot hand a service a fake database or fake windows, so the old tests replace modules with `vi.mock`. Those tests pass even when the real wiring breaks.
- **Two import cycles remain.** One is 7 modules around `windowManager`. The other is `authService` and the user repository, through the repository `index` layers. Each `index` file always picks SQLite and asks `authService` for the user id.
- **Window requests travel by string.** `internalBridge` is a global `EventEmitter` with string event names. `featureBridge` and `windowBridge` register every IPC handler in two large files, away from the feature they serve.
- **`index.ts` does too much.** It has 836 lines: startup, deep links, sign-in from the browser, auto-update, two web servers and the dashboard's data requests.
- **The dashboard runs on two servers and a string protocol.** `whisper_web/backend_node` is an Express app with its own build, on one random port. A second Express server in `index.ts` serves the pages on another port. Main writes `runtime-config.json` so the pages can find the API. CORS and four `whisper_*` port and URL variables exist only for that split. The Express routes ask main for data through `web-data-request` string messages on an `EventEmitter`. The dashboard's `lib/api.ts` (620 lines) has hand-written types that nothing checks against the routes.
- **The dashboard fakes its data in app code.** `lib/devMock.ts` (633 lines) and `NEXT_PUBLIC_DEV_MOCK` sit inside the pages, `AuthGuard`, `lib/api.ts` and `lib/auth.ts`. Its session lengths come from `Math.random()`, so the activity screenshot changes on every run.
- **Known bugs were kept on purpose** until `windowManager` and the services change shape:
  - two `Object has been destroyed` errors when the app quits during a window fade-out;
  - a late `close` from an old relay socket tears down a new Listen session;
  - `./response.txt` is written on every analysis round;
  - the `previousResponse` and `nextResponse` shortcuts do nothing but still take those keys from other apps;
  - `update-downloaded` sends an undefined version, date and name;
  - closing Ask drops `useScreenCapture` and the search fields from its state;
  - `definedTerms` and `detectedQuestions` are never filled.

## Solution

Main takes the structure chosen in [Code structure for main and preload](../whisper-cleanup/issues/15-main-code-structure.md), one change at a time:

- Each service is built by a factory that receives its dependencies.
- Only `windowManager` touches windows.
- Repositories sit directly on the typed database.
- `auth` becomes a small module.
- Each feature registers its own IPC channels.
- `internalBridge` and the two bridge files are deleted.
- `index.ts` is split into a composition root (the one startup file that builds every service and wires them together), deep links, auto-update and the web stack.

The service tests are rewritten to drive the real services through their public methods, on a real in-memory database. The kept bugs are fixed, each with a test that failed first.

The dashboard API moves into main as one Hono app. Hono is a small TypeScript web framework with zod validation and a typed client. The same app, on one port, serves both the dashboard pages and `/api/...`, at the same URLs as today. Its routes take main's repositories directly, and every route is tested through `app.request()`. The dashboard then calls the API through Hono's typed client at relative `/api/...`. A route and a page that disagree now fail at type-check. `lib/api.ts` is split per feature. These all go: `runtime-config.json`, CORS, the four port and URL variables, `whisper_web/backend_node/` and `devMock.ts`.

Nothing the user sees changes, except that the kept bugs no longer happen.

## User Stories

### Services and dependencies

1. As an agent, I want each service built by a factory that names its dependencies, so that I can see from one signature what a service needs.
2. As an agent, I want one composition root that builds every service and wires them together, so that the app's object graph is in one file.
3. As an agent, I want no service to import another service, so that changing one service cannot break the import order of another.
4. As an agent, I want the two import cycles gone, so that the bundle's import order no longer matters and dynamic `import()` workarounds can be deleted.
5. As a test author, I want to hand a service a real in-memory database, a recorder for windows and fakes only for WhisperAPP and the relay, so that a test runs the real logic.
6. As an agent, I want `askService` to receive Listen's conversation history as a dependency, so that Ask no longer loads `listenService` through a dynamic import.

### Windows

7. As an agent, I want only `windowManager` to touch `BrowserWindow`, so that every window bug has one place to look.
8. As a service, I want a small `windows` dependency (send an event to a window, show, hide, move), so that I can talk to the UI without knowing how windows are made.
9. As a test author, I want to pass a recorder as `windows` and assert on the events it received, so that I can check what the UI would be told without opening a window.
10. As an agent, I want `windows` sends typed from the IPC list's events, so that a wrong channel or payload fails at type-check.
11. As an agent, I want `internalBridge` deleted, so that no window request travels as a string event.
12. As a user, I want quitting the app during a window fade-out not to throw `Object has been destroyed`, so that quitting is clean.

### Repositories and auth

13. As an agent, I want one repository per table group directly over the typed `better-sqlite3` database, without the `index` layer, so that there is one file per data job.
14. As a service, I want to pass the user id to a repository, so that repositories never ask `auth` who is signed in.
15. As a test author, I want repositories to run on SQLite `:memory:` with the real schema, so that the database tests check real SQL.
16. As an agent, I want `auth` to do four jobs (who is signed in, sign-in from the browser link, sign-out, a notice when the user changes), so that sign-in is small enough to read in one sitting.
17. As a service, I want to receive the current user from the composition root, not by importing `auth`, so that `auth` has no dependents to break.
18. As a user, I want sign-in, sign-out and switching accounts to work as today, so that nothing changes for me.

### IPC

19. As an agent, I want each feature to register its own IPC channels next to its service, so that a feature's channels and its logic change together.
20. As an agent, I want `featureBridge` and `windowBridge` deleted, so that no file registers channels for features it does not own.
21. As an agent, I want `src/shared/` to import nothing from main, so that the dependency runs one way: main and preload depend on shared.
22. As the Lit UI, I want `window.api` unchanged, so that the renderer keeps working until step 6.
23. As an agent, I want every channel still parsed with its zod schema before its handler runs, so that the 4a-1 guarantee holds after the move.

### Startup, deep links, auto-update

24. As an agent, I want `index.ts` split into the composition root, `deepLinks`, `autoUpdate` and `webStack`, so that each job has one file.
25. As a user, I want sign-in from the browser link, the personalize link and the single-instance focus to work as today, so that deep links still open the app.
26. As a user, I want the update notice to show the real version of the downloaded update, so that I know what I am installing.
27. As an agent, I want the single-instance lock still taken before anything else loads, so that a second launch still only focuses the first.

### Listen and Ask bugs kept from 4a-1

28. As a user, I want a quick Done then Listen, or a relay retry, not to break the new session's audio, so that Listen works when I restart it fast.
29. As a user, I want the app not to write `response.txt` into whatever folder it runs from, so that it leaves no stray files.
30. As a user, I want the `previousResponse` and `nextResponse` keys free for other apps, since those shortcuts do nothing in Whisper.
31. As a user, I want Ask's screen capture and web search settings kept after I close and reopen Ask, so that the window does not forget them.
32. As an agent, I want the never-filled `definedTerms` and `detectedQuestions` deleted from the Ask context, so that the code does not pretend to send data it never has.

### Dashboard API in main (Hono)

33. As an agent, I want the dashboard API as one Hono app in main's `webStack`, so that it has no separate package or build.
34. As a dashboard user, I want the pages and `/api/...` served from one address on one port, so that the dashboard keeps working without a config file to find the API.
35. As a dashboard user, I want every URL, status code and response body the same as today, so that nothing changes in the dashboard.
36. As an agent, I want each route to call main's typed repositories and services directly, so that the `web-data-request` string messages and their per-channel parsing in `index.ts` go.
37. As an agent, I want every route's input (params, query, body, the `X-User-ID` header) parsed with zod, so that the API follows "parse at the boundary".
38. As a test author, I want each route tested through `app.request()` on a real in-memory database, so that a route test runs the real route, its validation and its SQL.
39. As an agent, I want `whisper_web/backend_node/`, its build step, `express`, `@types/express` and `cors` deleted, so that one framework serves the dashboard.
40. As an agent, I want the web stack to keep listening only on `127.0.0.1` on a free port, so that the dashboard stays local to the Mac.
41. As a user, I want "open dashboard" to open the same pages in my browser, so that the entry point does not change.

### Dashboard on the typed client (4b-2)

42. As a dashboard developer, I want the pages to call the API through Hono's typed client at relative `/api/...`, so that a route change that breaks a page fails at type-check.
43. As an agent, I want `lib/api.ts` split per feature (conversations, user, presets, auth status) on the typed client, so that each page imports only what it uses.
44. As an agent, I want the dashboard's hand-written response types replaced by types derived from the routes, so that the two cannot drift.
45. As an agent, I want `runtime-config.json`, its fetch, `__resetApiTestState` and the four `whisper_*` port and URL variables deleted, so that nothing is left of the two-server split.
46. As an agent, I want `devMock.ts` and `NEXT_PUBLIC_DEV_MOCK` deleted from app code, so that no fake data ships in the pages.
47. As a test author, I want the MSW handlers' data typed from the Hono routes, so that a fake that no longer matches the server fails at type-check.
48. As the owner, I want the dashboard screenshots to use fixed fake data, not `Math.random()`, so that two runs of the screenshot script produce the same images.
49. As a dashboard user, I want the 10 dashboard pages to look the same as their step-3 screenshots, so that nothing visible changes.

### Running the work

50. As the owner, I want the dashboard track (Hono, then 4b-2) to run in parallel with the rest of 4a-2 once the shared groundwork is in, so that the step finishes sooner.
51. As an agent, I want type-check, lint and Vitest run after every ticket, and the full Electron suite once at the end of the spec (dev and packaged), so that a break points at one change without the windows taking the owner's screen all day.
52. As the owner, I want every ticket branch merged into one integration branch, and that branch to go to `dev` as one PR merged only when I say, so that `main` and releases stay untouched until step 9.

## Implementation Decisions

### Order and tickets

- **One change at a time** ([Code structure for main and preload](../whisper-cleanup/issues/15-main-code-structure.md), 4a-2), so that a break points at one cause. Each ticket builds and passes on its own.
- **Groundwork first, blocking everything:**
  1. **Folders.** A mechanical move, with no logic change. It runs alone, because every later ticket touches the moved files.
  2. **Repositories without the `index` layer.** Services pass the user id. This breaks the `auth` cycle and gives the Hono routes their repositories.
- **Then two tracks in parallel:**
  - **Main structure:**
    - the `windows` dependency, with `internalBridge` deleted and the `windowManager` bugs fixed;
    - then the small `auth` module;
    - then factories, the composition root and per-feature IPC, one feature at a time (`settings` and `shortcuts`, `ask`, `listen`). Each feature's ticket rewrites that feature's tests at seam 2 and fixes that feature's kept bugs;
    - last, the `index` split, with `featureBridge` and `windowBridge` deleted and `shared` no longer importing main.
  - **Dashboard:**
    - the Hono `webStack` in main, on one port, with route tests, and `backend_node` deleted;
    - then 4b-2, the dashboard on the typed client, with `api.ts` split and `runtime-config.json`, the variables and `devMock.ts` deleted.
- **End:** code review, fixes, then the Electron suite and the dashboard screenshots once.
- `/to-tickets` sets the exact cut and each ticket's model.
- **Branches:**
  - The integration branch is `step-4a2-4b2`, from `dev` after PR #15 merged.
  - Ticket branches merge into the integration branch. It goes to `dev` as one PR, merged only when the owner says. Nothing goes to `main`.

### Folders

- **The `features/` level goes.** Main has one folder per feature directly under `src/main/`: `ask`, `listen` (with `stt` and `summary` inside), `settings`, `shortcuts`, `window`, `webStack`.
- **`features/common/` is split by job:** `auth`, `db` (the client, the schema, the initializer and the shared `session`, `user` and `preset` repositories), `config` (env and the settings file), `llm`, `permissions`, and the logger.
- **`ipc/`** keeps the typed helper.
- **File names keep today's style.** The kebab-case renames are a separate effort and should start after this spec, so the two do not collide.
- **Tests mirror the new folders.**

### Services and the composition root

- **Each service is a factory taking one object of dependencies**, for example `createAskService({ db, llm, windows, currentUser, listenHistory })`. It returns the service's public methods.
  - No service imports another service, `auth`, `windowManager` or a module-level singleton.
  - A value read from `electron-store` or `config.json` arrives as a dependency too.
- **The dependency types are derived from what they stand for** (`Pick<ListenService, 'getConversationHistory' | 'getCurrentSessionData'>`, the repository's `ReturnType`), not written as new interfaces.
- **The composition root builds everything in dependency order at startup.** It is the only file that knows every service. It runs after the single-instance lock and the env parse, as `entry.ts` does today.
- **The cycles end with the singletons.** Every dynamic `import()` and `require` that existed only to dodge a cycle is deleted.

### Windows

- **`windowManager` is the only module that imports `BrowserWindow`** or reads `windowPool`. The layout and movement managers stay its private helpers.
- **The `windows` dependency** is a small object: `send({ window, channel, args })`, typed by the IPC list's events, plus the show, hide, move and resize requests that the services and shortcuts make today through `internalBridge` or `windowPool`. A send to a closed or destroyed window is dropped and logged at debug level.
- **The two `Object has been destroyed` errors** are fixed where `windowManager` runs a fade-out or a layout update on a window that quit has already destroyed. A test reproduces each one first, with the Electron stand-in.
- **`internalBridge` is deleted.**

### Repositories and auth

- **The `index` layer of each repository is deleted.** Each table group has one repository made from the typed `better-sqlite3` database (`createSessionRepository({ db })`). Its methods take the user id where today's `index` added it.
- Row parsing with zod stays as in 4a-1. The schema stays the source of the tables.
- **`auth` keeps four jobs:**
  - who is signed in (a `currentUser()` read);
  - sign-in from the browser link;
  - sign-out;
  - a notice when the user changes (subscribe and unsubscribe).
- **Everything else in `authService` moves out:**
  - Broadcasting the user state to windows goes to the composition root, through `windows`.
  - The profile and quota reads go to the feature that shows them, or to `auth`'s sign-in when it only refreshes the stored user.
  - The WhisperAPP HTTP calls stay parsed with zod.
- **Sessions and stored-user behaviour stay as today.** That covers sign-in, sign-out, the electron-store user and the dashboard's user sync. The 4 smoke tests and the auth route tests check it.

### IPC

- **The one list stays in `src/shared/ipc.ts`**, with the same channels, kinds and schemas. Preload still imports it for types only.
- **The list owns its types.** Each `result` and event payload type the list needs (`AskState`, `StrandedSessionInfo`, the permission results, and the rest) is defined in `shared`, as a zod schema or a type, and main implements it. `shared` imports nothing from main.
- **Each feature has an `ipc` module** that registers its channels through the typed helper and receives its service, for example `registerAskIpc({ askService })`. The composition root calls each one.
- **`featureBridge` and `windowBridge` are deleted.**
- **Unchanged:** payload parsing, the rejection on a failed parse, `window.api`'s shape (still pinned by the preload test), and the two dead events kept for the Lit UI.

### Startup, deep links, auto-update

- **`index.ts` becomes the composition root and the app lifecycle** (ready, activate, quit).
- **`deepLinks`** owns protocol registration, the custom URL handler, the sign-in callback and the personalize link.
- **`autoUpdate`** owns electron-updater. The `update-downloaded` event reads the version, date and name from the one info object electron-updater passes, and sends them.
- **`webStack`** owns the dashboard server.
- **`entry.ts`** keeps taking the lock first.

### Kept bugs fixed in their features

Each fix starts with a test that fails on today's code.

- **Listen.** A relay socket's `close` only tears down state that the same socket owns, so a late close from an old socket leaves the new session alone. `writeDebugLog` and `./response.txt` are deleted. `definedTerms` and `detectedQuestions` are deleted from the context that Ask receives.
- **Shortcuts.** `previousResponse` and `nextResponse` are no longer registered.
  - Their stored keys and the shortcut settings window stay as they are until step 6, if removing them would change that window.
  - The six screenshots decide.
- **Ask.**
  - One function builds the initial Ask state.
  - Closing Ask resets through it, so `useScreenCapture` and the search fields keep their defaults.
  - The state type then has no optional fields.
  - The text-only retry after any error with a screenshot stays as it is, since it is today's behaviour.

### Dashboard API in main (Hono)

- **One Hono app in `src/main/webStack/`, served by `@hono/node-server` on `127.0.0.1`** at a free port chosen as today. On one port it serves:
  - the routes under `/api/...`;
  - the static Next export, from the same path as today in dev and packaged.
- **Hono is the latest stable release.** Route input is validated with zod through Hono's validator middleware.
- **Routes are ported one to one** from `backend_node`: auth status; user profile, find-or-create and batch; conversations (list, meetings, questions, create, rename, delete, stats, search, search page, details); presets (list, update).
  - Each route keeps its URL, method, status codes and JSON body.
  - Each calls the repositories and services directly, as `index.ts`'s web-data handlers do today.
  - The owner check (`isCurrentUsersSession`) moves with them.
  - The `X-User-ID` header and its `default_user` fallback stay as today.
- **The app is made by a factory** (`createWebApp({ repositories, ..., staticDir })`). Tests build it with an in-memory database and no static folder.
- **The route types are exported for the dashboard.** The app is built with chained route definitions, so that its `AppType` carries every route's input and output. The dashboard imports that type with `import type` only, so no main code enters the dashboard bundle.
- **Until 4b-2 lands:**
  - `/runtime-config.json` is served by the same app and points at its own origin, so today's dashboard keeps working.
  - The four `whisper_*` variables stay set.
- **Deleted:**
  - `whisper_web/backend_node/`, its `dist` and its build;
  - the `web-data-request` handlers, the `eventBridge` and the second server in `index.ts`;
  - `backendNode.d.ts`;
  - root `express`, `@types/express` and `cors`;
  - `prepare-dev.js`'s `backend_node` build. If nothing else is left in that script, it goes too.
- **"Open dashboard" opens the same URL.** The address comes from what the web stack returns at startup, not from environment variables.

### Dashboard on the typed client (4b-2)

- **One typed client, Hono's `hc<AppType>`, at a relative base,** in `lib/`. One module per feature on top of it: `conversations`, `user`, `presets`, `auth`. Each keeps today's function names and object arguments where pages call them, so that page code changes only in its imports.
- **Response types come from the client** (`InferResponseType` or the zod schemas). The hand-written copies in `lib/api.ts` and `backend_node/types` are deleted.
- **Deleted:**
  - `runtime-config.json` and its fetch, and `__resetApiTestState` with its call in `vitest.setup.ts`;
  - the four `whisper_*` variables in main and the dashboard;
  - CORS, which nothing needs with one origin.
- **`devMock.ts` and `NEXT_PUBLIC_DEV_MOCK` are deleted from app code** (pages, `AuthGuard`, `lib/auth.ts`, `lib/api.ts`, `.env.example`).
  - The fake data moves into one typed fixture module used by two consumers: the MSW handlers in tests, and the dashboard screenshot script.
  - The script answers `/api/...` with Playwright's request routing against `next dev`.
  - The fixture's values are fixed, with no `Math.random()`.
- **Screenshots are re-baselined once, only where the data changes.** The step-3 script and pixel diff are updated to the fixture. Where a page's numbers change because the random values became fixed (the activity total), that one image is re-baselined. The ticket records why, with the diff image. Any other difference is a bug.
- **The MSW handlers in `__tests__/support/` answer relative `/api/...`.** Their responses are typed from the route types, and unknown requests still fail the test.

### Logs and config

- **New code logs through the logger**, with the ids in scope, as in 4a-1. The Hono app logs each failed request with its method, path and status.
- **`env.ts` keeps its variables.** The four `whisper_*` variables were never in it: they were set at runtime, and they go as described above.

## Testing Decisions

The seams match [Which tests to delete](../whisper-cleanup/issues/09-which-tests-to-delete.md). The owner confirmed them on 2026-11-28.

- **A good test checks only what a user or caller sees:**
  - an event sent to a window;
  - a saved session;
  - a streamed answer;
  - a route's status and body;
  - a page's text after its API answers.

  It runs the real service, route or page. It fakes only what cannot run on the Mac in a test: WhisperAPP (the `llm` and auth HTTP calls), the STT relay, macOS permissions and screen capture, and Electron's windows through the `windows` recorder. It never replaces the module under test with `vi.mock`.
- **Seam 1, the Electron app through Playwright.**
  - It is the 14-test suite (4 smoke, 6 screenshots, 4 fake-server), unchanged in what it checks.
  - It runs once at the end of the spec, after the code-review fixes, in dev and on the packaged build. A failing test may be rerun alone once (map, "When the Electron suite runs").
  - The shortcuts ticket also runs the six screenshots once, since it decides whether the shortcut settings window changes.
- **Seam 2, services through their public methods.**
  - Each feature's factory ticket rewrites that feature's old tests at this seam:
    - `askService` and `askService.webSearch`;
    - the five crash-recovery files;
    - `settingsService`;
    - `summaryService.smartTrigger`;
    - `sttService`;
    - `screenshotWindow`.
  - Each test builds the service with the real repositories on SQLite `:memory:`, a `windows` recorder, and fakes of the same type for `llm` and the other external dependencies.
  - A check the new tests cover is deleted with its mocks. `bridges.test` goes with the bridges, and its checks move to the per-feature `ipc` tests.
  - The counts are recorded against the start (main 269, dashboard 62), with each deleted test named.
- **Seam 2, the dashboard API through `app.request()`.**
  - Every route is tested on a real in-memory database with the real schema, for its status, its body and its validation errors.
  - The tests are written against today's `backend_node` behaviour (status codes, shapes, paging with `nextOffset`, 404 `User not found`) before the old app is deleted, so that the port is checked against the old.
- **Seam 3, dashboard pages through Testing Library with MSW.**
  - The login, activity and settings tests from 4b-1 stay green through 4b-2.
  - Only their handlers and imports change: relative URLs, route-typed data, no runtime config.
- **Dashboard by eye.** After each dashboard ticket, the screenshot script and the pixel diff, against the `dashboard-after-*` images. This is not part of the automated suite.
- **After every ticket,** `pnpm type-check`, `pnpm lint` and `pnpm test` pass. `pnpm lint` is whatever the oxlint effort has set up by then. A ticket follows `CODING_STANDARDS.md` whether or not a rule checks it yet, and adds no lint rules.
- **Prior art:**
  - `tests/integration/listen/listenSession.test.ts` and `tests/support/fakeRelay.ts`: real services on `:memory:`, a fake only at the relay;
  - `tests/unit/ipc/` for the typed helper;
  - `tests/unit/preload/preload.test.ts` pins `window.api`;
  - `whisper_web/__tests__/support/desktop.ts` and `vitest.setup.ts` for MSW;
  - `../step-2-3-safety-net-upgrades/assets/` for the screenshot script and pixel diff.

## Out of Scope

- **The renderer in React and TypeScript**, the UI's direct `fetch` calls to WhisperAPP (point 9 of the code structure), and Kosmos components in the app and the dashboard: step 6.
- **Direct-to-Soniox** and `STT_RELAY_URL`'s Railway default: step 7. `sttService` gets its factory here, but its relay protocol does not change.
- **Lint setup (oxlint) and the kebab-case renames:** each is its own effort (owner, 2026-11-28).
- **Error reporting:** [Error reporting from the desktop app](../whisper-cleanup/issues/20-error-reporting.md) is still to be decided. It can be decided in parallel with this spec, but nothing here sends errors off the Mac.
- **Changing what the dashboard API trusts.** The `X-User-ID` header stays as today; tightening it would change behaviour.
- **Ask's text-only retry rule** stays as it is today.
- **Filling `definedTerms` and `detectedQuestions` for real** would be a new feature.
- **Build and release scripts in TypeScript**, and running the Electron suite in CI.
- **Any release, deploy or push to `main`:** step 9.

## Further Notes

- **Risk: the composition root changes startup order.** Today each singleton runs its top-level code when it is first imported. With factories, the composition root decides the order. The 4 smoke tests and the packaged run catch a broken startup. Each factory ticket checks `pnpm dev` starts, through the smoke tests at the end, and through the type-check of the wiring before that.
- **Risk: a route that differs from `backend_node`.** The route tests are written against the old app before it is deleted. The dashboard page tests and screenshots then check the pages.
- **Risk: the dashboard type-checks against main's code.** The `import type` of `AppType` pulls main's types into `whisper_web`'s type-check. `whisper_web`'s tsconfig must resolve them without bundling them. If the strict options of the two projects clash, the shared base config already makes them the same.
- **Risk: the two tracks touch shared files**: root `package.json`, `pnpm-lock.yaml`, and the composition root, when the web stack is wired in. Each ticket merges the integration branch tip before it reports done, and re-runs `pnpm install`.
- **The branch base:** `step-4a2-4b2` starts from `dev` at 65da816, the merge of PR #15 (steps 4a-1 and 4b-1).
- `/to-tickets` cuts this spec into tickets in `issues/`, each with its model.
- **Behaviour changes kept on purpose.** The code review found these beyond the kept-bugs list. Each is recorded in its ticket, and each stays, because undoing it would bring back a bug or a second code path:
  - Ticket 04: switching from user A to user B sends `user-state-changed`, so the header shows B at once (before, it showed A until a reload). The notice now fires on a change of uid, which is the fix.
  - Ticket 04: a refused sign-in's `auth-failed` carries WhisperAPP's message (for example `Session not found`) instead of a zod dump of the error answer.
  - Ticket 12: `app:update-available` is sent once, not twice, and the second `checkForUpdates()` is gone. The two came from two listener sets on the same updater; one set is what fixes the `undefined` version.
  - Ticket 09: `PUT /api/presets/:id` with no body answers 200 with no change (before 500), since Hono reads a missing JSON body as `{}`. The dashboard always sends a body.
  - Ticket 09: `GET /` serves the dashboard page instead of `{ message: 'whisper API is running' }`, since the pages and the API now share one origin. Nothing read that message.

## End-of-spec run (ticket 14, 2026-11-28)

type-check 0; `pnpm test` 0 with 479 tests in 46 files (main 414 in 36, dashboard 65 in 10); `pnpm web:lint` 0; `pnpm lint` 2 (no root ESLint config, left to the oxlint effort, as in the last spec); `pnpm run build:all` 0. Electron suite 14 of 14 in dev and 14 of 14 on the packaged build (`pnpm run package:e2e`, `WHISPER_E2E_APP=packaged`), no rerun needed. Dashboard screenshots: 9 of 10 pages identical to the step-3 images (`10-download` 5 pixels, 10 levels at most, not visible); `03-activity` differs only in the meeting-time total, now fixed data instead of `Math.random()`, re-baselined once with the diff in step-3 `assets/dashboard-diff-step14-03-activity-fixed-data.png`. Two runs of the script are identical except those 5 pixels of `10-download`. Resolved 2026-11-28.
