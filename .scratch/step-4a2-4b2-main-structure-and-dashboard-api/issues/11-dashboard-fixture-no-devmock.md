# 11: Fixed fake data for the dashboard, `devMock` deleted

**What to build:** no fake data ships in the dashboard's app code. One typed fixture module with fixed values feeds both the MSW page tests and the screenshot script, so two runs of the script produce the same images. Follows [the spec](../spec.md), "Dashboard on the typed client (4b-2)".

**Blocked by:** 10

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Moves data and deletes code by an exact list. If any screenshot other than the activity page differs, stop and switch to Opus.

- [ ] `devMock.ts` and `NEXT_PUBLIC_DEV_MOCK` are deleted from the pages, `AuthGuard`, the auth and API modules, and `.env.example`
- [ ] One fixture module, typed from the route types, with fixed values and no `Math.random()`
- [ ] The MSW handlers in the test support folder use it
- [ ] The screenshot script answers `/api/...` from it through Playwright's request routing against `next dev`, and its pixel diff uses it
- [ ] Two runs of the script give identical images
- [ ] Only the activity page is re-baselined (its total changes because random values became fixed); the reason and the diff image are recorded in this ticket. Any other difference is a bug
- [ ] The login, activity and settings page tests stay green
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
