# 12: Delete the old styles and run the window screenshots

Status: open
Type: task
**Model:** Sonnet (follows the spec's delete list, and the owner runs the screenshots)
Blocked by: 07, 09, 10, 11, 13, 14

## What to build

Work through "What to delete afterwards" in the [spec](../spec.md):

- The renderer tokens in `src/renderer/styles/theme.css` that nothing uses any more, and every per-window `*.css` rule that Kosmos replaced.
- `src/renderer/DESIGN.md`, and the doc lines in `CLAUDE.md` and `src/renderer/CLAUDE.md` that point at it. They now point at `packages/ui/DESIGN.md`.
- `.scratch/kosmos-presets/`, the `feat/kosmos-presets` branch and the two prototype branches.

## Done when

- `pnpm check`, `pnpm test:integration` and `pnpm build` pass.
- The owner runs `pnpm test:e2e` once. All 9 window screenshots match, or each changed one is approved and saved.
- The spec's status is `resolved`.

## Comments
