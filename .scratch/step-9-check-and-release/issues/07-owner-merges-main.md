# 07: Owner: WhisperV2 `dev` into `main`

**What to build:** The release CI builds, signs, notarizes and uploads 1.8.0 into a draft release. Follows [the spec](../spec.md), "The release (owner merges, agent watches)", and [the checklist](../../whisper-cleanup/step-9-checklist.md), steps 8 and 9.

**Blocked by:** 06 (version bump)

**Status:** deferred (owner, 2026-12-01: no release now; more refactoring comes first, so these wait until a release is due)

**Model:** none (owner step).

- [ ] All six release secrets are present (ticket 01's list, ticket 02's additions)
- [ ] Owner opens the pull request from WhisperV2 `dev` into `main`; it runs the full CI job, not `build.yml`
- [ ] Owner merges it; the version changed, so `build.yml` builds and uploads into the 1.8.0 draft
