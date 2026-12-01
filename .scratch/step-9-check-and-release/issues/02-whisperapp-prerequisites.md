# 02: Owner: WhisperAPP prerequisites

**What to build:** WhisperAPP can issue leases the moment its code goes live: the lease tables exist, the Worker holds the Soniox key, the key may create temporary keys, and Soniox allows more than 5 users listening at once. Follows [the spec](../spec.md), "WhisperAPP goes live", and [the checklist](../../whisper-cleanup/step-9-checklist.md), steps 1 to 4.

**Blocked by:** 01 (pre-checks)

**Status:** ready-for-human

**Model:** none for the owner's part. The agent's check afterwards: Sonnet.

- [ ] Owner applies `010_stt_leases.sql` in the Supabase SQL editor, with no error
- [ ] Owner allows temporary keys on the production Soniox key
- [ ] Owner asks Soniox to raise the concurrent-stream limit from 10, and Soniox confirms the new number
- [ ] Owner runs `pnpm dlx wrangler secret put SONIOX_API_KEY` in WhisperAPP
- [ ] Agent confirms `wrangler secret list` shows `SONIOX_API_KEY` (name only)
- [ ] Owner adds any release secret ticket 01 reported missing (needed by ticket 08, not by ticket 03)
