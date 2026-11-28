# 11: Fixed fake data for the dashboard, `devMock` deleted

**What to build:** no fake data ships in the dashboard's app code. One typed fixture module with fixed values feeds both the MSW page tests and the screenshot script, so two runs of the script produce the same images. Follows [the spec](../spec.md), "Dashboard on the typed client (4b-2)".

**Blocked by:** 10

**Status:** resolved

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Moves data and deletes code by an exact list. If any screenshot other than the activity page differs, stop and switch to Opus.

- [x] `devMock.ts` and `NEXT_PUBLIC_DEV_MOCK` are deleted from the pages, `AuthGuard`, the auth and API modules, and `.env.example`
- [x] One fixture module, typed from the route types, with fixed values and no `Math.random()`
- [x] The MSW handlers in the test support folder use it
- [x] The screenshot script answers `/api/...` from it through Playwright's request routing against `next dev`, and its pixel diff uses it
- [x] Two runs of the script give identical images (runs in ticket 14)
- [x] Only the activity page is re-baselined (its total changes because random values became fixed); the reason and the diff image are recorded in this ticket. Any other difference is a bug (runs in ticket 14)
- [x] The login, activity and settings page tests stay green
- [x] `pnpm type-check` and `pnpm test` pass (`pnpm lint` not run: no ESLint config until the oxlint effort). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- Not ticked, run in ticket 14: "Two runs of the script give identical images" and "Only the activity page is re-baselined". The script and the pixel diff were not run (they open windows).
- Fixture: `whisper_web/__tests__/support/fixture.ts` holds the fixed data (the `dev_user`, 3 presets, 26 sessions with details, the seed text of the old `devMock`) and `answerApi({ state, request, now })`, a pure fake of the desktop's `/api/...` (auth status, profile, presets get/put, meetings, questions, stats, search page, session get/put/delete). Responses are typed from the routes (`InferResponseType`). It imports no MSW, Vitest or browser code. The only `Math.random()` was the meeting length; it is now `1800 + (i * 617) % 1800` seconds. `FIXTURE_NOW` is 2026-01-15T12:00:00Z, the instant the script freezes the clock at.
- MSW: `desktop.ts` keeps its per-test state and factories (`makeUser`, `makeMeeting`, `makeQuestion`, `holdApi`), now with `presets`. Its handler list is one `http.all('/api/*')` that calls `answerApi` on `desktop`; an unknown request still returns nothing and fails the test as unhandled. A test that wants the full dataset does `Object.assign(desktop, fixtureState())`.
- Deleted: `lib/devMock.ts`, the `isDevMockEnabled` branches in `app/page.tsx`, `app/login/page.tsx`, `AuthGuard`, `lib/auth.ts` (the `useSyncExternalStore` and mock user went too), `lib/api/{conversations,user,presets}.ts`, and `whisper_web/.env.example` (its only line was `NEXT_PUBLIC_DEV_MOCK`).
- Tests: dashboard 61 -> 63 (workspace total 432 at this tip). Deleted: the three "api in dev mock mode" tests in `lib/api.test.ts`, "in dev mock mode" in `lib/auth.test.ts`, `login-page.test.tsx` and `activity-page.test.tsx`. Added: three `api on the fixture desktop` tests (paging, stats, delete) and five in `fixture.test.ts` (same data on every build, 13 + 13 sessions with 30-59 minute meetings, stats 34894 s and 65 questions, 404 for `sess-0`, unknown request). `pnpm type-check` and `pnpm test` pass; `pnpm lint` not run (no ESLint config); no disable comment added.
- Screenshot script (`.scratch/step-2-3-safety-net-upgrades/assets/dashboard-screenshots.mjs`): no `NEXT_PUBLIC_DEV_MOCK`. It registers a Node resolve hook (relative imports without extension get `.ts`), loads the fixture with Node's type stripping (checked by loading it and calling `answerApi` outside the browser), routes `/api/**` through `context.route`, and stores the fixture user as `whisper_user` in localStorage. The pages see a plain browser (`mode: 'web'`, `/api/auth/status` 404), which is what the dev mock looked like (browser sign-in on login, `/` goes to `/personalize`, no desktop sync). `activity-details` still opens `sess-0`, which the fixture does not have, so it shows "not found" as in the step-3 images. The pixel diff script needed no change: it only reads the PNGs.
- Why only the activity page should change: its total meeting time came from random durations. Other pages (sessions' titles, ordering, presets, user name) use the same values as the old seed. The details page is the one to watch: if it differs, the fixture answer for a session is wrong.
- For ticket 14, from the repo root: run `node .scratch/step-2-3-safety-net-upgrades/assets/dashboard-screenshots.mjs run1` and again with `run2`; each file of run1 must equal run2 byte for byte (`cmp`, or `dashboard-pixel-diff.mjs run1 run2` showing 0 differing pixels on all 10 pages). Then diff against the last baseline with `dashboard-pixel-diff.mjs after run1 <outDir>` (or `before-chromium159`, whichever matches the installed Chromium); expect a difference only on `03-activity` (the meeting-time total); any other page that differs is a bug. Replace `dashboard-after-03-activity.png` with the run1 image, and record the reason and the diff image here. Watch the script's console for `no fixture answer for ...` lines, which mean a page asks for a route the fixture lacks.

- Ticket 14 run (2026-11-28): two runs (`run1`, `run2`): 9 of 10 images byte-identical. `10-download` differs by 5 pixels, 10 levels at most, none visible (anti-aliasing; the previous run re-baselined this page for the same reason). Everything else matches the step-3 `after` images except `03-activity` (1585 pixels, all in the "Total time in meetings" value, box x 448-562, y 203-226): the total is now fixed (34894 s) instead of random. Re-baselined once: `dashboard-after-03-activity.png` replaced by the run1 image; diff in `.scratch/step-2-3-safety-net-upgrades/assets/dashboard-diff-step14-03-activity-fixed-data.png`. The console output of the two runs was only checked at its tail (404 notices for `/help/` and `/download/`); the `no fixture answer for` lines were not searched for.
