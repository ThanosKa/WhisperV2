# Whisper dashboard on Kosmos: how this prototype was built

A throwaway prototype: the dashboard's main screens (My Activity, session details with the transcript, Personalize, Settings) rebuilt from Kosmos UI components and blocks, with a picker that swaps the five Kosmos presets live (Warm, Soft, Console, Night, Iris) and a light/dark switch. Nothing in production imports it. The real migration should follow the steps below, and the "What fought back" list is what it has to solve.

## Run it

```sh
cd whisper_web
nice -n 10 pnpm exec next dev -p 3077
# open http://localhost:3077/prototypes/kosmos/
```

- Keys: `1`–`5` or `←`/`→` switch the preset, `D` switches light/dark. Clicks on the picker (bottom center) and the Light/Dark pill (top right, under open drawers and dialogs) do the same.
- The URL keeps the choice: `?v=1..5` (preset), `?mode=light|dark`, `?screen=activity|session|personalize|settings`, `&id=<session id>`, `&tab=profile|privacy`.
- Edits (rename, delete, saved instructions, the error report switch) live in memory and survive preset switches; a reload resets them.
- Screenshots of every preset x screen x mode: with the server running, `nice -n 10 node whisper_web/app/prototypes/kosmos/scripts/shoot.mjs http://localhost:3077 [filter]` from the WhisperV2 root. They land in `screenshots/` (`<preset>-<mode>-<screen>.png`), and the script prints `console clean` or every console error and warning.

## 1. Install Kosmos the way a Kosmos user does (shadcn CLI)

The shadcn CLI worked, pointed at the Kosmos registry's built JSON. Kosmos is not published, so serve the built registry folder over HTTP:

```sh
# terminal 1: serve the Kosmos registry (kosmos-ui is read only; no build needed, public/r is committed)
cd ../kosmos/kosmos-ui/public && python3 -m http.server 4870 --bind 127.0.0.1
```

The CLI reads `components.json` from the folder it runs in and has no flag for another config file, so swap the prototype's config in for the run and put the real one back:

```sh
# terminal 2, in whisper_web
cp components.json /tmp/components.json.orig
cp app/prototypes/kosmos/components.prototype.json components.json
touch app/prototypes/kosmos/_kosmos/cli-tokens.css   # the CLI writes tokens here and fails if it is missing
nice -n 10 pnpm dlx shadcn@latest add \
  @kosmos/app-sidebar @kosmos/sidebar @kosmos/page-header @kosmos/panel @kosmos/stat-card \
  @kosmos/data-table @kosmos/table @kosmos/badge @kosmos/status @kosmos/dropdown-menu \
  @kosmos/dialog @kosmos/drawer @kosmos/input @kosmos/input-group @kosmos/tabs \
  @kosmos/segmented-control @kosmos/empty @kosmos/skeleton @kosmos/tooltip @kosmos/kbd \
  @kosmos/command @kosmos/card @kosmos/avatar @kosmos/scroll-area @kosmos/select @kosmos/field \
  @kosmos/switch @kosmos/radio-group @kosmos/textarea @kosmos/copy-field @kosmos/separator \
  @kosmos/sonner @kosmos/alert @kosmos/meter @kosmos/accordion @kosmos/collapsible \
  @kosmos/button @kosmos/settings \
  @kosmos/command-menu @kosmos/detail-drawer @kosmos/projects-table @kosmos/chart \
  --yes --overwrite
cp /tmp/components.json.orig components.json
rm app/prototypes/kosmos/_kosmos/cli-tokens.css      # replaced by the generated CSS below
rm -rf public/logos                                  # sample logos the blocks pull in
# later removed as unused: components/{detail-drawer,page-header,projects-table}, hooks/use-controlled, ui/alert
```

`components.prototype.json` is the real config with every alias pointed into `app/prototypes/kosmos/_kosmos/` and the registry `"@kosmos": "http://127.0.0.1:4870/r/{name}.json"`. For the real migration, use the existing `components.json` (aliases into `components/ui`) and add only the `registries` entry.

