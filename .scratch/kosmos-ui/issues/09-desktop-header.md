# 09: Header and permission setup

Status: claimed
Type: task
**Model:** Opus (the header is always on screen, and its size and drag areas must not move)
Blocked by: 08

## What to build

- `header/control-bar.tsx` and `sign-in-bar.tsx`: ghost icon `button`s, `kbd` for shortcuts, `tooltip` on hover, inside the pill shell. Keep the window's size and the `-webkit-app-region` drag areas.
- `header/onboarding.tsx` (first-run setup): `card`, `button` and `status`, for every step: sign-in (idle, waiting, Reset login), Permissions (not asked, requesting, granted, denied), "Ready to Go", "Commands We Love" and the close control. Keep today's texts and steps.
- New state: a denied permission says so and gives a button that opens the matching pane of System Settings. macOS does not ask twice, so "Request" cannot fix a denial.
- Delete the rules in `header/header.css` and `header/header-styles.ts` that Kosmos replaces.

## Done when

- `pnpm check` passes.
- The owner runs the header, header-signed-out and permission-setup screenshot tests alone and approves the new images.

## Comments
