# 04: The Session summary reads the Personalization

Status: resolved
**Model:** Opus (a contract change across desktop and server)
**Blocked by:** 01
**Repos:** WhisperAPP, then WhisperV2
**Spec:** `../spec.md`

**What to build:** the summary at the end of a Listen session spells the user's company, products and clients as they wrote them in their Personalization, even when the transcription got them wrong.

- [x] A summary request may carry the Personalization of the session's Preset. Without one, the request and the prompt are as today.
- [x] `summary-v2` (edited in place, re-pinned) treats it as context about the user, not as a role or instructions. Only the Personalization goes, not the Preset text.
- [x] The desktop sends it from the Preset chosen when the summary is written.
- [x] Desktop test through the Session summary with a fake listen agent: present when set, absent when not.
- [x] Server tests: the prompt builds with and without it; the new pins are recorded.
- [x] `pnpm check` passes in both repos.

## Comments

- Resolved: WhisperAPP 97f163e, WhisperV2 ac30c990 (merged in bf18949b). `summary-v2` puts the Personalization in an `<about_user>` block as context; other request kinds that carry it get a 400; a route test checks it stays out of logs.
- Closed later: a Stranded session finalized after a restart now uses the Preset chosen at that moment, as every summary does.
