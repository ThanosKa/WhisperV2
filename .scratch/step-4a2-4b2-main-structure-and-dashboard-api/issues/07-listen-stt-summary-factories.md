# 07: Listen part 1, STT and summary as factories

**What to build:** `sttService` and `summaryService` are built by factories. A quick Done then Listen, or a relay retry, no longer breaks the new session's audio. The app no longer writes `response.txt`, and the Ask context no longer carries the never-filled `definedTerms` and `detectedQuestions`. Follows [the spec](../spec.md), "Services and the composition root" and "Kept bugs fixed in their features".

**Blocked by:** 05

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). A socket timing bug, and two large services (about 1,650 lines) change shape.

- [ ] `createSttService` and `createSummaryService` follow ticket 05's pattern. `listenService` stays a singleton until ticket 08 and builds them through their factories
- [ ] The relay protocol and `STT_RELAY_URL` are unchanged
- [ ] A relay socket's `close` only tears down state that the same socket owns. A test with the fake relay fails on today's code first, for both a quick Done then Listen and a relay retry
- [ ] `writeDebugLog` and `./response.txt` are deleted; a test shows an analysis round writes no file
- [ ] `definedTerms` and `detectedQuestions` are deleted from the context Ask receives, in its type and where it is built
- [ ] The `sttService` and `summaryService.smartTrigger` tests are rewritten at seam 2
- [ ] The Listen integration test passes
- [ ] Counts recorded, with each deleted test named
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
