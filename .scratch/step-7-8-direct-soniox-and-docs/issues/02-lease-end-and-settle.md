# 02: WhisperAPP: leases end early and settle to what Soniox billed

**What to build:** When the desktop stops early it gets the unused seconds back at once, and every ended or expired lease is later settled to the exact Soniox figure. Follows [the spec](../spec.md), "the routes" (`/end` and Settling).

**Blocked by:** 01

**Status:** done

**Model:** Sonnet (run `/model sonnet` before `/implement`). The rules are written out in full in the spec; plain route and SQL-call code.

- [x] `POST /api/stt/lease/{leaseId}/end` with `{ seconds: { me, them } }` gives back unused seconds at once, only for the session's own lease, and is idempotent
- [x] Settling runs before the answer on the next lease request and on `/api/quota`, with no Cron Trigger
- [x] It pages `GET /v1/usage-logs` and filters by `client_reference_id` itself; a lease with no entry after its keys expired and it ended is given back in full; a lease with no entry yet waits for the next settle
- [x] Settling adjusts the counter of the lease's own usage day
- [x] A settle failure is logged and never blocks the answer
- [x] Fast checks only, in WhisperAPP: `npm run lint`, `npm run format`, `npm run type-check` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [x] Work on WhisperAPP's `feat/stt-lease` (branched from its `dev`); nothing pushed without asking the owner

**Done** in WhisperAPP `feat/stt-lease` (3f0e950). Decisions: a lease is due for settling at max(keys gone, lease end) + 30 s; billed seconds are `input_audio_duration_ms` rounded up; no page size is sent to `usage-logs` (Soniox's maximum is not documented), and hitting the 100-page cap counts as a failed settle; `/end` answers 400 for a bad body and 404 for an unknown lease.
