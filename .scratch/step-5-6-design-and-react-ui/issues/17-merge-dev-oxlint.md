# 17: dev's Oxlint work merged into step-5-6, and the new code passes it

**What to build:** `step-5-6` carries everything `dev` has (PRs #17, #18 and #19: Oxlint and oxfmt, the whole-repo format, kebab-case file names, named exports, `type` over `interface`, `@/` imports, one object argument, no console, the bug rules), and every file this spec added or changed passes `pnpm lint` and `pnpm format:check`, so the PR into `dev` merges without conflicts.

**Blocked by:** 15

**Status:** done

**Label:** ready-for-agent

**Model:** Opus. A large merge: `dev` renamed and reformatted most files this spec touched.

- [x] `origin/dev` is merged into `step-5-6` (a merge, not a rebase). Each conflict keeps this spec's behaviour and dev's naming and style; files Lit deleted stay deleted
- [x] Every file this spec added follows dev's rules: kebab-case names, named exports, `type`, `@/` imports, object arguments, no console. Lint errors are fixed in the code; no lint rule is added, changed or silenced
- [x] `pnpm format` is run once on the result, and `pnpm format:check` passes
- [x] The scripts take dev's names (`typecheck`, not `type-check`); the spec, tickets 16 and the map are updated where a line names a renamed file or script
- [x] The Electron suite is not run here (ticket 16 runs it)
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm run build:all` pass; counts recorded in Comments
- [x] Work on its own branch from `step-5-6`; merged back by the orchestrator

## Comments

- 2026-11-30: added by the orchestrator. `dev` gained 21 commits after this spec began (Oxlint, oxfmt, style and bug rules). Merging them before ticket 16 lets the final Electron run test what will actually ship, and makes lint the standards check in place of a code review.
- 2026-11-30, implementer: done on `ticket-17-merge-dev`. `origin/dev` (c72c0f9) merged in one merge commit; then the kebab-case renames and `@/` imports, the no-comments deletions, the lint fixes and one `pnpm format` run, each its own commit. `pnpm lint`: 0 errors, 0 warnings. `pnpm format:check`: clean. `pnpm typecheck`: clean. `pnpm test`: 59 files, 781 tests passed. `pnpm run build:all`: passes. The Electron suite was not run.

### Decisions for the owner to review

- **Conflicts.** This spec's behaviour won everywhere (the React windows, the new preload API, the window-to-page map, the Kosmos components in `whisper_web`); dev's names, format and refactors were taken. The Lit files dev renamed and reformatted stay deleted, as do `build.js` and `sheet.tsx`. One true merge: dev made the sidebar's avatar a real `<button>`; it is kept, through Base UI's `render` prop, with this spec's avatar colour.
- **Audio capture moved to an AudioWorklet.** dev's bug rules reject the deprecated `ScriptProcessorNode`. A small worklet (`src/renderer/audio/pcm-collector.worklet.js`) now hands the samples to the same 100 ms chunking, echo cancellation and IPC. The build emits it as its own file. This is the one behaviour change to watch in ticket 16's Electron run (the transcript flow uses the fake microphone).
- **`aec.js` moved back to `src/renderer/listen/audioCore/`.** dev's Oxlint and oxfmt configs ignore the vendored file at that path, and the configs may not be edited here.
- **Clickable divs became `<button>`s** (header Show / Hide and Ask, the listen-window chevron, summary actions and follow-ups, Ask's sources, the settings display list), the stealth toggle a `role="switch"` button, and the "Upgrade plan" link a button. Classes keep the old look (`text-left`, `w-[-webkit-fill-available]` for the full-width summary rows), but ticket 16's screenshots should confirm it. The header root's `tabIndex={0}` (kept from Lit) is gone.
- **`<img>` sits inside `<picture className="contents">`**, the form Next's `no-img-element` rule accepts in this non-Next renderer; layout is unchanged.
- **Empty `catch` blocks now log** with `console.warn` (the renderer may log to the console), as dev did in its own renderer fixes.
- **`@/` means `src/` in the renderer too**: its tsconfig and Vite config resolve it; `@renderer/` stays for the shadcn CLI. `window.api` is declared with `declare global { var api }` (the rule rejects `interface Window`).
- **Kept one dev `oxlint-disable` line** in `tests/e2e/fixtures.ts` (Playwright's empty `{}` fixture pattern); no new disable comments were added.
