# 11: Settings, Plan menu, recovery toast and screenshot

Status: claimed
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

- Built on `feat/kosmos-desktop-small-windows`. Settings uses `button`, `switch`, `separator` and `kbd`. The AI picker uses `radio-group` and `segmented-control`, since `model-select` does not fit 240px. Plan and Settings show Credits with `meter` as a percentage of the month (of the free Credits on Free). The recovery toast and Screenshot sit on the glass with Kosmos buttons and a card-style inner frame. Stripe and upgrade buttons show a spinner and "Processing…" while the page opens.
- Each of the four windows imports Tailwind's preflight in its own `.css`. It can move into `tailwind.css` once 10 moves Ask and Listen.
- Ticket 13's slider goes in `settings/settings.tsx` right after `<ErrorReportsSwitch />`, before the shortcuts list.
- Headless before/after renders over a bright and a dark background at each window's real size: `.scratch/kosmos-ui/small-windows-proof/index.html` (`measure.mjs` renders, `compare.mjs` builds the page). The owner still runs the four Electron screenshot tests.
