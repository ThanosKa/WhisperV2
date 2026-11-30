# 12: The listen window in React

**What to build:** the listen window (live transcript and summary) is React, with the same look and behaviour, and drives ticket 07's audio module. Follows [the spec](../spec.md) and ticket 06's patterns.

**Blocked by:** 11, 07

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). The audio is already TypeScript (07) and the patterns are set; this is the transcript and summary display. If capture or the session lifecycle misbehaves, stop and switch to Opus.

- [x] One entry and folder; transcript and summary are components; capture starts and stops through ticket 07's module
- [x] Live transcript, summary, preset select, Show Transcript and the window's sizing work as today
- [x] If the summary renders markdown, this ticket makes the shared markdown component (`react-markdown`, `remark-gfm`, `rehype-highlight`, github-dark from the package) in the shared folder, for ticket 13 to reuse
- [x] Its Lit code and its view-named preload groups (when no Lit code uses them) are deleted
- [ ] The listen screenshot passes at today's tolerance with no re-baseline; the Listen smoke tests and the fake-server tests pass
- [x] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [x] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [x] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

Done on branch `ticket-12-listen-window`. Electron suite not run (ticket 16): the listen screenshot, the Listen smoke tests and the fake-server tests stay unchecked until then.

- Checks, after merging the `step-5-6` tip (17504f0, already in) and `pnpm install`: see "Results" at the end of this section.
- Seams tested (as tickets 06-11; chosen without asking the owner, as the README says): the window-to-page map and the dev-server load (windowManager), preload's shape and calls, and the window's logic as pure functions written test-first: `transcript-state.ts` (partial lines, final lines, Soniox markers, reset, quota, copy text), `summary-state.ts` (the history lists newest first without repeats, the fixed questions, the placeholder wait, resume, the title rules, the copied summary) and `listen-state.ts` (session start/end, the bar title and timer, the 250 to 500 px height rules). Not tested: the components and the timers (no jsdom suite, as before).
- Window: `src/renderer/listen/` (`index.html`, `main.tsx`, `listen.css`, `listen.tsx` = the window, `stt-view.tsx`, `summary-view.tsx`, `use-audio-capture.ts`, and the three state modules). `WINDOW_PAGES.listen` is `react`; entry added to the electron-vite input. Transcript and insights state live in the window (two `useReducer`s), so both views keep their content when you switch, as the Lit views did.
- Audio: `useAudioCapture()` creates one `createAudioCapture()` for the window's life, `start()`/`stop()` on `change-listen-capture-state` through `useIpcEvent`, `dispose()` on unmount. The Lit glue at the top of `WhisperApp.js` is gone. The capture's own code is untouched.
- Preload: `listenView`, `sttView`, `summaryView` deleted (no Lit user left). The `listen` group got `adjustWindowHeight({ height })`, `listAnalysisPresets`, `getAnalysisPreset`, `setAnalysisPreset({ presetId })`, `sendQuestionFromSummary({ text })`. Events come through `useIpcEvent`: `session-state-changed`, `stt-update`, `stt:quotaExceeded`, `summary-update`, `listen:sync-conversation-history`, `presets-updated`, `force-height-recalc`, `change-listen-capture-state`. `whisperApp` stays for Ask's Lit window.
- Kept for the locators: the preset select is the only `combobox`; the button named "Show Transcript" / "Show Insights"; the message text as the element's own text (one match); `title="Copy message"`; the class `bar-left-text-content` on the bar title (the screenshot spec's stable look hides the timer through it). Screenshot name `listen.png` unchanged. Nothing else in `tests/e2e` changed except `fixtures.ts` (`listen` found at `/listen/index.html`).
- Look: copied value by value from the Lit CSS. Because Lit's shadow roots never got the page's `* { box-sizing: border-box }`, only the elements the Lit CSS set to `border-box` are `box-border` here (the panel, bar, controls, lists' containers, bubbles); the copy buttons and the select are `content-box` like before (the per-message copy button is 34 px square, the select 34 px high). `#root` takes the `whisper-app` host's `transform`/`contain` so the panel's `::before` glass layer stays behind the panel and its shadow is clipped as before. Scrollbars (8 px, 6 px), the select's arrow (`listen-chevron`), the gradient ring and the bounce are in `listen.css`, reading only theme variables.

### Dead in the Lit listen window (proved from the code; not ported)
- **Markdown in the summary.** `SummaryView.loadLibraries()` loaded `highlight` and `DOMPurify` from `'../../../assets/...'` relative to `src/renderer/app/content.html`, which is `<repo>/assets/`; that folder does not exist (not in the repo, not in `electron-builder.yml`'s `files`, which ship `src/renderer/**`). The first `loadScript` rejects, so `this.marked`/`isLibrariesLoaded` are never set and `renderMarkdownContent()` returns at once: every bullet and question showed as plain text (summary bullets with their "• " prefix), and still does. So the shared markdown component is **not** made here; ticket 13 makes it (Ask loads from `../../assets/...`, which is `src/assets/`, also missing: worth checking there). Not run in Electron, so this rests on the path arithmetic: if a run shows rendered markdown in Listen, add the component then.
- With that, all the markdown CSS in the summary is dead too (`pre`, `code`, `.hljs-*`, `h4`, `table`, `th`, `td`, `.markdown-content p/ul/ol/li/a/strong/em`, `.table-wrapper`, `.table-copy`), as are the unused classes `.outline-item`, `.request-item`, `.search-action-item`, `.timer`.
- The `.insights-container ... { user-select: text !important; cursor: text !important }` rules in `listen-view.css.js`: the insights live in the summary view's own shadow root, so they never matched; the insights text is not selectable (it inherits `user-select: none`), and the questions have `cursor: pointer`.
- `:host(.hiding)`, `:host(.showing)`, `:host(.hidden)` and their `slideUp`/`slideDown`: nothing adds those classes (only `whisper-app` adds `entering`, to an element that does not exist), and the keyframes are not defined in that shadow root. `.bar-left-text-content.slide-in` (`isAnimating` on copy hover) names `slideIn`, also not defined: no motion. The host's `transform`, `will-change` and `transition` therefore never did anything.
- The glass bypass (`:host-context(body.has-glass)`): nothing sets `body.has-glass` (ticket 08's finding).
- `_refreshPresetsOnOpen` (the select's `@click`) was never defined; `selectedPresetName` was computed and never used; `isRecoveryMode` and its 500 ms timer in `SummaryView` were set and never read (the comment says it skips the reverse, the code never did); `fixedActions`/`scrollableActions` properties (recomputed in `render`); `structuredData`, `currentResponseIndex`, `selectedProfile` passed to `listen-view` by `WhisperApp` and declared nowhere on it; the `console.log` height and container traces.
- `WhisperApp` for Listen: `click-through-toggled` only set an unused field, and its `localStorage` writes (`selectedProfile`, `selectedLanguage`, ...) have no reader outside `WhisperApp`; Ask's Lit window still does both until ticket 13.
- `whisperApp.removeAllClickThroughListeners`, `listenView.removeOnSessionStateChanged`, `removeOnSyncConversationHistory`, `sttView.removeOnSttUpdate`/`removeOnSttQuotaExceeded`, `summaryView.removeOnSummaryUpdate` had no caller beyond those windows; they go with their groups.

### Decisions for the owner to review
- **No markdown component in this ticket** (see the first item above). Ticket 13 owns it; note in `notes.md`.
- **Preset select** updates at once when you choose, then tells main (Lit left the native select showing the choice too; a controlled React select would otherwise jump back until main answered). A refused change leaves the choice showing, as before.
- **Stored transcript rows with no speaker** (a resumed session) show as "Them"; the Lit view threw while drawing it and showed nothing. A row with no text is skipped (Lit threw before adding it).
- **Per-message "copied" check** is the component's own 2 s state, so it resets if the transcript view is left and entered again inside those 2 s (Lit kept it in the view's map).
- **Insight lists** keep only the text items of each analysis (`summary`, `actions`, `followUps`); Lit added whatever was in them.
- **Height requests**: the same triggers and numbers (first at 200 ms, on view switch, on the recording ending, on `force-height-recalc`, on each new transcript line through a 16 ms throttle, and from the panel's `ResizeObserver` when the window is more than 5 px off). A reset of the transcript also asks once (Lit did not); it asks for the size the window already has.
- **Dev only**: under React StrictMode (`pnpm dev`) the mount effects run twice (presets loaded twice, the audio capture made, disposed and made again).
- `animation-delay` of the three dots is an arbitrary class (`[animation-delay:0.2s]`), as DESIGN.md says delays are choreography, not tokens. Failed calls are swallowed where Lit wrote to the console (no renderer logger).
- Not changed, for ticket 16: `tests/e2e/screenshots.spec.ts` still hides `.version-info` for Settings (that class went with ticket 10) and says "The windows are Lit components".

### Results (2026-11-29, branch `ticket-12-listen-window`, after merging the `step-5-6` tip 17504f0 and `pnpm install`)
- `pnpm type-check`: passes. `pnpm test`: 56 files, 725 tests pass (new: 3 files in `tests/unit/renderer`, 34 tests, written test-first; the preload test lists the new `listen` calls and drops three groups; the windowManager test checks the listen dev-server load). `pnpm run build:all`: builds (`out/renderer/listen/index.html`). `pnpm lint`: skipped. The Electron binary in `node_modules` was broken once (`node install.js` fixed it).

