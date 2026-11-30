# 12: Docs: docs/agents/release.md

**What to build:** An agent releasing a build follows one doc for build, signing, notarization, CI and publishing. Follows [the spec](../spec.md), "`docs/agents/release.md`".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Docs from the build config as it is.

- [ ] Covers what the spec lists, including that a push to `main` publishes a release and that the feed's minimum is Darwin `22.0.0`
- [ ] Written with the `writing-for-agents` skill from the code as it is; every path and claim checked against the code
- [ ] Work on its own branch from `feat/step-7-8-soniox-and-docs`; merge the integration branch tip in before reporting done. No Electron suite
