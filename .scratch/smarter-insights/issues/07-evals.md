# 07: Evals for the Personalization, Question rounds and the Reply

Status: resolved
**Model:** Opus (designs cases and grades them)
**Blocked by:** 02, 04, 06
**Repo:** WhisperAPP (Listen evals)
**Spec:** `../spec.md`

**What to build:** evidence that the changes help, before the 2.0.0 release. Sonnet and Haiku run as background subagents standing in for the Whisper model; the main session grades. No Anthropic API calls.

- [ ] Personalization: the same cases with and without a Personalization; graded on whether answers use the given facts (prices, names, language).
- [ ] False Question rounds: noisy transcripts (fillers, tag questions, crosstalk, "me" questions) run through the trigger filter; count rounds that should not have started. Propose new thresholds if needed.
- [ ] The Reply in all five Presets: short, sayable as it is, correct, in the conversation's language.
- [ ] The baseline is the prompt as it was before tickets 04 and 06, taken from git.
- [ ] Results and the grader's notes are written in the eval README's usual place; the owner gets a short summary.

## Comments

- Eval done on WhisperAPP feat/smarter-insights (f7df162). Names from the Personalization fixed; new answers add a currency to Greek amounts the call never says (4 of 6); Personalization facts still unused in pers-sales-names. Question rounds: keep 4 words, 10 s.
- Code review: one finding in scope (an older analysis round overwrote a newer one), fixed in 7d47125f. WhisperAPP review: no finding holds (role stays under 8000 chars). pnpm check green in both repos.
