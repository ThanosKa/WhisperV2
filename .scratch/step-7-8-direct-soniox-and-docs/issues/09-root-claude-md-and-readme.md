# 09: Docs: WhisperV2 root CLAUDE.md and README

**What to build:** An agent starting in WhisperV2 gets a true map, the checks and the rules; a human gets a short README. Follows [the spec](../spec.md), "Root `CLAUDE.md`" and "`README.md`".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Docs from the code as it is.

- [ ] The root `CLAUDE.md` is rewritten from scratch with what the spec lists, including the rule that the full Electron suite runs only at the end; the "Agent skills" section is kept
- [ ] `README.md` says what Whisper is, where to download it, how to run it and its tests, and that agent instructions live in `CLAUDE.md`
- [ ] Lines that the STT change will touch (relay, Soniox) are left to ticket 13
- [ ] Written with the `writing-for-agents` skill from the code as it is; every path and claim checked against the code
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
