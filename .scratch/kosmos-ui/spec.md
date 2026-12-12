# Move the dashboard and the desktop windows onto Kosmos UI

Status: in progress

**Σύντομα.** Και οι δύο εφαρμογές θα παίρνουν τα components από ένα κοινό πακέτο μέσα στο repo, το `packages/ui`. Το preset αλλάζει με μία γραμμή. Πρώτα το dashboard, μετά το desktop. Κάθε βήμα ελέγχεται με screenshots, και εσύ εγκρίνεις κάθε οθόνη που αλλάζει. Το preset είναι το Soft ([ticket 01](issues/01-owner-picks-the-preset.md)).

## Goal

The dashboard (`whisper_web/`) and the desktop windows (`src/renderer/`) are built from Kosmos UI components and blocks, under one Kosmos preset that the owner picks. Swapping the preset later is a one-line change. No screen changes without the owner seeing it in a screenshot first.

This plan holds for every preset. The presets are compared in [presets.md](presets.md), and each one has a design file in [variants/](variants/).

**Kosmos UI** is the owner's design system, a shadcn registry named `@kosmos`. "shadcn registry" means the components are not an npm library. `shadcn add @kosmos/button` copies the source file into this repo, and from then on the file is ours. A **Kosmos preset** sets the colors, the corner rounding and a few shape rules for every Kosmos component. It is not a Whisper Preset (School, Meetings and the others).

## Decisions

### One shared package, not a copy per app

Both apps take their components from one pnpm workspace package, `packages/ui` (name `@whisper/ui`).

- Both apps need the same 20 to 30 components. One copy means one place to fix a bug and one preset file.
- The parked attempt (`.scratch/kosmos-presets/README.md`) ended at the same conclusion. Its preset changes did not reach the desktop because the desktop had no Kosmos components.
- This is the shadcn layout for a monorepo. `packages/ui` gets its own `components.json`, and `pnpm dlx shadcn add -c packages/ui @kosmos/<name>` installs into it.
- `tests/unit/renderer/imports.test.ts` already allows a renderer file to import a package, so the renderer rule stays as it is.

How each app reads it:

- `pnpm-workspace.yaml` lists `packages/ui` next to `whisper_web`.
- The root `package.json` lists `@whisper/ui` as a dev dependency. Vite bundles it into the renderer, so electron-builder does not ship it as a separate package.
- `whisper_web/next.config.mjs` adds `transpilePackages: ["@whisper/ui"]`.
- Each app's Tailwind CSS adds an `@source` line for `packages/ui`, so Tailwind sees the classes the components use.

Rejected: a copy per app (the two `components.json` files that exist today). It duplicates every component and the preset CSS, and the two copies drift the first time one app gets a fix.

Fallback: if Next or electron-vite refuses the package, use a plain `src/ui/` folder with path aliases and allow it in `imports.test.ts`. [Ticket 02](issues/02-shared-ui-package.md) proves which one works before anything moves.

The Kosmos UI repo stays read-only. `components.json` points `@kosmos` at the Kosmos site on `http://localhost:3000`, so the owner runs that site while a ticket adds components.

### Swap the preset in one line

- `packages/ui/styles/presets/<name>.css` holds each preset, copied from the Kosmos site's **Get code** output. Nobody edits these files by hand.
- `packages/ui/styles/kosmos.css` holds the Kosmos tokens and one import line:

	```css
	@import "./presets/soft.css";
	```

- Both apps import `kosmos.css`. Changing that one line re-skins both apps.

### Glass on the desktop

- Every desktop window is dark: `.dark` sits on each window's `html`. The desktop has no light mode, as today.
- The window shell (header, Ask, Listen, Screenshot) stays glass: the preset's dark page color over a `blur(20px) saturate(1.4)` background blur (the owner's call in the prototype). How see-through it is comes from the transparency setting (0 to 100, step 5, default 55, where 100 is the most see-through; [ticket 13](issues/13-desktop-transparency-slider.md)): the shell is 55% opaque at the default, solid at 0 and about 18% at 100. Settings, the Plan menu and the recovery toast stay more solid off the same setting: 85% at the default, about 73% at 100.
- The blur and the window edge stay at every transparency. The edge is a 1px white line at 40%, as today, drawn as a real border so no layout moves, with a soft `0 20px 50px` shadow at 45% black under it.
- Everything inside a window is solid Kosmos in dark colors.
- `packages/ui/styles/glass.css` holds the glass rules, read from one CSS variable that the transparency setting sets. Only the desktop imports it.
- Menus are clipped by the window's edge. That is why the Plan menu is its own window. Every `select` in a desktop window is checked in its window size.

