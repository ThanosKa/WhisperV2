# 06: Reply at the top of the Listen window

Status: resolved
**Model:** Opus (prompt, parser and UI across two repos)
**Blocked by:** 01, 05
**Repos:** WhisperAPP, then WhisperV2
**Spec:** `../spec.md`

**What to build:** after a Question round, the Listen window shows one ready sentence above the points that the user can say as it is, in every Preset. The Pills stay and still open Ask.

- [ ] Before touching the Listen window, draw a 2D ASCII sketch of where the Reply sits and show it to the owner.
- [ ] A Question round sends the question line in its own block next to the previous items and the transcription.
- [ ] `listen_analysis-v2` (edited in place, re-pinned) answers with a `reply` section, one sentence of at most about 25 words, in the conversation's language, grounded in the transcript and the role, only when the question block is present, and may leave it out.
- [ ] The desktop reads `reply` into the Analysis; a missing or empty one means no Reply.
- [ ] The Listen window shows the newest Reply only, styled apart from Pills. The next round replaces it, or clears it when that round has none.
- [ ] The Reply is saved with its round, so a resumed Stranded session shows it.
- [ ] Tests: the question block is in the request; a `reply` is shown; the next ordinary round clears it; the analysis reader handles missing and empty; the server prompt builds and is pinned.
- [ ] `pnpm check` passes in both repos.

## Comments

- 2026-12-19, owner approved the sketch: the Reply sits at the very top of the Listen window, above the title and points, with a left rule and a small "Reply" label, plain text (not clickable, unlike the Pills). One at a time; the next round replaces or clears it.

```
┌─────────────────────────────────┐
│ ┃ Reply                         │
│ ┃ "It's €49 a month, with a     │
│ ┃  14-day free trial."          │
│                                 │
│ Sales call                      │
│ • Asks about price              │
│ • Wants a demo                  │
│                                 │
│ Actions                         │
│ │ How do I answer the price?    │
│   What should I say next?       │
│     Click to ask Whisper        │
└─────────────────────────────────┘
```

- Resolved in WhisperV2 e9915095 and 0f961512 and WhisperAPP 17e151c, both fast-forwarded onto `feat/smarter-insights`; `pnpm check` passes in both (1616 and 1129 tests).
- The Reply is a `reply` section inside `sections` of `listen_analysis-v2`, not a top-level field. The desktop writes the `<question>` block after `<transcription>` itself, so the request schema did not change; the block is never logged.
- A failed round also clears the Reply. The Reply is saved with its round and shown again when a session is resumed.
- It is shown without the quote marks the sketch had. The Electron e2e suite was not run.
