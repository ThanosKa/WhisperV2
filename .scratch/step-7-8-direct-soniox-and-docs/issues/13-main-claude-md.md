# 13: Docs: src/main/CLAUDE.md

**What to build:** An agent working in main reads one short file with what the code does not say, including leases and Soniox. Follows [the spec](../spec.md), "`src/main/CLAUDE.md`".

**Blocked by:** 06, 07, 09

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Docs from the code as it is.

- [ ] Covers what the spec lists for it, including where the lease timing lives and why reconnect resends audio
- [ ] Any root `CLAUDE.md` line about STT is made true
- [ ] Written with the `writing-for-agents` skill from the code as it is; every path and claim checked against the code
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
