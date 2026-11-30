# Spec: Steps 5 and 6, DESIGN.md and the React UI

Status: resolved
Label: ready-for-agent

Results (2026-11-30): the Electron UI is React 19 + TypeScript + Tailwind 4 in seven window folders, Lit and the vendored libraries are gone, and both apps read every color, shadow and radius from one theme file with a DESIGN.md beside it. Checks: lint 0, format clean, typecheck passes, 59 files and 785 Vitest tests, `build:all` builds. Electron: 16 of 17 in the first full runs (ticket 16), then the permission setup made stable (5 of 5 in dev, 10 of 10 packaged, the test alone) and a main crash on close fixed; the full suite on the final code is deferred to step 9 by the owner's rule of 2026-11-30. Dashboard screenshots: 0 differing pixels after its tokens moved into the theme. See [ticket 16](issues/16-end-of-spec.md).

Steps 5 and 6 of [Order of the work](../whisper-cleanup/issues/07-work-order.md), from the [Whisper cleanup map](../whisper-cleanup/map.md), run as one spec (owner, 2026-11-29). They share one spec because step 5 alone changes nothing the React UI can be checked against: its theme files are only useful once something reads them. Step 5's tickets still come first, and no window is rewritten before they are done.

Decisions come from:

- [DESIGN.md scope](../whisper-cleanup/issues/17-design-md-scope.md).
- [React UI structure](../whisper-cleanup/issues/16-react-ui-structure.md).
- [whisper_web cleanup scope](../whisper-cleanup/issues/18-whisper-web-cleanup.md), point 7 (Kosmos in the dashboard) and point 8 (dashboard screenshots).
- [Which tests to delete](../whisper-cleanup/issues/09-which-tests-to-delete.md) and [What the smoke tests and screenshots cover](../whisper-cleanup/issues/11-smoke-test-coverage.md).
- `CODING_STANDARDS.md` at the workspace root.

The spec starts from the state recorded in [Spec: Steps 4a-2 and 4b-2](../step-4a2-4b2-main-structure-and-dashboard-api/spec.md), merged into `dev` through PR #16.

## Problem Statement

Main, preload and the dashboard are now strict TypeScript with a clear structure. The Electron UI the user sees is not.

- **The UI is still JavaScript on Lit.** About 15,400 lines in `src/renderer`, built by a separate esbuild script that electron-vite calls through a plugin. Nothing in it is type-checked, so a change to the typed IPC list in main can break a window and only the Electron suite finds out.
- **The UI loads old copies of libraries by hand.** Lit, `marked`, `DOMPurify`, `highlight.js` and `smd` sit in the assets folder as minified files, not as dependencies, so they never get updates.
- **Seven windows share three HTML pages.** One page shows five windows picked by `?view=`. Preload groups its API by view (`askView`, `settingsView`, ...), not by feature, so the same feature is reached through different names in different windows.
- **The look lives in hundreds of literal values.** The Lit CSS has 114 distinct colors, 13 font sizes, 15 radii and 37 box-shadows, with one CSS variable. Changing a color means finding every copy of it. The owner has not settled on the colors, and needs them easy to change.
- **The dashboard uses its own copies of shadcn components** on Radix. The owner's design system, Kosmos, is the source the Electron UI will use, so the two apps would drift apart.
- **There is no DESIGN.md.** An agent changing the UI has no record of the tokens, where they live, or which names to use.
- **The UI tests find elements by Lit names.** The smoke tests and screenshots look for `main-header .listen-button`, `#textInput`, `.msg-assistant` and similar. Rewriting a window in React breaks the test before it can say whether the window still works. Some window states have no screenshot at all: the recovery toast, and the header when the user is signed out.

## Solution

**Step 5, the tokens.**

- Every color, shadow, radius, type and motion value of the Electron UI moves into one theme file, under Kosmos's CSS variable names. The 114 colors become a small palette, about 10 to 15 tokens, by merging values the eye cannot tell apart.
- The Lit CSS is changed to read those variables. The user sees no change, and the six screenshots prove it before any React exists.
- The dashboard gets its own theme file with its current values under the same Kosmos names.
- Each app gets a DESIGN.md next to its code, in the format of the workspace's DESIGN skeleton.

