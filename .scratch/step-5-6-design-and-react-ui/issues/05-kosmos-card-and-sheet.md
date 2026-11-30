# 05: `card` and `sheet` in Kosmos

**What to build:** the Kosmos registry has `card` and `sheet`, so the dashboard can take every component it uses today from Kosmos. Work happens in `~/Desktop/Cursor/kosmos/kosmos-ui`, under that repo's own `AGENTS.md` and `CODING_STANDARDS.md`. Follows [the spec](../spec.md), "The dashboard", "Kosmos first".

**Blocked by:** None (can start immediately)

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Starts from shadcn/ui's Base UI variants of `card` and `sheet`, restyled to the Kosmos style, as Kosmos's ADR 0010 describes. If Base UI has no fitting part for `sheet`, stop and switch to Opus.

- [ ] `card` and `sheet` are registry items built on Base UI, in the Kosmos style, reading only Kosmos's tokens, each with its third-party notice line (Kosmos ADR 0010) and `"tier": "free"`
- [ ] Each has the docs page, examples and preview Kosmos's other components have
- [ ] Kosmos's own lint, type-check, tests and `registry:check` pass, and `registry:build` produces both items
- [ ] A branch from Kosmos's `dev` (`feature/` prefix), commits in Kosmos's format (no `Co-Authored-By`), pushed, and a PR into Kosmos's `dev` with the `pr` skill. Merging is the owner's; the PR link is recorded in this ticket's comments
- [ ] Nothing in WhisperV2 changes in this ticket
- [ ] Kosmos's own checks pass; the WhisperV2 suites are not run here

## Comments

- 2026-11-29: built on Kosmos branch `feature/card-and-sheet` (8094bd4 card, 49d0019 sheet, ceeb1ea changelog), from `dev` at 22227a5; 3 local commits, **not pushed**, PR not opened (waits for the owner's OK). PR body drafted.
- Kosmos oxlint, lint:mdx, prose, format:check, typecheck, `registry:build` and `registry:check card` / `sheet` pass. `pnpm test`: 402 pass, 5 fail, the same 5 that fail on plain `dev` (Recharts selectors, site-check browser tests, toast naming).
- Card is plain `div` parts (Base UI has no card part); Sheet is Base UI Dialog with `side` top/right/bottom/left. Kosmos names `SheetBackdrop` where shadcn has `SheetOverlay`.
- `"tier": "free"` is not set: Kosmos's registry accepts `meta.tier` only on block items, and a `ui` item is free by default.
- Not checked in a browser.

- 2026-11-29, owner: `sheet` dropped. Kosmos already had `drawer` (Base UI Drawer, docks to any edge, same parts), so `sheet` was a duplicate; the dashboard uses `drawer` instead. The Kosmos branch is now `feature/card` (8094bd4 card, aeef353 changelog), still not pushed; the old branch is kept as `backup/card-and-sheet` until the owner says to delete it.
- 2026-11-30: `card` merged into Kosmos `dev` as https://github.com/ThanosKa/kosmos-ui/pull/121 (squash), CI green. Resolved.
