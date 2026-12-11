# 04: Dashboard sidebar and search

Status: open
Type: task
**Model:** Opus (replaces the app's navigation shell, and behavior such as the collapse animation and the search shortcut must survive)
Blocked by: 03 (and `refactor/dashboard-small-modules` merged into `dev`)

## What to build

- Replace `components/layout/sidebar.tsx`, `sidebar-nav-item.tsx`, `sidebar-icon.tsx`, `sidebar-settings-menu.tsx` and `use-sidebar-animation.ts` with the Kosmos `app-sidebar` block. `brand-mark.tsx` stays.
- Replace `search-popup.tsx`, `search-results.tsx` and `search-shortcut-hint.tsx` with the `command-menu` block. The search logic in `search-query.ts` stays.
- Keep every link, the keyboard shortcut and the settings menu items as they are today.

## Done when

- `pnpm check` passes.
- `run.sh --build` changes only screens that show the sidebar or the search popup. The PR lists them. The owner approves before `run.sh update`.

## Comments
