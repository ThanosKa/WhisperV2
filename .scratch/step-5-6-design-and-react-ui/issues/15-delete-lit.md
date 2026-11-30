# 15: Lit, the esbuild script and the vendored libraries deleted

**What to build:** electron-vite builds the whole app; no Lit, no esbuild renderer script and no vendored libraries remain. Follows [the spec](../spec.md), "Contract and end".

**Blocked by:** 13

**Status:** done

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Deleting from the spec's list. If something on the list is still imported, stop and switch to Opus.

- [x] Deleted: Lit and any remaining Lit file, the three old HTML pages, the esbuild renderer script and the electron-vite plugin that runs it, the vendored Lit, `marked`, `DOMPurify`, `highlight.js` (with its theme file) and `smd`, preload's view-named groups, the `?view=` handling in `windowManager`
- [x] Kept: the vendored echo-cancellation module, the system-audio helper binary, and the icons and images the windows use
- [x] The screenshot spec's CSS injection into shadow roots is simplified now that no window uses shadow DOM
- [x] `pnpm run build:all` builds through electron-vite and the dashboard build only; nothing in the renderer is JavaScript except the vendored echo-cancellation module
- [x] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [x] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [x] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

Deleted (each grepped first; nothing imported it): `src/renderer/app/` (`WhisperApp.js`, `content.html`), `build.js` and the `whisper:lit-renderer` plugin in `electron.vite.config.mjs`, the vendored Lit, `marked`, `DOMPurify` (also the unused copy in `public/assets/`), `highlight.js` with its theme, and `smd`. Preload lost `quota` and `whisperApp` (and the `listen`/`unlisten`/`unlistenAll` helpers only they used). `windowPages.ts` lost the `lit` kind and the `?view=` query. `esbuild` left the devDependencies; its `allowBuilds` line stays because vite lists it as an optional peer. The packaged files list now ships `out/**` plus `src/renderer/assets/**` (icons, SystemAudioDump).
Kept: `src/renderer/audio/aec.js`, `SystemAudioDump`, the icons and images in `src/renderer/assets/`.
Screenshot spec: the shadow-root walk is now one `page.addStyleTag`.
Theme test: the checks that read the deleted Lit files (page link, Lit CSS literals, before-values, Lit variables) are removed; `theme-literals.before.json` keeps only the recorded merges; `tests/support/litCss.ts` became `themeCss.ts` and keeps the literal finder the React checks use.
Results: `pnpm type-check` passes; `pnpm test` 59 files, 781 tests passed; `pnpm run build:all` builds (electron-vite plus the dashboard). Lint and the Electron suite not run, as the ticket says.

### Decisions for the owner to review
- Five SVGs in `src/renderer/assets/` (`Listen`, `Vector`, `command`, `enter`, `setting`) are referenced by no code; kept, since the spec says icons stay. Delete them if you want.
- `.version-info` in the screenshot spec's hidden-look CSS matches nothing in the React Settings window; left for ticket 16 to confirm against a real run.
