# 08: Agent: watch the release CI and check the draft

**What to build:** The owner knows the 1.8.0 draft is complete and correct before publishing, without reading build logs. Follows [the spec](../spec.md), "The release", and [the checklist](../../whisper-cleanup/step-9-checklist.md), steps 10 and 11.

**Blocked by:** 07 (owner merges into `main`)

**Status:** deferred (owner, 2026-12-01: no release now; more refactoring comes first, so these wait until a release is due)

**Model:** Sonnet (run `/model sonnet` before `/implement`).

- [ ] Both release workflows (pull request and push) watched to green with `gh run watch`
- [ ] The macOS log contains `Successfully notarized Whisper`
- [ ] The draft release on `ThanosKa/whisper-desktop` holds the dmg, the zip, both blockmaps and `latest-mac.yml`
- [ ] `latest-mac.yml` has `minimumSystemVersion: 22.0.0` and version 1.8.0
- [ ] Any missing piece or failed workflow is reported and the run stops; the agent never publishes, re-tags or pushes to `main`
- [ ] The owner is told the draft is ready to publish
