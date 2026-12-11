# 11: Settings, Plan menu, recovery toast and screenshot

Status: open
Type: task
**Model:** Opus (four windows with their own sizes, and the AI picker and the usage meter carry state)
Blocked by: 08

## What to build

- `settings/settings.tsx`: `button`, `switch` and `separator`. `shared/ai-picker.tsx`: `radio-group`, or `model-select` if it fits the window.
- `plan/plan.tsx`: `usage-meter` and `button`.
- `recovery-toast/`: the `toast` look in its own window.
- `screenshot/`: the glass shell with a `card` inside.
- Delete the rules in `settings.css`, `plan.css` and `recovery-toast.css` that Kosmos replaces.

## Done when

- `pnpm check` passes.
- The owner runs the settings, plan, recovery-toast and screenshot tests alone and approves the new images.

## Comments