**Step 6, the React UI.**

- The Electron UI is rewritten in React 19, TypeScript and Tailwind 4, one window at a time, smallest first: recovery toast, screenshot, plan, settings, header, listen, ask.
- Each window gets its own electron-vite entry and folder. Components come from Kosmos and read the theme file.
- Each React window calls main through `window.api.<feature>`, typed from the shared IPC list. Events arrive through one `useIpcEvent` hook.
- Markdown is rendered with `react-markdown`, `remark-gfm` and `rehype-highlight`, with the same github-dark code colors.
- Audio capture moves to plain TypeScript outside React.
- Lit and React run side by side until the last window is done. Then Lit, the esbuild script and the vendored libraries are deleted.
- The dashboard swaps its shadcn components for Kosmos ones and keeps its own look.

Before any window is rewritten, the Electron tests stop depending on Lit:

- They find elements by role and accessible name, the way a user does.
- Screenshots are added on Lit for the window states that have none.

The same tests, unchanged in what they check, then decide whether each React window matches.

## User Stories

1. As a Whisper user, I want every window to look the same after the rewrite, so that nothing I rely on moves or changes color.
2. As a Whisper user, I want the header's Listen, Ask, settings and plan controls to work as they do today, so that my daily flow is the same.
3. As a Whisper user, I want Ask to stream answers as it does today, with the same markdown and code colors, so that answers read the same.
4. As a Whisper user, I want copying an answer or a code block to work as it does today, so that I can paste it elsewhere.
5. As a Whisper user, I want the screenshot indicator and the screenshot preview to work as today, so that I know what Ask sees.
6. As a Whisper user, I want Listen to show the live transcript and the summary as today, so that meetings work the same.
7. As a Whisper user, I want audio capture, echo cancellation and system audio to behave exactly as today, so that transcripts stay as good.
8. As a Whisper user, I want the settings window to show my account, presets, shortcuts and options as today, so that I can change them the same way.
9. As a Whisper user, I want the plan window to show my remaining responses and the upgrade link as today, so that I know my quota.
10. As a Whisper user, I want the sign-in header and the permission setup to work as today, so that first launch is unchanged.
11. As a Whisper user, I want the recovery toast to appear and act as today, so that an interrupted session can still be recovered.
12. As a Whisper user, I want windows to keep their sizes and resize as their content changes, as today, so that nothing is clipped.
13. As a Whisper user, I want window fades and animations to keep their timing, so that the app feels the same.
14. As a Whisper user, I want the keyboard shortcuts to work in every window as today, so that I can drive the app without the mouse.
15. As a Whisper user, I want the dashboard pages to look and work as today, so that my history and settings are where I expect.
16. As a Whisper user on macOS 13 or later, I want the packaged app to open and run as today, so that the rewrite does not reach me as a broken build.
17. As the owner, I want every color, shadow, radius, font size and easing to live in one theme file per app, so that changing the look means editing one file.
18. As the owner, I want the Electron UI's 114 colors merged into about 10 to 15 tokens, so that the palette is small enough to reason about.
19. As the owner, I want colors merged only when the eye cannot tell them apart, so that the merge changes nothing visible.
20. As the owner, I want the color merge checked by the screenshots on the Lit UI, before React starts, so that a color shift is never confused with a rewrite bug.
21. As the owner, I want the dashboard to keep its current values in its own theme file, so that its look does not change in this spec.
22. As the owner, I want a DESIGN.md next to each app's code, in the workspace skeleton's format, so that an agent knows the tokens and where they live.
23. As the owner, I want the DESIGN.md token names to be Kosmos's variable names, so that Kosmos components pick up Whisper's values without changes.
24. As the owner, I want components never to write a color, shadow or radius themselves, so that the theme file stays the one place.
25. As the owner, I want spacing to come from Tailwind's spacing scale, not arbitrary pixel values, so that a later lint rule against hard-coded values can pass.
26. As the owner, I want the Electron UI to use Kosmos components added with the shadcn CLI, so that the desktop app and my design system share one source.
27. As the owner, I want the dashboard's components swapped to Kosmos too, so that both Whisper apps use the same components.
28. As the owner, I want `card` and `sheet` added to Kosmos before the dashboard swap, so that the dashboard has every component it uses today.
29. As the owner, I want each window to have its own folder and its own entry, so that an agent changing one window touches one folder.
30. As the owner, I want components and hooks used by more than one window in one shared folder, so that they are written once.
31. As the owner, I want the UI to call main only through typed `window.api.<feature>` functions, so that a change to the IPC list fails type-check in the UI too.
32. As the owner, I want events from main to arrive through one `useIpcEvent` hook that unsubscribes when a component unmounts, so that windows do not leak listeners.
33. As the owner, I want state to stay in main and each window only to show it, with React's built-in state, so that there is no store library to learn.
34. As the owner, I want the UI to make no network calls of its own, so that every request to WhisperAPP goes through main.
35. As the owner, I want markdown rendered by `react-markdown` with no raw HTML, so that `DOMPurify`, `marked` and `smd` can go.
36. As the owner, I want audio capture as plain TypeScript outside React, so that it can be read and changed without the UI.
37. As the owner, I want the whole renderer in strict TypeScript, checked by the repo's `typecheck`, so that the last JavaScript in the app is gone.
38. As the owner, I want the vendored Lit, `marked`, `DOMPurify`, `highlight.js` and `smd` files deleted, so that every library is a real dependency that gets updates.
39. As the owner, I want the esbuild renderer script and its electron-vite plugin deleted at the end, so that electron-vite builds the whole app.
40. As the owner, I want preload's view-named groups replaced by feature-named groups, so that one feature has one name in every window.
41. As the owner, I want Lit and React to run side by side while windows move, so that the app works after every ticket.
42. As the owner, I want windows rewritten smallest first, so that the patterns are set on the easy windows before the hard ones.
43. As the owner, I want the Electron tests to find elements by role and accessible name before the rewrite, so that the same test checks the Lit window and its React replacement.
44. As the owner, I want screenshots added on Lit for the window states that have none today, so that every window state the rewrite touches has a before image.
45. As the owner, I want the screenshot tolerance unchanged, so that "looks the same" means what it meant in step 2.
46. As the owner, I want a screenshot re-baselined only with a recorded reason and the diff image, so that no visible change slips through.
47. As the owner, I want the dashboard checked with its page tests and the screenshot script and pixel diff after the Kosmos swap, so that its pages stay the same.
48. As the owner, I want the Electron suite run once at the end, in dev and on the packaged build, so that it opens windows on my screen no more often than agreed.
49. As the owner, I want each ticket to keep `typecheck`, the Vitest suites and the build green, so that `dev` always works.
50. As the owner, I want the map and the work order updated when the spec closes, so that the plan says where the work stands.
51. As an agent working on this repo later, I want DESIGN.md to say which variable to use for which purpose, so that I pick the right token without reading the CSS.
52. As an agent working on this repo later, I want the window folders named after the windows, so that I find a window's code by its name.

