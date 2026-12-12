# 03: Dashboard on the shared package and the preset

Status: claimed
Type: task
**Model:** Sonnet (moves 11 files and rewrites import paths from an exact list)
Blocked by: 02

## What to build

- Move the 11 components in `whisper_web/components/ui/` (and `button.test.tsx`) into `packages/ui`. Point every import at `@whisper/ui`.
- `whisper_web/app/globals.css` imports `kosmos.css` with the chosen preset. Keep the old page color tokens in `app/theme.css` for now, so screens that still use them keep working.
- Keep Inter in `whisper_web/app/layout.tsx` and add Geist Mono for numbers and code. Add the Soft dark tokens and follow the system setting (`prefers-color-scheme`).
- Delete `whisper_web/components.json`.

## Done when

- `pnpm check` passes.
- `.scratch/dashboard-review/screens/run.sh --build` runs. Every one of the 36 screens is expected to change (font and preset). The PR shows a few of them side by side. After the owner approves, run `run.sh update`.

## Comments

- 2026-12-12, branch `feat/kosmos-dashboard-soft`: built. Waiting for the owner to approve the screens, then `run.sh update`, then resolve.
  - The 11 components and `button.test.tsx` are in `packages/ui/components` (Vitest project `ui`); the dashboard imports `@whisper/ui/components/<name>` and `@whisper/ui/lib/cn`. Deleted the duplicate dashboard button, `whisper_web/lib/cn.ts`, `whisper_web/components.json` and the duplicate `LICENSE-SHADCN-UI`.
  - `app/theme.css` no longer defines any Kosmos name: Kosmos plus the Soft preset are the one source, light and dark. The old page color names are kept, as asked, but each now points at a Kosmos variable (a literal light value would have stayed light in dark mode). Ticket 07 deletes the names nothing reads.
  - Dark: `app/layout.tsx` sets `.dark` on `<html>` from `prefers-color-scheme`, before the first paint. Inter stays the sans font through `--font-geist-sans`; Geist Mono is `font-mono`.
  - The screens harness now has a `dark` project (`baselines-dark/`, compared once it exists), `run.sh shoot <dir>` and `side-by-side.mjs`. All 36 screens change in light and in dark.
