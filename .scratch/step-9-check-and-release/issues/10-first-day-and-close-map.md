# 10: Agent: first-day logs and close the map

**What to build:** Lease problems real users hit on day one are found the same day, and the cleanup has a written end. Follows [the spec](../spec.md), "After (agent)", and [the checklist](../../whisper-cleanup/step-9-checklist.md), step 13.

**Blocked by:** 09 (owner publishes)

**Status:** deferred (owner, 2026-12-01: no release now; more refactoring comes first, so these wait until a release is due)

**Model:** Sonnet (run `/model sonnet` before `/implement`).

- [ ] For the first day after publishing, Better Stack is read for `STT_LEASE_LIMIT`, 502s from the lease route and settle failures; findings are reported to the owner
- [ ] The map's Decisions-so-far gets a line for this spec; the work order marks step 9 done; the checklist is marked run
- [ ] Every doc line the run proved false is fixed in the same pull request (the release doc, the checklist's test count and `pnpm release` advice, the root `CLAUDE.md`'s rule on when the Electron suite runs)
- [ ] The spec and these tickets are marked done
- [ ] Out of scope, left as is: the Railway relay keeps running, ticket 20 stays open, no branch is deleted
- [ ] One `feat/step-9-*` pull request into `dev`, merged by the agent
