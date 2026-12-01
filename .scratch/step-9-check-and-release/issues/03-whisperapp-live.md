# 03: Owner: WhisperAPP goes live

**What to build:** The lease routes run in production on `www.app-whisper.com`, and users on 1.7.0 notice nothing. Follows [the spec](../spec.md), "WhisperAPP goes live", and [the checklist](../../whisper-cleanup/step-9-checklist.md), step 5.

**Blocked by:** 02 (WhisperAPP prerequisites)

**Status:** ready-for-human

**Model:** none for the owner's part. The agent's check afterwards: Sonnet.

- [ ] Owner merges WhisperAPP `dev` into `main`
- [ ] Agent watches the deploy workflow to green (`gh run watch`)
- [ ] Agent calls `POST /api/stt/lease` with no session and gets the documented 401 or 404, not 500. No real session is used and no quota is spent
- [ ] If the deploy fails or the route answers 500: stop and report. Rollback is reverting WhisperAPP `main`; the migration stays