### Dashboard light or dark

The dashboard follows the system: Soft light or Soft dark (owner's decision, ticket 01).

### Fonts

The dashboard keeps Inter and the desktop keeps the system font, as in the prototypes the owner approved. Geist Mono is used for numbers and code.

## What becomes what

Dashboard (`whisper_web/`):

| Today | Kosmos |
| --- | --- |
| `components/ui/` (11 Kosmos components) | Moved as they are into `packages/ui` |
| `components/layout/sidebar*.tsx`, `use-sidebar-animation.ts` | `app-sidebar` block. `brand-mark.tsx` stays Whisper's |
| `components/layout/search-*.tsx` | `command-menu` block with `kbd` |
| `components/activity/stats-cards.tsx` | `stat-card` |
| `components/activity/session-list.tsx`, `session-card.tsx` | `card` rows with `badge`, `empty`, `skeleton` |
| `components/activity/session-header.tsx` | `page-header` block |
| `components/activity/session-summary.tsx`, `qa-list.tsx`, `transcript-viewer.tsx`, `transcript-sidebar.tsx` | `panel`, `scroll-area`, `detail-drawer` |
| `components/activity/message-bubble.tsx`, `markdown.tsx` | Stay Whisper's, colored by Kosmos tokens |
| `components/activity/copy-button.tsx` | Ghost icon `button` with `tooltip` |
| `app/settings/`, `components/settings/settings-tabs.tsx`, `app/personalize/` | `settings` block with `tabs`, `field`, `switch`, `select`, `textarea` |
| `app/login/` | `auth-forms` block |
| `components/shared/confirm-dialog.tsx`, `toaster.tsx` | `dialog`, `toast` |
| `components/shared/loading-screen.tsx`, `try-again.tsx` | `skeleton`, `error-page` block |

Desktop (`src/renderer/`):

| Today | Kosmos |
| --- | --- |
| `header/control-bar.tsx`, `sign-in-bar.tsx` | Ghost icon `button`, `kbd`, `tooltip` in a Whisper pill shell |
| `header/onboarding.tsx` (permission setup) | `card`, `button`, `status` |
| `ask/ask-input.tsx`, `ask-thread.tsx`, `ask-header.tsx` | `prompt-composer`, `assistant-message`, `button` |
| `listen/transcript-view.tsx`, `summary-view.tsx` | Whisper lines on Kosmos tokens, `panel`, `select` for the Whisper Preset picker |
| `settings/settings.tsx` | `button`, `switch`, `separator` |
| `shared/ai-picker.tsx` | `radio-group` or `model-select` |
| `plan/plan.tsx` | `usage-meter`, `button` |
| `recovery-toast/` | The `toast` look (the window stays its own window) |
| `screenshot/` | Glass shell with a `card` inside |
| `shared/failure-notice.tsx` | `alert` |
| `shared/markdown/` | Stays Whisper's, colored by Kosmos tokens |

## Order

1. The owner picks the Kosmos preset (ticket 01).
2. The shared package exists and one button renders in both apps (ticket 02).
3. The dashboard, one area per ticket (03 to 07).
4. The desktop, one group of windows per ticket (08 to 11).
5. Delete what is left, and run the desktop screenshots once (12).

Dashboard first, because it already has 11 Kosmos components and a screenshot run that agents can do alone. The desktop screenshots open windows on the owner's screen, so the desktop goes second and is proven once at the end.

Other branches change the same files today. Dashboard tickets 04 to 06 start after `refactor/dashboard-small-modules` merges into `dev`. Desktop tickets 08 to 11 start after the desktop refactor branches (`refactor/ask-service-fresh`, `refactor/fresh-audio-streams`, `refactor/permissions-config-shortcuts`, `refactor/window-manager-fresh`) merge or are dropped.

## How to prove no screen broke

- **Every ticket.** `pnpm check` passes.
- **Dashboard tickets.** Run `.scratch/dashboard-review/screens/run.sh --build` on `dev` before the change, then on the branch after it. It renders the 36 dashboard screens in a headless browser against in-memory data and compares them with the saved images. The pull request lists every changed screen and why. The owner looks at them. Only after the owner approves does the agent run `run.sh update` to save the new images.
- **Ticket 03** changes every screen at once (fonts and preset). The owner approves that set once. After that, each ticket should change only the screens of its own area.
- **Desktop tickets.** `pnpm test` and the theme tests cover what they can. Ticket 12 runs the window screenshots (`pnpm test:e2e`, `tests/e2e/screenshots.spec.ts`, 9 images) when the owner asks. A fix to one window is proven by running that one test alone.
- **Theme tests.** `whisper_web/__tests__/theme.test.ts` and `tests/unit/renderer/theme.test.ts` move to the new token files in the ticket that moves the tokens.

## What to delete afterwards

- `whisper_web/components/ui/` (moved to `packages/ui`) and `whisper_web/components.json`. The root `components.json` moves to `packages/ui`.
- The old page color tokens in `whisper_web/app/theme.css`.
- The renderer tokens and per-window CSS that Kosmos replaces: most of `src/renderer/styles/theme.css` and the `*.css` file in each window folder.
- `whisper_web/DESIGN.md` and `src/renderer/DESIGN.md`. The chosen variant from `variants/` becomes `packages/ui/DESIGN.md`.
- The parked `.scratch/kosmos-presets/` and the `feat/kosmos-presets` branch.
- The prototype branches `proto/kosmos-dashboard` and `proto/kosmos-desktop`, once ticket 01 is resolved.
- Doc lines that point at the removed files: `CLAUDE.md`, `src/renderer/CLAUDE.md`, `GLOSSARY.md`.

## Tickets

| # | Ticket | Type | Model | Blocked by |
| --- | --- | --- | --- | --- |
| 01 | [Owner picks the Kosmos preset](issues/01-owner-picks-the-preset.md) | grilling | Opus | None |
| 02 | [Shared UI package, proven in both apps](issues/02-shared-ui-package.md) | task | Opus | 01 |
| 03 | [Dashboard on the shared package and the preset](issues/03-dashboard-on-shared-package.md) | task | Sonnet | 02 |
| 04 | [Dashboard sidebar and search](issues/04-dashboard-sidebar-and-search.md) | task | Opus | 03 |
| 05 | [Dashboard activity and session pages](issues/05-dashboard-activity-pages.md) | task | Opus | 03 |
| 06 | [Dashboard settings, personalize and login](issues/06-dashboard-settings-and-login.md) | task | Opus | 03 |
| 07 | [Dashboard cleanup and design file](issues/07-dashboard-cleanup.md) | task | Sonnet | 04, 05, 06 |
| 08 | [Desktop glass layer and theme](issues/08-desktop-glass-and-theme.md) | task | Opus | 02 |
| 09 | [Header and permission setup](issues/09-desktop-header.md) | task | Opus | 08 |
| 10 | [Ask and Listen](issues/10-desktop-ask-and-listen.md) | task | Opus | 08 |
| 11 | [Settings, Plan menu, toast and screenshot](issues/11-desktop-small-windows.md) | task | Opus | 08 |
| 13 | [Desktop transparency slider](issues/13-desktop-transparency-slider.md) | task | Opus | 08 |
| 14 | [Ask model, effort and context ring](issues/14-ask-model-effort-and-context-ring.md) | task | Opus | 10 |
| 12 | [Delete the old styles and run the window screenshots](issues/12-delete-and-prove.md) | task | Sonnet | 07, 09, 10, 11 |

## Not in scope

- WhisperAPP and its website. Its account settings page moves to Kosmos in its own repo (`WhisperAPP/.scratch/kosmos-settings/`).
- Changes inside the Kosmos UI repo. A missing component is asked for there, not built here.
- New features, except the four the owner asked for with the preset: the transparency slider (13), the model, effort and context ring in Ask (14), the me/them transcript bubbles (10) and the denied-permission state in the first-run setup (09). Every other screen keeps what it does today.