## Implementation Decisions

### Order and parallel tracks

- **Branch.** One integration branch for the spec, from `dev`. It goes to `dev` as a PR, as in earlier steps.
- **Prefactor first.** The Electron tests are moved off Lit names, and the missing screenshots are added. This happens before any palette or window change.
- **Step 5 before step 6.** The Electron theme and the Lit CSS change come before any React window. The dashboard theme and its DESIGN.md come before the dashboard's Kosmos swap.
- **Three tracks after step 5:**
  - The Electron windows, one ticket per window, in the order recovery toast, screenshot, plan, settings, header, listen, ask. Each window is blocked by the one before it, as [React UI structure](../whisper-cleanup/issues/16-react-ui-structure.md) decided.
  - Audio capture to TypeScript. It runs alongside the windows once the React build exists, and blocks the listen window.
  - The dashboard: `card` and `sheet` added to Kosmos, then the Kosmos swap. This runs alongside the Electron windows.
- **Contract last.** One ticket deletes Lit, the esbuild script, its plugin, the vendored libraries, the three old HTML pages and the old preload groups. It is blocked by every window.
- **End.** Code review, fixes, then the Electron suite and the dashboard screenshots once.

### Step 5: tokens and DESIGN.md

- **One theme file per app.**
  - The Electron UI has one theme file. Its tokens use Kosmos's variable names from Kosmos's `tokens` item: background, foreground, card, popover, primary, muted, accent, border, ring and the rest, plus the shadow, radius, easing, duration and type roles.
  - A Whisper value with no matching Kosmos name gets a new variable in the same file, named in Kosmos's style. DESIGN.md records it.
  - The Electron UI is one dark, translucent look, so its theme has one set of values and no light/dark switch.
