# 08: Docs: glossaries, ADR 0006 and the data-flow lines

**What to build:** The words and the decision are written down with step 7's code, and every doc line step 7 made false is fixed. Follows [the spec](../spec.md), "Written with step 7's code".

**Blocked by:** 02, 06

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Short docs from a finished design.

- [ ] WhisperAPP `GLOSSARY.md` defines Lease, Audio stream (`me`/`them`, not the LLM Stream route) and Chat
- [ ] WhisperAPP `docs/adr/0006`: leases charged up front and settled from Soniox usage logs, no relay
- [ ] A new `WhisperV2/GLOSSARY.md` with Dashboard, Audio stream, and Lease as a pointer to WhisperAPP
- [ ] The data-flow lines in the workspace `CLAUDE.md`, WhisperAPP `CLAUDE.md` and its quota docs match the new path; WhisperAPP's PR-target line says `dev`
- [ ] Written with the `writing-for-agents` skill from the code as it is; every path and claim checked against the code
- [ ] WhisperAPP changes on `feat/stt-lease`; the workspace repo change is committed there; nothing pushed outside WhisperV2 without asking
