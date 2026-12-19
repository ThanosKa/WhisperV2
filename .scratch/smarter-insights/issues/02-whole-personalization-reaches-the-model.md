# 02: The whole Personalization reaches the model

Status: claimed
**Model:** Sonnet (remove one cut and add one limit, all specified)
**Blocked by:** None (can start immediately)
**Repo:** WhisperV2
**Spec:** `../spec.md`

**What to build:** what a user writes in their Personalization reaches Insights and Ask whole, for every Preset. Today the Preset text and the Personalization together are cut to 100 words, so in School only about 28 words of the user's text survive.

- [ ] The role sent with an Analysis round is the Preset text in full, then the Personalization in full, for all five Presets.
- [ ] Ask gets the same whole role (it reads the same choice).
- [ ] The dashboard API refuses a Personalization over 2,000 characters and accepts one at the limit; the page and the API use one shared constant.
- [ ] Tests through the Insights service: a long Personalization (near 2,000 characters) on School arrives whole in the request; no Personalization sends the Preset text alone.
- [ ] Test through the dashboard route: over the limit is refused, at the limit is saved.
- [ ] `pnpm check` passes.
