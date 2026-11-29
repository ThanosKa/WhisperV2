# 15: Lit, the esbuild script and the vendored libraries deleted

**What to build:** electron-vite builds the whole app; no Lit, no esbuild renderer script and no vendored libraries remain. Follows [the spec](../spec.md), "Contract and end".

**Blocked by:** 13

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Deleting from the spec's list. If something on the list is still imported, stop and switch to Opus.

- [ ] Deleted: Lit and any remaining Lit file, the three old HTML pages, the esbuild renderer script and the electron-vite plugin that runs it, the vendored Lit, `marked`, `DOMPurify`, `highlight.js` (with its theme file) and `smd`, preload's view-named groups, the `?view=` handling in `windowManager`
- [ ] Kept: the vendored echo-cancellation module, the system-audio helper binary, and the icons and images the windows use
- [ ] The screenshot spec's CSS injection into shadow roots is simplified now that no window uses shadow DOM
- [ ] `pnpm run build:all` builds through electron-vite and the dashboard build only; nothing in the renderer is JavaScript except the vendored echo-cancellation module
- [ ] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