What the CLI did besides writing files: it added `@tanstack/react-table`, `react-is`, `recharts` and `sonner` to `whisper_web/package.json`, and it bumped `lucide-react` from `^0.294.0` to `^1.89.0`. That bump goes against the deliberate 0.294 pin in `pnpm-workspace.yaml`; the Kosmos blocks use icon names 0.294 does not have. The migration has to decide: take the new icons (and check the dashboard's own icons for redraws) or rename icons in the Kosmos files.

## 2. Tokens and presets: generated CSS, scoped so they swap live

```sh
node app/prototypes/kosmos/scripts/build-kosmos-css.mjs   # in whisper_web; reads ../kosmos/kosmos-ui/public/r
```

It reads `tokens.json` and `preset-<id>.json` and writes `kosmos.generated.css`:

- The base tokens as Kosmos's own `tokens.css` has them: values that point at a mode var go in `@theme inline`, literal values (type weights and tracking, durations, easing) in `@theme static`, so a preset can override them at run time.
- Each preset under `html[data-kosmos-preset="<id>"]`: its `cssVars.theme` and `cssVars.light` vars on the scope, `cssVars.dark` on `html[data-kosmos-preset="<id>"].dark`, and its `css` (the data-slot style rules) with every selector prefixed by the scope (`:root` becomes the scope, `.dark` and `:root:not(.dark)` keep their meaning).

`kosmos.css` is the prototype's own Tailwind entry, imported only by `layout.tsx`: `@import "tailwindcss" source(none)` plus `@source "./"`, so it builds utilities from this folder alone. It imports `tw-animate-css`, a copy of the `shadcn` package's `tailwind.css` (`_kosmos/shadcn-tailwind.css`), the generated CSS, and the Kosmos keyframes. The harness sets `data-kosmos-preset` and the `dark` class on `<html>` (not on a wrapper), because menus, dialogs, drawers and toasts render in portals under `<body>`.

Fonts: Kosmos fonts do not change between presets. Whisper keeps Inter: `layout.tsx` loads Inter as `--font-inter` and Geist Mono as `--font-geist-mono`, and `kosmos.css` points Kosmos's `--font-geist-sans` at Inter.

## 3. The production files this prototype touches (undo with the prototype)

- `components/layout/client-layout.tsx`: returns bare children for `/prototypes` paths, so the prototype skips Whisper's sidebar and the sign-in check (`next dev` has no `/api`, so the sign-in check would send it to `/login`).
- `__tests__/theme.test.ts`: skips folders named `_kosmos` (Kosmos source, like `components/ui`). The prototype's own screens are still checked: tokens only, no hex, palette class or pixel radius.
- `../.oxlintrc.json`: ignores `whisper_web/app/prototypes/**`.
- `package.json`, `../pnpm-lock.yaml`, `LICENSE-SONNER`: the CLI's dependency changes above.
- One Kosmos block edited after install, as Kosmos intends (the code is yours): `_kosmos/components/app-sidebar.tsx` takes a `viewsLabel` and hides the views group when it is empty (it hard-coded "Saved views").

## 4. What fought back (the migration's to-do list)

- **The tokens item ships no keyframes.** `@kosmos/tokens` has `--animate-reveal-fade` and `--animate-shimmer` but not the `reveal`, `reveal-fade` and `shimmer` keyframes; `kosmos.css` adds them.
- **The CLI does not add `shadcn/tailwind.css`.** The components use its `data-open`, `data-checked`, `data-active`, ... variants and accordion keyframes; Kosmos's own site imports it. Fix for the migration: `pnpm add -D shadcn` and `@import "shadcn/tailwind.css"` in `globals.css` (the prototype uses a copy).
- **The CLI inlines every theme token.** It writes `cssVars.theme` into `@theme inline`, which bakes font weights, tracking and durations into the utilities. A preset's type and motion values then cannot change at run time, only by rebuilding. Declaring the literal ones `@theme static` (as Kosmos's own `tokens.css` does) fixes it.
- **Kosmos source fails Whisper's TypeScript settings.** About 50 errors across 18 files under `exactOptionalPropertyTypes`, all "pass `undefined` to an optional prop". A `tsconfig` exclude does not help: Next's generated route validator imports every page, so `pnpm typecheck` reaches the prototype anyway. The copy here was fixed by hand without changing behavior (`| undefined` on the optional props, or the key left out when undefined). One cause is Next's own: `next/dist/compiled/@vercel/og/types.d.ts` adds `tw?: string` to React's DOM attributes, which clashes with Base UI's merged props (`sidebar.tsx`, `separator.tsx`). Kosmos should ship code that passes `exactOptionalPropertyTypes`.
- **Kosmos source fails Whisper's lint rules.** Whisper bans comments, `useEffect`, `useMemo` and `useCallback`; Kosmos files use all four (the sidebar alone has dozens of hits). The existing `components/ui` files were rewritten by hand for this (commits `f28e6aa`, `126771a`). Every new Kosmos part needs the same pass, or a lint override for `components/ui`.
- **The CLI needs the tokens CSS file to exist** and fails with `ENOENT` (or `proxyOf` on an empty file) otherwise; the components are written before the failure, so the install still works.
- **One preset at a time is the design.** Kosmos writes a preset's CSS for `:root`; swapping live needs the scope rewrite in `build-kosmos-css.mjs`. In production only one preset is needed, so the migration can install it with `shadcn add @kosmos/preset-<id>` and skip the generator (with the inline caveat above).
- **`DataTableSearch` freezes under React Compiler.** It reads `table.atoms.globalFilter.get()` during render without subscribing, and Whisper builds with `reactCompiler: true`, so the field keeps its first value and cannot be edited or cleared. The same code is in Kosmos's `registry/kosmos/ui/data-table.tsx`; it needs `<Subscribe>` like the other table parts (and `value`/`onChange` props). The Activity screen uses its own `TitleSearch` on the Kosmos `Input` instead.
- **`DataTableContent` forces `min-w-max`**, so a `w-full` cell squeezes the other columns out; the Activity title cell drops `w-full`. An empty table keeps its header row with no rows under it.
- **`PageHeader` always renders search and a Filter menu** (with sample filters when none are passed), so no screen here could use it; every header is hand-built. Kosmos needs a title-only variant or a way to hide both.
- **`SettingsCard` has no slot for extra actions** (Reset, "Use this preset" sit in the card body), its `ConfirmDialog` is private, and `useSettingsForm` cannot take a new saved value from outside, so Personalize keeps its own state.
- **Missing parts:** no chat or timeline (the transcript bubbles are hand-built from tokens), no AlertDialog (delete confirms with a plain Dialog), no read-only text block (the role prompt is a muted inset box), no external-link text style.
- **Smaller notes:** `MeterValue` caps at max, so the 2,140/2000 count is printed through its render function. A disabled Base UI button shows a tooltip only with `focusableWhenDisabled`. The transcript's "me" bubbles use the accent at full strength, loud under Warm (orange) and Iris (blue-violet).
- **Term clash.** Whisper's "Preset" is a role (Customer Support, Meetings, Recruiting, Sales, School); Kosmos's is a look. The UI never says Kosmos; in docs, say "Kosmos preset".
