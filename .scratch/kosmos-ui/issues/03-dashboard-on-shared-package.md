# 03: Dashboard on the shared package and the preset

Status: open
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
