# 04: The dashboard theme file and its DESIGN.md

**What to build:** the dashboard's values live in one theme file under Kosmos's variable names, with today's values, so the pages look the same and the Kosmos components (ticket 14) pick them up. `whisper_web/DESIGN.md` records them. Follows [the spec](../spec.md), "Dashboard theme" and "Two DESIGN.md files".

**Blocked by:** None (can start immediately)

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Moves existing shadcn variables under Kosmos's names with the same values. If a shadcn variable has no clear Kosmos counterpart, add one in Kosmos's naming style and note it; if the pages change, stop and switch to Opus.

- [ ] The dashboard's shadcn neutral variables move into one theme file under the names of Kosmos's `tokens` item, values unchanged; light and dark as today
- [ ] Every page and component reads the variables by their new names; no value is changed
- [ ] `whisper_web/DESIGN.md` follows `DESIGN.skeleton.md`, written like the paws-and-paths example, with the same sections as the Electron one
- [ ] The dashboard page tests pass
- [ ] The dashboard screenshot script and pixel diff run against the current images and match (the 5 invisible pixels of `10-download` allowed, as before); results recorded
- [ ] `pnpm type-check` and `pnpm test` pass, and `pnpm run build:all` builds. The test counts are recorded in this ticket's comments. `pnpm lint` is skipped (no config until the oxlint effort), and no lint rule is added or silenced
- [ ] Work on its own branch from `step-5-6`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- Theme file: `whisper_web/app/theme.css` (Kosmos names, `@theme inline` maps `--color-x: var(--x)`; values are full `hsl()` colors, unchanged). `globals.css` imports it and holds no values. No page or component read a variable directly (all use Tailwind classes), so nothing else needed renaming. Additions with no Kosmos name: `--destructive-foreground`, `--color-subtle-bg`, `--color-subtle-active-bg`, `--default-ring-color`; the dashboard's own radius steps are kept (Kosmos's ladder differs). Noted in the file and in DESIGN.md.
- `whisper_web/DESIGN.md` written (skeleton sections plus Motion; the Electron one does not exist yet, so "same sections" is to be matched by its ticket).
- New test `whisper_web/__tests__/theme.test.ts` (4 tests: light and dark values by literal, Tailwind mapping, globals holds no values). TDD: red first, then green.
- `pnpm type-check` pass. `pnpm test`: 47 files, 483 tests pass (first run hit a one-off Electron install race, rerun clean). `pnpm run build:all` builds. Lint skipped.
- Dashboard screenshots + pixel diff ran headless. Against `after`: 0 visible pixels on 01-09 except 06 and 07, 10-download 5 invisible px in one run and 41 visible in another. A control run on the unchanged code shows the same noise (07-billing 12 visible px, max 75; 10-download 5px), and two runs of my change differ from each other in 06/10, so those are run-to-run flakiness, not the theme. Systematic effect of the change: max 1 level of 255 on a few pages (01, 03, 05, 06, 08), 0 visible. Generated PNGs removed.
