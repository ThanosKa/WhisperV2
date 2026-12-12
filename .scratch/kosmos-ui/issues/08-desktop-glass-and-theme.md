# 08: Desktop glass layer and theme

Status: claimed
Type: task
**Model:** Opus (the glass decision touches every window and the theme tests)
Blocked by: 02 (and the desktop refactor branches named in the spec merged or dropped)

## What to build

- `src/renderer/styles/tailwind.css` imports `kosmos.css` and `packages/ui/styles/glass.css`. Every window's `html` gets `.dark`.
- `glass.css` defines the glass from the spec ("Glass on the desktop"): the preset's dark page color at an opacity read from one CSS variable (default 55% for the shell, 85% for Settings, Plan and the toast), a `blur(20px) saturate(1.4)` background blur, a 1px white 40% edge and a soft shadow (the owner's call in the prototype; the spec has the numbers).
- Keep the system font. Load Geist Mono for numbers and code.
- Point each window's outer shell at a glass level. The controls inside stay as they are. Tickets 09 to 11 replace them.
- Move `tests/unit/renderer/theme.test.ts` to check the Kosmos tokens and the glass levels.

## Done when

- `pnpm check` passes.
- The owner runs the header and Ask screenshot tests alone and approves how the glass looks over a bright and a dark screen.

## Comments

- Built on `feat/kosmos-desktop-glass`. Kosmos owns its names with Soft dark values; Whisper's values where Kosmos uses a name moved to `old-` forms, so the controls inside keep their look until tickets 09 to 11. `--glass-transparency` (0 to 100, default 55) drives both levels: shell `100% - T*9%/11`, solid `100% - T*3%/11`. Proof: `.scratch/kosmos-ui/glass-proof/` (`measure.mjs`, `compare.mjs`, `shots/index.html`). Waiting on the owner's look at the header and Ask over a bright and a dark screen.