- **Merging colors.**
  - Two colors merge when the eye cannot tell them apart. That means a CIEDE2000 difference under 2, measured on the color as drawn over the surface it sits on, with alpha included.
  - The merged palette must still pass the six screenshots (and the added ones) at today's tolerance. If a merge fails a screenshot, those two colors stay separate tokens. The tolerance is never loosened.
  - The palette may end above 15 tokens if that is what "no visible change" needs.
  - The ticket records every merge, old value to token, in its comments.
- **Other values are not merged.** Font sizes, radii, shadows, easings and durations become tokens as they are. Only identical values share a token, since a changed size moves layout.
- **Lit reads the variables.** The theme file is loaded in each of the three HTML pages. Every literal value in the Lit CSS is replaced by its variable. CSS custom properties pass into shadow roots, so the Lit components pick them up without other changes. The React windows later read the same file, so the colors cannot change between Lit and React.
- **Spacing.** Spacing uses Tailwind 4's spacing scale, which accepts any multiple of a quarter step (one pixel). The React windows need no arbitrary pixel values, and spacing needs no tokens of its own.
- **Dashboard theme.** The dashboard's current shadcn neutral variables move into its own theme file under Kosmos's names, with the same values. The pages look the same, and the dashboard screenshots check it.
- **Two DESIGN.md files.**
  - One sits next to the Electron UI and one next to the dashboard.
  - Each follows `DESIGN.skeleton.md` at the workspace's parent folder (YAML tokens on top, then the prose sections), written the way `DESIGN.example-paws-and-paths.md` fills it in.
  - Each covers colors, typography, spacing, radius, elevation (shadows), motion, and component tokens for the components actually used.
  - Each says that the theme file is the one place for values, and that components never write a value themselves.
  - These two files are the only docs this spec writes. The CLAUDE.md files stay in step 8.

### Step 6: the React UI

- **Build.**
  - electron-vite's renderer build replaces the esbuild script, with one HTML entry per window: header, ask, listen, settings, plan, screenshot, recovery-toast.
  - Each window has its own folder under the renderer. Shared components and hooks have one shared folder, with Kosmos components under its `ui` folder. Audio capture has its own folder, plain TypeScript with no React.
  - In dev, windows load from electron-vite's dev server. In the packaged app, they load from the built files, through the same window-to-page map in `window-manager`.
- **Side by side.**
  - Until the contract ticket, `window-manager` has one map from window to page. Each window points at either its old Lit page (with its `?view=`) or its new React entry.
  - A window ticket flips one entry in that map and deletes that window's Lit code.
  - The esbuild script keeps building whatever Lit remains.
