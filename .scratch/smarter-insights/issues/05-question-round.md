# 05: Question round

Status: claimed
**Model:** Opus (new trigger logic and a clock seam)
**Blocked by:** None (can start immediately)
**Repo:** WhisperV2
**Spec:** `../spec.md`

**What to build:** when the other side asks a real question, an Analysis round runs at once instead of waiting for about three fresh lines. Points and Pills arrive sooner; nothing else changes yet (the Reply is ticket 06).

- [ ] First, check on a real Soniox transcript (English and Greek) that questions end in a question mark. Write what you found in this ticket's Comments. If Greek has no mark, stop and tell the owner before going on.
- [ ] A line starts a Question round when: it is from "them"; it ends in `?`, `;`, `;` (U+037E) or `？`; it has at least 4 words; at least 10 seconds passed since the last round started.
- [ ] Any other line goes through the existing smart trigger, unchanged.
- [ ] A Question round is an ordinary round otherwise: fresh lines since the last round, next round number, saved, and it resets the ordinary trigger's count.
- [ ] The 4 words and 10 seconds live with the other tuning values.
- [ ] The Insights service takes a clock, so the 10-second rule is tested without waiting.
- [ ] Tests through the Insights service: a "them" question starts a round at once; a "me" question, a 3-word question, a line without a mark, and a second question within 10 seconds do not.
- [ ] `pnpm check` passes.
