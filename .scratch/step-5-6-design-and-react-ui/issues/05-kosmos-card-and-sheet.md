# 05: `card` and `sheet` in Kosmos

**What to build:** the Kosmos registry has `card` and `sheet`, so the dashboard can take every component it uses today from Kosmos. Work happens in `~/Desktop/Cursor/kosmos/kosmos-ui`, under that repo's own `AGENTS.md` and `CODING_STANDARDS.md`. Follows [the spec](../spec.md), "The dashboard", "Kosmos first".

**Blocked by:** None (can start immediately)

**Status:** open

**Label:** ready-for-agent

**Model:** Sonnet (run `/model sonnet` before `/implement`). Starts from shadcn/ui's Base UI variants of `card` and `sheet`, restyled to the Kosmos style, as Kosmos's ADR 0010 describes. If Base UI has no fitting part for `sheet`, stop and switch to Opus.

- [ ] `card` and `sheet` are registry items built on Base UI, in the Kosmos style, reading only Kosmos's tokens, each with its third-party notice line (Kosmos ADR 0010) and `"tier": "free"`
- [ ] Each has the docs page, examples and preview Kosmos's other components have
- [ ] Kosmos's own lint, type-check, tests and `registry:check` pass, and `registry:build` produces both items
- [ ] A branch from Kosmos's `dev` (`feature/` prefix), commits in Kosmos's format (no `Co-Authored-By`), pushed, and a PR into Kosmos's `dev` with the `pr` skill. Merging is the owner's; the PR link is recorded in this ticket's comments
- [ ] Nothing in WhisperV2 changes in this ticket
- [ ] Kosmos's own checks pass; the WhisperV2 suites are not run here

## Comments
