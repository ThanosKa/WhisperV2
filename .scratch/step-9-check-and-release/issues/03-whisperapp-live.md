# 03: Owner: WhisperAPP goes live

**What to build:** The lease routes run in production on `www.app-whisper.com`, and users on 1.7.0 notice nothing. Follows [the spec](../spec.md), "WhisperAPP goes live", and [the checklist](../../whisper-cleanup/step-9-checklist.md), step 5.

**Blocked by:** 02 (WhisperAPP prerequisites)

**Status:** done (2026-12-01)

**Model:** none for the owner's part. The agent's check afterwards: Sonnet.

- [x] Owner merges WhisperAPP `dev` into `main`
- [x] Agent watches the deploy workflow to green (`gh run watch`)
- [x] Agent calls `POST /api/stt/lease` with no session and gets the documented 401 or 404, not 500. No real session is used and no quota is spent
- [x] If the deploy fails or the route answers 500: stop and report. Rollback is reverting WhisperAPP `main`; the migration stays

## Result

- PR #84 (WhisperAPP `dev` into `main`) merged on the owner's go. GitHub first reported a conflict that a local merge did not have; `main` (FAQ fix #77) was merged into `dev` (d082344, lint, format and 689 tests pass) and the PR then merged.
- The automatic Deploy run stopped at "Stop if a database migration is waiting", as designed; the migration was already applied, so the agent ran Deploy by hand (`gh workflow run deploy.yml --ref main`): green, live-site check green.
- `POST /api/stt/lease` with no session: 404 `{"code":"NOT_FOUND","message":"Session not found"}` from the route itself. Home page 200.
