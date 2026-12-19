# 02: The whole Personalization reaches the model

Status: resolved
**Model:** Sonnet (remove one cut and add one limit, all specified)
**Blocked by:** None (can start immediately)
**Repo:** WhisperV2
**Spec:** `../spec.md`

**What to build:** what a user writes in their Personalization reaches Insights and Ask whole, for every Preset. Today the Preset text and the Personalization together are cut to 100 words, so in School only about 28 words of the user's text survive.

- [x] The role sent with an Analysis round is the Preset text in full, then the Personalization in full, for all five Presets.
- [x] Ask gets the same whole role (it reads the same choice).
- [x] The dashboard API refuses a Personalization over 2,000 characters and accepts one at the limit; the page and the API use one shared constant.
- [x] Tests through the Insights service: a long Personalization (near 2,000 characters) on School arrives whole in the request; no Personalization sends the Preset text alone.
- [x] Test through the dashboard route: over the limit is refused, at the limit is saved.
- [x] `pnpm check` passes.

## Comments

- Resolved in 6ea7da90, merged in 0fdd224e (one conflict with ticket 05 in the Insights service, resolved: the role cut is gone, the question check stays). The shared limit is `PERSONALIZATION_LIMIT` in the shared preset module.
- Found: the Personalize page still counts the Preset text plus the draft against 2,000, while the API checks only the Personalization. Moved to ticket 03.