- **TypeScript.** The renderer is strict TypeScript under the repo's `typecheck`, with the same compiler settings as main. The renderer imports only from `src/shared` and its own folders, never from main.
- **Calling main.**
  - Preload adds feature-named groups (`window.api.ask`, `window.api.listen`, `window.api.settings`, ...), typed from the shared IPC list. A React window uses only those.
  - A view-named group is deleted when its last Lit user is gone.
  - The type of `window.api` is declared once, from preload's own type, so the renderer and preload cannot disagree.
  - Main's channels and their zod checks do not change.
- **Events.** `useIpcEvent` subscribes to a channel from main and unsubscribes on unmount. It is the only way a component listens to main.
- **State.** Main holds the state, and each window shows it. Components use `useState` and `useReducer` only, with no store library and no data-fetching library.
- **No network.** The UI calls no URL. Everything goes through `window.api`.
- **Markdown.**
  - `react-markdown` with `remark-gfm` and `rehype-highlight`, as the dashboard does today.
  - Code uses the same `highlight.js` github-dark colors, now from the package, not the vendored file.
  - Raw HTML is not rendered.
  - Streaming answers re-render as text arrives. The Ask screenshot and smoke test decide that the result matches.
- **Components.**
  - Components come from the Kosmos registry through the shadcn CLI, and are copied into the renderer's shared `ui` folder.
  - Kosmos is not deployed, so it is installed from the local Kosmos checkout, through its dev server or its built registry files. The build never needs Kosmos, because the CLI copies the source in.
  - Components are added only when a window uses them.
  - A Kosmos component may be restyled only through the theme file. If a window needs a look Kosmos's component cannot give through values, the window uses its own component in its folder, styled from the same tokens.
- **Window behaviour kept.** The rewrite keeps these exactly as today:
  - every window's size, its resize requests to main, and its fade timing;
  - its keyboard handling;
  - its text, including button labels and empty states.
  
  A behaviour that cannot be kept is recorded in the spec's Further Notes with the reason, as earlier specs did.
- **Header.** The header window has three states: main header, sign-in and permission setup. It is one ticket and one entry, with the three states as components. The controller that picks the state becomes a small state on a `kind` union.
- **Audio capture.**
  - The capture and echo-cancellation code moves to plain TypeScript, behaviour unchanged.
  - The Emscripten echo-cancellation module stays a vendored build artifact with a typed wrapper, because it is compiled output, not source.
  - The listen window starts and stops capture through this module.

### The dashboard

- **Kosmos first.**
  - `card` and `sheet` are added to the Kosmos repo following Kosmos's own rules: Base UI, Kosmos style, a branch from its `dev`, and a PR into its `dev`.
  - Merging that PR is the owner's call. The dashboard ticket installs from the local Kosmos checkout, so it does not wait for the merge.
- **Swap.**
  - The 15 components the dashboard uses today are replaced by their Kosmos versions with the shadcn CLI, and Radix leaves the dashboard's dependencies.
  - The dashboard keeps its own values through its theme file.
  - The wrapper components the dashboard builds on top of them (confirm dialog, input dialog, toaster) stay, rebuilt on the Kosmos parts.
- **Check.** The dashboard page tests pass. Then the screenshot script and pixel diff run against the current dashboard images. A difference is fixed in the theme file. If a difference cannot be fixed by values, it is recorded with its diff image for the owner.

### Contract and end

- **Deleted:**
  - Lit and every Lit component;
  - the three old HTML pages;
  - the esbuild renderer script and the electron-vite plugin that runs it;
  - the vendored Lit, `marked`, `DOMPurify`, `highlight.js` (with its theme file) and `smd`;
  - preload's view-named groups;
  - the `?view=` handling in `window-manager`.
- **Stays.** The vendored echo-cancellation module, the system-audio helper binary, and the icons and images the windows use.
- **Build.** `pnpm run build:all` builds the whole app through electron-vite and the dashboard build only.

## Testing Decisions

- **What a good test is.** It drives the app the way a user does and checks what the user sees: a role and accessible name, visible text, a screenshot. It never checks a component's props, state or class names. A test written this way passes on the Lit window and on its React replacement, unchanged.
- **No new kinds of tests (owner, 2026-11-29).** The UI is checked only at the seams [Which tests to delete](../whisper-cleanup/issues/09-which-tests-to-delete.md) chose:
  - the Electron Playwright suite for the desktop app;
  - Testing Library page tests for the dashboard.
  
  No React component tests are written.
