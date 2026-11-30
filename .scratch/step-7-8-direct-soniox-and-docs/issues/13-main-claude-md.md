# 13: Docs: src/main/CLAUDE.md

**What to build:** An agent working in main reads one short file with what the code does not say, including leases and Soniox. Follows [the spec](../spec.md), "`src/main/CLAUDE.md`".

**Blocked by:** 06, 07, 09

**Status:** done

**Model:** Sonnet (run `/model sonnet` before `/implement`). Docs from the code as it is.

- [x] Covers what the spec lists for it, including where the lease timing lives and why reconnect resends audio
- [x] Any root `CLAUDE.md` line about STT is made true
- [x] Written with the `writing-for-agents` skill from the code as it is; every path and claim checked against the code
- [x] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
