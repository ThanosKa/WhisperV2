# 02: Shared UI package, proven in both apps

Status: done
Type: task
**Model:** Opus (new workspace package and build wiring for Next and electron-vite, and unknown failures are likely)
Blocked by: 01

## What to build

Create `packages/ui` (name `@whisper/ui`) as the spec's "One shared package" section describes, and prove that one Kosmos `button` renders in both apps from it. Nothing else moves yet.

- `packages/ui/package.json` with the Kosmos runtime dependencies (`@base-ui/react`, `class-variance-authority`, `lucide-react`, `tw-animate-css`). `packages/ui/components.json` points `@kosmos` at the Kosmos site.
- `pnpm-workspace.yaml` lists `packages/ui`. The root lists `@whisper/ui` as a dev dependency.
- `packages/ui/styles/kosmos.css` with the tokens and the one preset import line. `packages/ui/styles/presets/` holds all five presets from the Kosmos **Get code** output, so the swap can be tried.
- `whisper_web/next.config.mjs` gets `transpilePackages: ["@whisper/ui"]`. Each app's CSS gets an `@source` line for `packages/ui`.
- One page in each app renders the shared `button`. Remove it again before merging, or keep it if ticket 03 or 08 needs it.

If Next or electron-vite refuses the package, switch to the fallback in the spec (a `src/ui/` folder) and write down why under `## Comments`.

## Done when

- `pnpm check` and `pnpm build` pass.
- Changing the preset import line in `kosmos.css` changes the button's color in both apps (checked by hand once, written down).
- `imports.test.ts` passes without a change, or the change is explained.

## Comments

The package worked, so the `src/ui/` fallback was not needed. Next (with `transpilePackages`) and electron-vite both took `@whisper/ui` through its `exports` (`./components/*`, `./lib/*`, `./styles/*`), and Tailwind found its classes through the `@source` lines.

- The Kosmos site was not running on `localhost:3000` (another app held the port), so the shadcn CLI was not used. The files were copied from the kosmos-ui checkout instead: `styles/kosmos.css` is `registry/kosmos/styles/tokens.css` as it is, followed by the preset import; each `styles/presets/<name>.css` is what the site's **Get code** prints (`presetCss` from the site's lib, run on each preset's default choice). `.oxfmtrc.json` skips `packages/ui/styles/presets/`, so the files stay byte copies. The button is the dashboard's Kosmos button (already adapted to the strict TypeScript settings), with its `cn` import pointed at `@whisper/ui/lib/cn`. Once the site runs, `pnpm dlx shadcn add -c packages/ui @kosmos/<name>` installs into the package.
- Proof (the commit "render the shared button on a proof page in each app", removed in the next commit): a `/kosmos-proof/` dashboard page and a `kosmos-proof` renderer entry, both rendering the shared `Button variant="primary"`, loaded in headless Chromium from the `pnpm build:all` output. With Soft: dashboard background `lab(43.36 24.86 -81.27)` (Next turns the oklch into lab), desktop `oklch(0.537 0.232 261.9)`, both 16px radius and 30px high, white text. After changing the import line to `warm.css` and rebuilding: dashboard `lab(45.51 58.73 80.92)`, desktop `oklch(0.545 0.2 40)`, both 10px radius. The line is back on `soft.css`.
- Nothing changed on screen: all 36 dashboard screens matched pixel for pixel (`.scratch/dashboard-review/screens/run.sh`). The renderer's `@source` line adds only the button's utility classes to each window's CSS, and no window uses them.
- `imports.test.ts` passed without a change: a package specifier is allowed.
- `pnpm typecheck` now also runs `tsc -p packages/ui/tsconfig.json`, since no app imports the button until ticket 03.
