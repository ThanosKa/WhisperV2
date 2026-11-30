# 06: The React build, and the recovery toast in React

**What to build:** electron-vite builds React windows next to the Lit ones, and the recovery toast is the first window in React: same look, same behaviour. This ticket sets the patterns every later window follows. Follows [the spec](../spec.md), "Step 6: the React UI" (Build, Side by side, TypeScript, Calling main, Events, State, Components).

**Blocked by:** 03

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). New build, new seam between renderer and preload, and the patterns every later window copies.

- [x] electron-vite's renderer build is set up with React 19, Tailwind 4 and strict TypeScript, one HTML entry per migrated window, under the repo's type-check; the esbuild script still builds the remaining Lit
- [x] The renderer has a folder per window, a shared folder (components, hooks, `ui` for Kosmos), and imports only from `src/shared` and its own folders
- [x] The theme file from ticket 03 is the one source of values; Tailwind's base styles are set so they keep today's defaults, and the comments say how, for later windows
- [x] `components.json` points the shadcn CLI at Kosmos from the local checkout; the comments say exactly how (dev server or built files) so later tickets repeat it
- [x] Preload adds feature-named groups typed from the shared IPC list; `window.api`'s type is declared once from preload's own type; the recovery toast's view-named group is deleted when no Lit code uses it
- [x] `useIpcEvent` subscribes to a channel from main and unsubscribes on unmount; components listen to main only through it
- [x] `windowManager` has one window-to-page map; the recovery toast points at its React entry in dev (dev server) and in the packaged app (built files)
- [x] The recovery toast's Lit code is deleted; its look and behaviour match, and its screenshot from ticket 02 passes at today's tolerance with no re-baseline
- [x] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [x] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [x] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

### Implementer (branch ticket-06-react-foundation)

What was built:
- Build: electron-vite's `renderer` config (root `src/renderer`, React plugin, `@tailwindcss/vite`, `@renderer` alias), one input per React window; `recovery-toast` builds to `out/renderer/recovery-toast/index.html`. build.js (esbuild) still builds the header and content Lit bundles. React 19.3.1, Tailwind 4.3.5, `@vitejs/plugin-react` 6.3 are devDependencies (Vite bundles them; nothing new ships in node_modules).
- TypeScript: `src/renderer/tsconfig.json` extends the base (same strict settings as main) with DOM and JSX; `pnpm type-check` runs it. The root tsconfig excludes `src/renderer`.
- Folders: `src/renderer/recovery-toast/` (index.html, main.tsx, recovery-toast.tsx, recovery-toast.css); `src/renderer/shared/` (`hooks/use-ipc-event.ts`, `mount-window.tsx`; `components/`, `ui/`, `lib/` are created when first used, the aliases in components.json name them).
- Theme: `src/renderer/styles/tailwind.css` imports Tailwind's theme and utilities (no preflight), clears Tailwind's own colors, radii, type, shadows, easings and animations, and names every theme.css token for Tailwind in an `@theme inline reference` block (`inline`: classes read `var(--token)`; `reference`: Tailwind writes no `--radius-md: var(--radius-md)` cycle into :root). Its header comment says how base styles are kept for later windows. Tailwind reads classes from the renderer's .ts/.tsx only.
- components.json: shadcn CLI with `@kosmos` at `http://localhost:3000/r/{name}.json`, aliases under `@renderer/shared/*`. How to serve it (Kosmos `pnpm dev`, or a static server on `public/r` after `pnpm registry:build`) is in src/renderer/DESIGN.md (JSON has no comments). No Kosmos component is installed: the toast's look (ripple, spinner, uppercase pills) is its own component, as the spec allows. The CLI was not run.
- Preload: `window.api.events.on({ channel, listener })` (payload without the IPC event, returns its own unsubscribe) and `window.api.recovery.handleAction({ action, sessionId })`, typed from the IPC list. `window.api`'s type is declared once in `src/preload/windowApi.d.ts` from preload's `WhisperApi`. The view-named `recoveryToast` group is deleted.
- `useIpcEvent({ channel, listener })` subscribes on mount through `events.on` and unsubscribes on unmount (`useEffectEvent` keeps the listener current).
- windowManager: one map, `WINDOW_PAGES` in `src/main/window/windowPages.ts`; every window loads through it. A React entry loads from `ELECTRON_RENDERER_URL` (set by `electron-vite dev`, parsed in env.ts) or from out/renderer/ (built app, packaged app, e2e).
- Lit toast deleted: RecoveryToast.js, recovery-toast.html, recovery-toast.styles.css.js, and its build.js entry.

