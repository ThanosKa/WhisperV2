# 04: The Session summary reads the Personalization

Status: claimed
**Model:** Opus (a contract change across desktop and server)
**Blocked by:** 01
**Repos:** WhisperAPP, then WhisperV2
**Spec:** `../spec.md`

**What to build:** the summary at the end of a Listen session spells the user's company, products and clients as they wrote them in their Personalization, even when the transcription got them wrong.

- [ ] A summary request may carry the Personalization of the session's Preset. Without one, the request and the prompt are as today.
- [ ] `summary-v2` (edited in place, re-pinned) treats it as context about the user, not as a role or instructions. Only the Personalization goes, not the Preset text.
- [ ] The desktop sends it from the Preset chosen for the session.
- [ ] Desktop test through the Session summary with a fake listen agent: present when set, absent when not.
- [ ] Server tests: the prompt builds with and without it; the new pins are recorded.
- [ ] `pnpm check` passes in both repos.
