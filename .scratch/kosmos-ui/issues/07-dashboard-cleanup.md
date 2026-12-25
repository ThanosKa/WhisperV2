# 07: Dashboard cleanup and design file

Status: done
Type: task
**Model:** Sonnet (deletes unused tokens found by a search, and moves one doc)
Blocked by: 04, 05, 06

## What to build

- Delete the old page color tokens in `whisper_web/app/theme.css` that nothing uses any more (`rg` for each name first).
- Move `whisper_web/__tests__/theme.test.ts` to check the Kosmos tokens.
- Copy the chosen `variants/<preset>/DESIGN.md` to `packages/ui/DESIGN.md`. Delete `whisper_web/DESIGN.md`. Fix the doc lines in `CLAUDE.md` and `GLOSSARY.md` that point at it.

## Done when

- `pnpm check` passes.
- `run.sh --build` shows no changed screens.

## Comments
