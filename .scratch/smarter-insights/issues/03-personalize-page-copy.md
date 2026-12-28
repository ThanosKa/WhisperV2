# 03: Clearer Personalize page

Status: resolved
**Model:** Sonnet (copy change with the text given)
**Blocked by:** None (can start immediately)
**Repo:** WhisperV2 (dashboard)
**Spec:** `../spec.md`

**What to build:** the Personalize page tells users they can write facts about themselves, not only instructions. The read-only Role block stays.

```
Tell Whisper about you
┌──────────────────────────────────────────┐
│ I sell booking software for hotels,      │
│ €49/month, 14-day free trial. Site:      │
│ acme.com. Keep answers short, in Greek.  │
└──────────────────────────────────────────┘
Who you are, what you sell, prices, names to spell right, and how you want answers.
```

- [x] The textarea's label, placeholder and hint are the text above.
- [x] The length meter counts the Personalization alone against the shared 2,000 limit (today it adds the Preset text), so the page and the dashboard API agree. Reset and Save work as before.
- [x] Dashboard tests that read the old texts are updated; the page still builds.
- [x] `pnpm check` passes.

## Comments

- Resolved in c70c6415. The meter counts the saved Personalization plus the draft (Save appends the draft), against `PERSONALIZATION_LIMIT`. The card description and the reset dialog still say "instructions"; left as they are.