- **Prefactor of the Electron suite.**
  - Every locator that names a Lit element, id or class moves to role and accessible name (or visible text where a control has no role). Only where neither exists may a locator use a `data-testid`, added to the Lit markup and kept by the React window.
  - The suite stays 14 tests and must pass on Lit before and after this change.
- **Screenshots added on Lit.** Before the palette change, the screenshots spec gets images for the window states that have none today and that the fake server can produce offline. These are the recovery toast and the header signed out, plus the permission setup if the app can be forced into it offline (the ticket records whether it can). They are taken on today's Lit UI and become baselines like the other six.
- **Screenshot tolerance.**
  - The tolerance stays as step 2 measured it, a per-pixel threshold of 0.1 and at most 5 different pixels. The palette merge and every React window must pass it.
  - A baseline changes only with a reason recorded in the ticket and the diff image saved in the spec's assets, as earlier specs did for the activity page.
  - Font smoothing or Tailwind's base styles are not reasons on their own. The window is fixed instead.
- **When the Electron suite runs.**
  - During tickets, only `typecheck`, the Vitest suites and the build run, with no windows opened.
  - No ticket runs the Electron suite, window tickets included (owner, 2026-11-29). A window that drifts from its screenshot is found and fixed in the end-of-spec ticket.
  - The full suite runs once at the end, in dev and on the packaged build. A failing test may be rerun alone once.
  - Amended by the owner, 2026-11-30: the full suite now runs once at the end of the whole cleanup (step 9), not at the end of each spec; before that, a ticket may run one Electron test alone, a few times at most, to prove a fix (map, "When the Electron suite runs").
- **Audio capture.** It is checked by the Listen smoke test and the fake server, as today. No new tests. Its move is behaviour-preserving and runs before the listen window flips.
- **Dashboard.** The page tests (Vitest, MSW and Testing Library) run in every dashboard ticket. The screenshot script and pixel diff run after the theme file and after the Kosmos swap, against the current images.
- **Prior art:**
  - the Electron suite in `tests/e2e/`, with its flows, fixtures and fake server;
  - the dashboard page tests;
  - the dashboard screenshot script and pixel diff in the step-2-3 assets;
  - the re-baseline record in [Spec: Steps 4a-2 and 4b-2](../step-4a2-4b2-main-structure-and-dashboard-api/spec.md).

## Out of Scope

- **The lint rule against hard-coded values.**
  - [DESIGN.md scope](../whisper-cleanup/issues/17-design-md-scope.md) wants lint to fail on values like `bg-[#1a1a1a]`. Lint rules belong to the oxlint effort, and the owner writes them there (owner, 2026-11-28).
  - Until then, the code review checks that no component writes a value of its own.
  - `pnpm lint` stays broken as in the last two specs.
- **New colors or a new look.** The palette merge must change nothing visible. Restyling is a separate effort after the cleanup.
- **A light theme for the Electron UI.**
- **React component tests, Storybook, or a visual-regression service.**
- **Changes to main's services or IPC channels**, beyond preload's new feature groups and `window-manager`'s window-to-page map.
- **Direct-to-Soniox** (step 7), the CLAUDE.md files and README (step 8), and the error reporting effort.
- **Kebab-case file names.** A later effort. New React files follow the naming the shadcn CLI and Kosmos use.
- **Merging Kosmos's `card` and `sheet` PR, and deploying Kosmos.** Both are the owner's.

## Further Notes

