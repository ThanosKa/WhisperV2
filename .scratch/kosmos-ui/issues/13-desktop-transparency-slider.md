# 13: Desktop transparency slider

Status: claimed
Type: task
**Model:** Opus (a new setting that every window reads live)
Blocked by: 08

## What to build

- A "Transparency" slider in the Settings window: 0 to 100 in steps of 5, default 55. 0 is the most solid, 100 the most see-through.
- The value is saved with the other desktop settings in `src/main/settings/`, survives a restart, and is broadcast to every window when it changes.
- Each window sets one CSS variable from it, which `glass.css` reads. The blur and the 1px edge stay at every value, so text stays readable at 100.
- Settings, the Plan menu and the recovery toast stay more solid than the shell at the same value.

## Done when

- `pnpm check` passes.
- A unit test proves the value is clamped to 0 to 100, rounded to steps of 5, and defaults to 55.
- The owner moves the slider in a real build and approves 0, 55 and 100 over a bright and a dark screen.

## Comments

- Built on `feat/desktop-transparency-slider`. Main keeps the value as `transparency` in the `whisper-settings` store (`src/main/settings/transparency.ts`), read through `transparencyOf` (`src/shared/transparency.ts`: a step of 5 from 0 to 100, 55 for anything not a number, so an old file reads as 55). New channels `settings:get-transparency`, `settings:set-transparency` and the event `settings:transparency-changed`, which goes to every window.
- `mountWindow` sets `--glass-transparency` on each window's `<html>` at start and on every change (`src/renderer/shared/glass-transparency.ts`), so no window file (Ask included) changed. The slider is Kosmos's, copied into `packages/ui/components/slider.tsx`; it shows "Solid" on the left and "Clear" on the right, as the ticket's scale (the prototype's catalog runs the other way).
- Headless renders of the header, Ask and Settings at 0, 55 and 100 over a bright and a dark background, with and without the page blur: `.scratch/kosmos-ui/transparency-proof/index.html` (`measure.mjs` renders and proves the slider-to-broadcast path, `sheet.mjs` builds the page). The no-blur row is the closer one: Electron does not blur the desktop behind a transparent window.
- What the renders show: Settings reads well at every value. At 100 over a bright background the shell keeps 18% of its color, so the header's and Ask's white text is hard to read; the glass values come from the approved prototype and did not change. The owner's check in a real build decides whether 100 needs a floor.
