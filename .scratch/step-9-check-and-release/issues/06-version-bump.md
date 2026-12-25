# 06: Agent: version 2.0.0 into `dev`

**What to build:** `dev` carries version 2.0.0, so the release CI uploads 2.0.0 and not a second 1.7.0 when the owner opens the pull request into `main`. Follows [the spec](../spec.md), "The release", "Version 2.0.0".

**Blocked by:** 05 (manual listening check)

**Status:** in the release pull request into `main`; the owner asked for it on 2026-12-25, straight into `main` instead of `dev`

**Model:** Sonnet (run `/model sonnet` before `/implement`).

- [ ] `version` is `2.0.0` in the root and `whisper_web` `package.json` files, edited by hand; `pnpm release` is not used (it tags and pushes from the current branch)
- [ ] On a `feat/step-9-*` branch, pull request into `dev` written with the `pr` skill, merged by the agent
- [ ] No git tag made; nothing pushed to `main`; no pull request opened into `main`
- [ ] Lint, format, typecheck and unit tests pass
- [ ] The owner is told the bump is in `dev` and the pull request into `main` is now theirs to open
