# 05: Question round

Status: resolved
**Model:** Opus (new trigger logic and a clock seam)
**Blocked by:** None (can start immediately)
**Repo:** WhisperV2
**Spec:** `../spec.md`

**What to build:** when the other side asks a real question, an Analysis round runs at once instead of waiting for about three fresh lines. Points and Pills arrive sooner; nothing else changes yet (the Reply is ticket 06).

- [x] First, check on a real Soniox transcript (English and Greek) that questions end in a question mark. Write what you found in this ticket's Comments. If Greek has no mark, stop and tell the owner before going on.
- [x] A line starts a Question round when: it is from "them"; it ends in `?`, `;`, `;` (U+037E) or `？`; it has at least 4 words; at least 10 seconds passed since the last round started.
- [x] Any other line goes through the existing smart trigger, unchanged.
- [x] A Question round is an ordinary round otherwise: fresh lines since the last round, next round number, saved, and it resets the ordinary trigger's count.
- [x] The 4 words and 10 seconds live with the other tuning values.
- [x] The Insights service takes a clock, so the 10-second rule is tested without waiting.
- [x] Tests through the Insights service: a "them" question starts a round at once; a "me" question, a 3-word question, a line without a mark, and a second question within 10 seconds do not.
- [x] `pnpm check` passes.

## Comments

- Soniox check, on real transcripts in the app's database (Soniox since 2025-11-04): English questions end in `?`. Greek questions end in a plain ASCII `;` (629 Greek lines end in `;`); the Greek mark U+037E never appears and `?` appears once. The filter covers both, so the ticket went ahead.
- Resolved in 18aa6cce. Tuning values: `questionRound: { minWords, minSecondsApart }`. The Insights service takes a `now` clock.
- Decided by the orchestrator: a Question round also fires when the smart trigger is off (batch every N lines), and there it does not reset the batch count, so batch behaves as before.
