# 11: The header window in React, with its three states

**What to build:** the header window is React, with its three states (main header, sign-in, permission setup) as components and the state picked by a small `kind` union. Same look and behaviour. Follows [the spec](../spec.md), "Header", and ticket 06's patterns.

**Blocked by:** 10

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). About 1,700 lines with three states, sign-in, permissions and window sizing.

- [ ] One entry and folder; the three states are components, and the controller becomes a state on a `kind` union (`main` | `auth` | `permission`)
- [ ] Listen, Ask, settings and plan controls, sign-in, permission setup and the force-show-permission command work as today; window sizes and resize requests as today
- [ ] It uses `window.api.<feature>` and `useIpcEvent` only, values only from the theme file, spacing on Tailwind's scale
- [ ] Its Lit code and its view-named preload groups (when no Lit code uses them) are deleted
- [ ] The header screenshots (main, signed out, and permission if ticket 02 added it) pass at today's tolerance with no re-baseline; the smoke tests pass
- [ ] - [ ] At the end, the screenshots spec and the smoke spec run once (the spec's exception for window tickets); results recorded in the comments. A failing test may be rerun alone once
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
