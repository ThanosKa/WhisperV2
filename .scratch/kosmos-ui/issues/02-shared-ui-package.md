# 02: Shared UI package, proven in both apps

Status: open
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
