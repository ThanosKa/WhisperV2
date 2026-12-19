# 01: Delete the unused v1 prompt versions

Status: claimed
**Model:** Sonnet (a mechanical deletion from an exact list)
**Blocked by:** None (can start immediately)
**Repo:** WhisperAPP
**Spec:** `../spec.md`

**What to build:** the agent endpoint knows only the v2 prompt versions. No desktop build sends v1: desktop 1.7.0 still uses the old chat endpoints, and desktop dev sends v2. Until 2.0.0 ships, v2 can still be edited in place, so later tickets change v2 instead of adding v3.

- [ ] `ask-v1`, `listen_analysis-v1` and `summary-v1` are gone from the contract, the prompt-version specs, the hash pins, the per-preset system pins and the tests that used them (tests that only needed some valid version now use v2).
- [ ] A request with a v1 version is refused by the contract like any unknown version.
- [ ] The templates folder stays if v2 still reads from it; delete only what nothing reads afterwards.
- [ ] The old chat endpoints are untouched (desktop 1.7.0 needs them).
- [ ] The prompt-version doc and the Listen and Ask eval READMEs no longer name v1. The doc says the "change a shipped version only by adding a new one" rule starts at the 2.0.0 release.
- [ ] `pnpm check` passes.
