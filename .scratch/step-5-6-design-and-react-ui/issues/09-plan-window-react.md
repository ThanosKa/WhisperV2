# 09: The plan window in React

**What to build:** the plan window (remaining responses and the upgrade link) is React, with the same look and behaviour. Follows [the spec](../spec.md) and ticket 06's patterns.

**Blocked by:** 08

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). A small window following ticket 06's patterns. If the screenshot does not match after following them, stop and switch to Opus.

- [ ] The window has its own folder and entry; `windowManager` points it at the React entry
- [ ] It uses `window.api.<feature>` and `useIpcEvent` only, values only from the theme file, spacing on Tailwind's scale
- [ ] The remaining responses and the upgrade link show and act as today; the window makes no network call
- [ ] Its Lit code and its view-named preload group (when no Lit code uses it) are deleted
- [ ] Its screenshot passes at today's tolerance with no re-baseline
- [ ] The Electron suite is not run in this ticket (no windows on the owner's screen); it runs once at the end of the spec, in ticket 16 (owner, 2026-11-29)
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

Done on branch `ticket-09-plan-window`. Electron suite not run (ticket 16).

- `pnpm type-check` passes; `pnpm test`: 51 files, 592 tests pass (new: `tests/unit/renderer/planUsage.test.ts`, 20 tests, written test-first); `pnpm run build:all` builds (`out/renderer/plan/index.html`). `pnpm lint` skipped.
- Window: `src/renderer/plan/` (`index.html`, `main.tsx`, `plan.css`, `plan.tsx`, `plan-usage.ts`). The quota logic is pure functions in `plan-usage.ts` (zod-parsed quotas); `plan.tsx` is the view. Lit files, the `planView` preload group and the `plan-view` case in WhisperApp are deleted; preload now has `window.api.plan.{cancelHide,hide}`.
- Same CSS values as the Lit file: glass panel (black-a90, white-a25 border, blur 20px, shadow-popover, 60px min height, `::before` gradient), 12/16 padding, text sizes, the 320px narrow rules, the 12px spinner. Text strings unchanged, so the role/name locator `You have N responses left.` and `plan.png` keep working.
- `tests/e2e/fixtures.ts` `isView` knows `plan`; `windowIpc.test.ts` finds the plan window by its page path.

### Decisions for the owner to review
- The Lit window had no "upgrade link" (that is the header's "Upgrade to Pro" button, unchanged), so none was added.
- The Lit window's profile fetch (`/api/auth/user-by-session/<sessionUuid>`, when the signed-in user had no response quota) is not ported, and nothing changes for the user: it read `currentUser.sessionUuid`, which main's `get-current-user` answer and `user-state-changed` never carry (`toUserState` and `UserState` have no `sessionUuid`), so in Lit that branch always ended in the defaults (free, 10 per day, 15 min). The React window shows the same defaults, with no network call. A refetch through main would return the same profile main already holds (`apiQuota` is nullish there), so none was added. If the owner wants a Pro user without a quota to see something else, that is a new behaviour, not a restore.
- A `get-current-user` answer that arrives after an event no longer overwrites the newer event data (Lit overwrote it).
- Lit's `quota:update` handler also read an `sttQuota` field; the event schema has no such field and main never sends it, so it was dropped.
- Not run: the `plan.png` screenshot comparison (ticket 16).
