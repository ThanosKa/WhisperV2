# 03: The Electron theme file, the merged palette and its DESIGN.md

**What to build:** every color, shadow, radius, type and motion value of the Electron UI lives in one theme file under Kosmos's variable names; the Lit CSS reads it, and the user sees no change. The colors are merged into a small palette. `src/renderer/DESIGN.md` records the tokens. Follows [the spec](../spec.md), "Step 5: tokens and DESIGN.md".

**Blocked by:** 02

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Measures and judges which colors merge, and maps 114 colors, 37 shadows, 15 radii and 13 font sizes to token names.

- [ ] One theme file holds every value, under the names of Kosmos's `tokens` item; Whisper values with no Kosmos name get a new variable in Kosmos's naming style. One dark set, no light/dark switch
- [ ] Colors merge only when their CIEDE2000 difference is under 2, measured on the color drawn over the surface it sits on, alpha included. Font sizes, radii, shadows, easings and durations become tokens as they are; only identical values share one
- [ ] The theme file is loaded in the three HTML pages, and every literal value in the Lit CSS is replaced by its variable. A search of the Lit CSS finds no color, shadow or radius literal left
- [ ] Every screenshot (the six and ticket 02's) passes at today's tolerance with no re-baseline. A merge that fails a screenshot is undone, and the two colors stay separate tokens
- [ ] The comments record every merge (old value to token) and the final token count
- [ ] `src/renderer/DESIGN.md` follows `DESIGN.skeleton.md` in the workspace's parent folder, written like `DESIGN.example-paws-and-paths.md`: colors, typography, spacing (Tailwind's scale, no arbitrary pixel values), radius, elevation, motion, and component tokens; it says the theme file is the one place for values
- [ ] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
