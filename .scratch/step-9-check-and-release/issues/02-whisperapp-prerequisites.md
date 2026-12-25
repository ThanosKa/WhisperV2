# 02: Owner: WhisperAPP prerequisites

**What to build:** WhisperAPP can issue leases the moment its code goes live: the lease tables exist, the Worker holds the Soniox key, the key may create temporary keys, and Soniox allows more than 5 users listening at once. Follows [the spec](../spec.md), "WhisperAPP goes live", and [the checklist](../../whisper-cleanup/step-9-checklist.md), steps 1 to 4.

**Blocked by:** 01 (pre-checks)

**Status:** done except the two Soniox console items (owner, deferred: proven or not by the manual check, ticket 05)

**Model:** none for the owner's part. The agent's check afterwards: Sonnet.

- [x] `010_stt_leases.sql` applied to production with no error (agent, owner's go, 2026-12-01: `supabase db push` of 010 alone; `stt_leases` exists. Remote migration history records only 010, since 001-009 were applied by hand)
- [ ] Owner allows temporary keys on the production Soniox key
- [ ] Owner asks Soniox to raise the concurrent-stream limit from 10, and Soniox confirms the new number
- [x] Owner runs `pnpm dlx wrangler secret put SONIOX_API_KEY` in WhisperAPP
- [x] Agent confirms `wrangler secret list` shows `SONIOX_API_KEY` (name only)
- [x] No release secret missing (ticket 01); nothing to add (needed by ticket 08, not by ticket 03)
