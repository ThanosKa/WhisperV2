# 06: Dashboard settings, personalize and login

Status: done
Type: task
**Model:** Opus (forms with validation and saving, and each field must keep its behavior)
Blocked by: 03 (and `refactor/dashboard-small-modules` merged into `dev`)

## What to build

- `app/settings/` and `components/settings/settings-tabs.tsx`: the `settings` block with `tabs`, `field`, `switch` and `select`.
- `app/personalize/`: `field`, `textarea` and `select`.
- `app/login/`: the `auth-forms` block, keeping today's sign-in flow.

## Done when

- `pnpm check` passes.
- `run.sh --build` changes only the settings, personalize and login screens (12 of 36). The owner approves before `run.sh update`.

## Comments
