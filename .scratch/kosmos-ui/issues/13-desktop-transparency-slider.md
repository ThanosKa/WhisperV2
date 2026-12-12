# 13: Desktop transparency slider

Status: open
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