- **Risk: Tailwind's base styles.** Tailwind 4's preflight resets margins, line heights and form controls. The first window ticket (recovery toast) shows whether the reset moves pixels, and sets how the shared base styles keep today's defaults for every later window.
- **Risk: translucency.** The windows are translucent over the desktop. The screenshots run over a fixed background, as today, so they compare the same thing before and after.
- **Risk: streaming markdown.** `smd` streamed markdown incrementally. `react-markdown` re-parses the whole answer per chunk. For answer lengths Whisper produces this is fast, but the Ask ticket checks a long answer for visible lag, and memoises finished blocks if needed.
- **Risk: Kosmos components behave differently from Radix ones.** Base UI's focus handling, portals and animations differ. The dashboard page tests catch behaviour changes, and the pixel diff catches look changes.
- **Map and work order.** When the spec closes:
  - the map's line for this spec changes from open to done, with the results.

  The map's line for steps 4a-2 and 4b-2 already says PR #16. The work order already records that steps 5 and 6 run as one spec.
- **Behaviour changes kept on purpose:** tickets add them here with their reason.
  - The dashboard keeps Kosmos's component shapes and sizes (padding, heights, radii, the destructive button style) with Whisper's own colors, so its screenshots were re-baselined to the Kosmos pages (ticket 14). Reason: the next effort moves the dashboard to Kosmos's Soft preset anyway (owner, 2026-11-29).
  - Ask (ticket 13), each a Lit bug or a quirk of its streaming parser (`smd`), not a choice:
    - Closing Ask with its close button while an answer was still being typed broke the Lit typewriter for good: no later answer showed until the app restarted. The React window stops the typing and types the next answer.
    - While an answer streams, half-written markdown shows as typed (`**bol` shows its asterisks until the closing `**` arrives); `smd` drew it bold at once. The finished answer looks the same.
    - `\(...\)` and `\[...\]` show as written, with their parentheses and brackets; `smd` turned them into unknown `equation-*` elements that showed the inner text only.
    - An answer that fails midway is replaced by "Something went wrong."; Lit mixed the error text into the half-typed answer.
  - Audio capture uses an AudioWorklet in place of the deprecated `ScriptProcessorNode` (ticket 17, for dev's lint rules), with the same 100 ms chunks; the Listen smoke test checks the chunk size and format the relay receives (ticket 16).
  - The listen page's content security policy allows WebAssembly only (`'wasm-unsafe-eval'`), where Lit's page allowed all of `'unsafe-eval'`. The echo canceller needs it (ticket 16).
  - The recovery toast's screenshot is a first baseline taken from the React toast: no Lit image existed (ticket 16).
  - The recovery toast (ticket 06): a show during its 300 ms fade-out now keeps the new session (the Lit timer cleared it, a Lit glitch); main sends the toast its session once the page has loaded, not 100 ms after creating the window (the send could be lost and the toast not show); its page's content security policy drops `'unsafe-eval'`, which React and Vite do not need.
  - The plan window (ticket 09) no longer fetches the user's profile by session (`/api/auth/user-by-session/...`): it read a field main's user state never had, so nothing changes for the user.
  - Empty `catch` blocks in the renderer now log with `console.warn` (ticket 17, dev's rules).
  - The Ask screenshot was re-baselined by the owner (commit 94d1dd0): React renders the answer as one text node where `smd` made one per word, which moves a few glyphs by a fraction of a pixel (ticket 16).
  - The permission setup's step, title, subtitle and rows rise in by `top` instead of `transform`, the rows' animation keeps nothing once it ends, and each row carries a no-op `filter: opacity(1)` to stay the backdrop root of its blurred button. Same motion and look; it makes the window draw the same on every launch. Its screenshot was re-baselined once (2,626 px of glyph edges off the Lit-era image, which was one sample of the old unstable render) (ticket 16).
  - Showing or hiding all windows while the app closes no longer throws in main when the header window is already destroyed (ticket 16).
  - The dashboard's pages read their colors, shadows and radii from theme tokens with the same values; `tailwind-v3-colors.css` is gone. No visible change (ticket 16).
- **Closed at ticket 16:** the Ask screenshot was re-baselined by the owner and the permission setup was made stable in the window (ticket 16's Comments). The full Electron suite on the final code runs at step 9.
