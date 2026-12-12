# Kosmos desktop prototype: how it was built

A throwaway prototype on branch `proto/kosmos-desktop`. It rebuilds the overlay windows (header, Listen, Ask, Settings) from Kosmos UI components and lets you flip between five Kosmos presets live. Nothing in `src/` imports it. The real migration should follow the steps below, with the differences listed at the end.

## Run it

```sh
cd prototypes/kosmos
pnpm dev            # http://127.0.0.1:5199/
```

- `?v=1` to `?v=5` opens a preset: Warm, Soft, Console, Night, Iris.
- `&still` freezes the timers (transcript stream, clock), for screenshots.
- Keys: 1 to 5 or the arrow keys switch the preset; R replays the entrance.

Screenshots of every preset and window, with a console check that fails on any error or warning:

```sh
cd prototypes/kosmos
pnpm dev &                                                     # the script needs the dev server
NODE_PATH=../../node_modules nice -n 10 node scripts/screenshots.mjs
```

They land in `prototypes/kosmos/screenshots/` as `<n>-<preset>-<window>.png`.

### Component catalog

`http://127.0.0.1:5199/catalog.html` (linked from the scene's bottom-right corner) shows every Kosmos component the migration uses, in Soft only, in three columns: Desktop (Soft dark on today's glass over the blurred call), Dashboard (Soft, with a light and dark switch) and Site (Kosmos with WhisperAPP colors under `.site-scope`). A dashed cell means that app does not use the component. The "Agent UI for Ask" group marks each agent component Fits or Does not fit; Ask answers show the model with its version and never show feedback thumbs, the composer has the memory ring (fake numbers) and the AI picker has the five efforts. The "Whisper's icons" group lists every icon each app draws, where it is used, and which ones the two apps share or draw differently (`catalog/whisper-icons.tsx` holds them; desktop cells use them in place of lucide). The "Desktop app, window by window" group walks First run, the header, Listen, transcript, insights, failure notices, the plan window, the recovery toast, the screenshot preview and Settings; each note names the real file it mirrors. The Transparency slider (`glass.ts`, also in the scene's Settings window) sets `--glass-opacity` from 0 to 100, step 5, today 55.

```sh
NODE_PATH=../../node_modules nice -n 10 node scripts/catalog-screens.mjs
```

It clicks every control (the steps of the newer sections live in `scripts/steps/*.mjs`; `STEPS=ask,icons` runs only those and writes to a temp folder), fails on any console error or warning or any step that does not do what it should, measures text contrast on the glass at 0, 55 and 100%, and saves each section to `screenshots/catalog/<nn>-<id>[-state].png`. Popups find their column through `lib/portal-container.ts`: each column renders its own portal root with its own scope, and the popup wrappers fall back to it.

## Steps

### 1. Give the CLI a project of its own

The shadcn CLI needs a `package.json` next to `components.json`. Without one it starts an interactive init. Run from the repo root, it would write into the production `src/renderer/styles/tailwind.css`. So the prototype is its own pnpm workspace package:

- `pnpm-workspace.yaml`: `- prototypes/kosmos` in `packages`.
- `prototypes/kosmos/package.json`: React 19, `@base-ui/react`, `class-variance-authority`, `cn` (the clsx plus tailwind-merge helper that `lib/cn.ts` configures), `lucide-react`; Vite, `@vitejs/plugin-react`, Tailwind v4 and `@tailwindcss/vite` as dev dependencies.
- `.oxlintrc.json` and `.oxfmtrc.json`: `prototypes/**` in `ignorePatterns`, so `pnpm check` skips it.
- It lives at the repo root, not under `src/renderer/`, because the renderer typecheck and `tests/unit/renderer/{imports,theme}.test.ts` scan that folder.

### 2. Point components.json at the Kosmos registry

`prototypes/kosmos/components.json` sets `tailwind.css` to `kosmos.css`, the aliases to `@proto/*`, and one registry:

```json
"registries": { "@kosmos": "http://127.0.0.1:4319/r/{name}.json" }
```

`@proto/*` maps to the prototype folder in `tsconfig.json` (`paths`, no `baseUrl`: TS 6 rejects it) and in `vite.config.mjs` (`resolve.alias`).

### 3. Serve the registry

The built registry JSON is in `kosmos-ui/public/r/`. A static server is enough; nothing in kosmos-ui is built or changed:

```sh
cd ../kosmos/kosmos-ui/public        # from Whisper/, i.e. Desktop/Cursor/kosmos/kosmos-ui/public
python3 -m http.server 4319 --bind 127.0.0.1
```

### 4. Add the components the Kosmos way

From `prototypes/kosmos`:

```sh
pnpm dlx shadcn@latest add http://127.0.0.1:4319/r/tokens.json --yes
pnpm dlx shadcn@latest add \
  http://127.0.0.1:4319/r/{button,badge,kbd,separator,select,switch,input-group,scroll-area,segmented-control,assistant-message,shimmer,empty,status,usage-meter,tooltip,avatar,card}.json --yes
```

The catalog added the rest the same way. `reasoning`, `tool-call`, `plan-checklist` and `lib/format` were copied from the registry source with the imports rewritten to `@proto/`, because the CLI rewrites `kosmos.css` on every add (restore it with `git checkout kosmos.css`).

`registryDependencies` (popover, collapsible, input, `lib/cn`, `lib/css-vars`, `hooks/use-mounted`) resolve through the `@kosmos` entry. The files land in `ui/`, `lib/` and `hooks/`. This was the install method that worked.

### 5. Hand edit: make the theme switchable

The CLI writes every theme value into `@theme inline`. Inline values are baked into the utilities, so a preset that changes `--radius` or `--font-sans` at runtime has no effect. In `kosmos.css` the literal lines (radii, fonts, durations, easings, shadows) moved to a non-inline block:

```css
@theme static {
  /* literals that a preset may override at runtime */
}
```

The `@theme inline` block keeps only the `--color-*: var(--…)` mappings. The untouched CLI output is not committed; rerun step 4 to see it.

### 6. Add the missing keyframes

The `tokens` registry item has no `css` field, so `@keyframes shimmer` and `@keyframes reveal-fade` never arrive, and `Shimmer` and the streaming fade do nothing. `app.css` adds both by hand. The registry JSON also writes `150ms` where the source `tokens.css` writes `var(--transition-duration-fast)`.

### 7. Generate the preset styles

```sh
pnpm presets     # node scripts/build-presets.mjs [path-to-registry/r]
```

It reads `preset-{warm,soft,console,night,iris}.json` and writes `presets.css` (do not edit it). Each preset's `cssVars` and `css` (the `data-slot` rules) are scoped to `[data-preset=<name>]`: `:root` becomes `[data-preset=x]`, `.dark` becomes `[data-preset=x].dark`, other selectors get a `[data-preset=x] ` prefix, comma lists are split, and `@media` blocks are walked. The harness puts `data-preset` and `.dark` on `<html>`, so portalled popups (Select) get the preset too.

### 8. Decide the glass per preset

`glass.css` styles `[data-slot="overlay-window"]` (the `OverlayWindow` in `windows/shell.tsx`) once per preset:

| Preset | Mode | Surface |
| --- | --- | --- |
| Warm | light | solid, no blur |
| Soft | light | 70% white, blur 28px |
| Console | dark | opaque, hairline frame, 6px radius, mono uppercase labels |
| Night | dark | 93% plus blur 10px, rim light |
| Iris | dark | 80% plus blur 20px, raised keys |

The header and toast are pills. The entrance uses `--transition-duration-overlay` and `--ease-power3-out` from the tokens.

### 9. Fake the main process

`fake/main.ts` installs a `window.api` with the same groups the real preload exposes (`listen`, `ask`, `settings`, `shortcuts`, `events.on`) over an in-memory store. It streams the sales call in `fake/content.ts`, answers Ask with markdown, and drives every control. Windows read it with `useMain()`.

## Where the real migration differs

- Install into the app, not a side package: a `components.json` at the repo root with `tailwind.css` pointing at `src/renderer/styles/tailwind.css` and `ui` at `src/renderer/shared/ui`. Do step 5 and step 6 there too.
- One preset, not five: `pnpm dlx shadcn@latest add http://…/r/preset-<name>.json`. No generator, no `data-preset` scoping.
- Production skips Tailwind preflight. Kosmos assumes it: `border border-transparent` needs preflight's `border-style: solid`, and buttons need its reset. Add those two rules, or turn preflight on and check every window.
- `tests/unit/renderer/theme.test.ts` wants every token in `src/renderer/styles/theme.css`, recorded in `src/renderer/DESIGN.md`, passed to Tailwind by reference, and no preflight or Tailwind default scales. The Kosmos tokens must move into that file and the test must be updated with them.
- The header here is sized by its content and is wider than 353px. `header:resize` in main needs the new size.
- Listen's "Show Insights" text toggle became a `SegmentedControl` (Transcript / Insights).
- Settings opens over Ask, as it does today.
- Glass: the real windows are transparent Electron windows, so `backdrop-filter` blurs only the window's own pixels unless `vibrancy` is set in main. Soft, Night and Iris need that check on a real Mac.