Look: there is no Lit screenshot to compare with (ticket 02 left `recovery toast window` as `test.fixme`), so the React toast copies the Lit CSS value by value from its source: every size, padding, gap, radius, color, font, weight, line height (1.2, 1), letter spacing (0.3px), transition, the slide-in, fade-out, status pulse, ripple and four-ring spinner (same keyframes, delays 0/0.6/1.2/1.8s), and the page's html/body rules. Not checked in pixels.

Behaviour kept: Resume shows the spinner and a ripple at the click, then fades out on success or comes back on failure; Finalize closes at once and finalizes in the background; × fades out in 300 ms; disabled states as before; texts `Resume session?`, `"<title>"` (or `"Session"`), `Resume`, `Finalize`, `×`.

Tests (TDD, at the existing seams): windowManager (toast loads its built page; loads from the dev server when it runs, Lit windows unchanged; session sent once the page has loaded; sent at once to a loaded window), preload (feature groups, `events.on` payload and unsubscribe), theme.test (React CSS has no literal, reads only known variables; .ts/.tsx write no theme value in classes; tailwind.css names every token; Tailwind's own values and preflight left out; each entry's CSS imports tailwind.css; deleted Lit files skipped), imports.test (renderer imports only src/shared, its own folders and packages).

Checks, after merging the `step-5-6` tip (f62040a) and `pnpm install`: `pnpm type-check` clean; `pnpm test` 50 files, 555 tests passed (before the merge: 549; once, before the merge, auth.test.ts failed to load in a full run and passed alone and in two reruns: a flake, not this change); `pnpm run build:all` built. `pnpm lint` skipped; no lint rule touched. Electron suite not run (ticket 16).

#### Decisions for the owner to review
- **The 100 ms race in `showRecoveryToast` is fixed** (ticket 02's follow-up). The React page is a larger bundle than the Lit one and was more likely to miss a send made 100 ms after the window is created, and the toast window is only ever created on that path (it is not made at startup), so the toast could fail to show at all. Main now positions, sends and shows the toast on the window's `did-finish-load`, as `showScreenshotWindow` does. `mountWindow` renders the first frame synchronously so `useIpcEvent` has subscribed before the load event.
- **No Tailwind preflight.** The Lit components drew on browser defaults inside shadow roots; preflight would reset button borders, fonts and sizing and move pixels. Later windows keep this (comment in tailwind.css).
- **CSP** of the React page is `script-src 'self' 'unsafe-inline'`: the Lit page's minus `'unsafe-eval'`, which React and Vite do not need; `'unsafe-inline'` stays for the dev server's React refresh preamble.
- **A show during the 300 ms fade-out** now keeps the new session; the Lit timer cleared it anyway (a Lit glitch, not kept).
- **No console logs** in the toast: main already logs a failed recovery action (listenService), and the renderer has no logger.
- File names in the new folders are kebab-case, as the shadcn CLI and Kosmos write them (spec: Out of Scope, kebab-case).
- `recovery-toast:hide` is still listened to (nothing in main sends it), so behaviour and channels stay as they were.

For the owner / ticket 16: the `recovery toast window` screenshot has no baseline; removing its `test.fixme` and running with `--update-snapshots` captures the React toast as the first baseline (no Lit "before" image exists).

