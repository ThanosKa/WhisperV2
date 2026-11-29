# 04: The dashboard theme file and its DESIGN.md

**What to build:** the dashboard's values live in one theme file under Kosmos's variable names, with today's values, so the pages look the same and the Kosmos components (ticket 14) pick them up. `whisper_web/DESIGN.md` records them. Follows [the spec](../spec.md), "Dashboard theme" and "Two DESIGN.md files".

**Blocked by:** None (can start immediately)

**Status:** open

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
