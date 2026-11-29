# 06: The React build, and the recovery toast in React

**What to build:** electron-vite builds React windows next to the Lit ones, and the recovery toast is the first window in React: same look, same behaviour. This ticket sets the patterns every later window follows. Follows [the spec](../spec.md), "Step 6: the React UI" (Build, Side by side, TypeScript, Calling main, Events, State, Components).

**Blocked by:** 03

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). New build, new seam between renderer and preload, and the patterns every later window copies.

- [ ] electron-vite's renderer build is set up with React 19, Tailwind 4 and strict TypeScript, one HTML entry per migrated window, under the repo's type-check; the esbuild script still builds the remaining Lit
- [ ] The renderer has a folder per window, a shared folder (components, hooks, `ui` for Kosmos), and imports only from `src/shared` and its own folders
- [ ] The theme file from ticket 03 is the one source of values; Tailwind's base styles are set so they keep today's defaults, and the comments say how, for later windows
- [ ] `components.json` points the shadcn CLI at Kosmos from the local checkout; the comments say exactly how (dev server or built files) so later tickets repeat it
- [ ] Preload adds feature-named groups typed from the shared IPC list; `window.api`'s type is declared once from preload's own type; the recovery toast's view-named group is deleted when no Lit code uses it
- [ ] `useIpcEvent` subscribes to a channel from main and unsubscribes on unmount; components listen to main only through it
- [ ] `windowManager` has one window-to-page map; the recovery toast points at its React entry in dev (dev server) and in the packaged app (built files)
- [ ] The recovery toast's Lit code is deleted; its look and behaviour match, and its screenshot from ticket 02 passes at today's tolerance with no re-baseline
- [ ] - [ ] At the end, the screenshots spec and the smoke spec run once (the spec's exception for window tickets); results recorded in the comments. A failing test may be rerun alone once
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
