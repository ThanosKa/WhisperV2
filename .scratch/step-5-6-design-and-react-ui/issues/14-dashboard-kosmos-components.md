# 14: The dashboard on Kosmos components

**What to build:** the dashboard's 15 components come from Kosmos, Radix leaves its dependencies, and every page looks and works as today. Follows [the spec](../spec.md), "The dashboard".

**Blocked by:** 04, 05

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Kosmos is Base UI, not Radix: focus, portals and animations differ, and the pixel diff must still match.

- [ ] Each of the 15 components is installed from the local Kosmos checkout with the shadcn CLI (`card` and `sheet` from ticket 05's branch); the confirm dialog, input dialog and toaster wrappers are rebuilt on the Kosmos parts
- [ ] Every `@radix-ui/*` package leaves the dashboard's dependencies
- [ ] Values come only from ticket 04's theme file
- [ ] The dashboard page tests pass; a behaviour change found there is fixed, not the test
- [ ] The screenshot script and pixel diff run against the current images. A difference is fixed in the theme file; one that values cannot fix is recorded with its diff image for the owner
- [ ] No Electron tests needed (dashboard only)
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments
