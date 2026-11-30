# Kosmos presets: parked

**Status:** needs-triage

Parked until the codebase refactor is done; then we decide the UI direction.

## What was tried

The full work sits on the local branch `feat/kosmos-presets` (four commits, not pushed):

- Dashboard: every hard-coded colour became a theme token, and presets live in `whisper_web/app/presets/` (`original.css`, `soft.css`). One `@import` line picks the preset.
- Desktop: the glass look moved to `src/renderer/styles/presets/original.css`, plus a `soft.css` with Kosmos Soft's dark values. One `@import` line picks the preset.
- The two `DESIGN.md` files from that branch are saved here: `dashboard-DESIGN.md`, `desktop-DESIGN.md`.

## What we learned

- A preset changes only colours, radii and shadows. On the desktop, Soft looks almost the same as Original, because the glass (opacity and blur) covers most of each window and Soft's dark palette is a near-neutral gray.
- Each Kosmos preset also carries shape rules (`data-slot` CSS) that only style Kosmos components. Neither app uses Kosmos components yet, so those rules were left out.
- For a preset to change the whole look, the windows and dashboard pages must be built from Kosmos components. Doing that once for both apps points to a shared UI package in this repo that both import.
