# 01: WhisperAPP: a lease is issued

**What to build:** The desktop can ask WhisperAPP for a lease and get two temporary Soniox keys, charged up front to the user's STT daily quota. Follows [the spec](../spec.md), "WhisperAPP: the lease" and "the routes" (`POST /api/stt/lease`).

**Blocked by:** None (can start immediately)

**Status:** done

**Model:** Opus (run `/model opus` before `/implement`). Money and quota correctness: the atomic reserve in SQL and the fail-closed rules.

- [x] A new migration file adds the lease table, the version-header columns and the reserve, end and settle database functions; it is not applied (the owner applies it)
- [x] The reserve locks the day's counter row, caps open leases at 2, computes `min(300, floor(remaining/2))` from the limit passed in, inserts the lease and adds twice the length, in one transaction
- [x] `POST /api/stt/lease` answers 200 with `leaseId`, `leaseSeconds`, `expiresAt`, `keys.me`, `keys.them`, `quotaStatus`; 429 `STT_AUDIO_QUOTA_EXCEEDED` with the real `resetAt`; 429 `STT_LEASE_LIMIT`; 401/404 per ADR 0004; 500 on a DB failure (ADR 0001); 502 on a Soniox failure, with the reservation given back
- [x] Temporary keys use `transcribe_websocket`, `single_use`, 30 s expiry, `max_session_duration_seconds` = lease length, `client_reference_id` = `<leaseId>:me|them`; the main key comes from the `SONIOX_API_KEY` secret, never sent to the client
- [x] Rate-limited per user with the existing Upstash limiter
- [x] Old routes (`/api/internal/session/validate`, `/api/internal/stt/usage`) unchanged
- [x] Fast checks only, in WhisperAPP: `npm run lint`, `npm run format`, `npm run type-check` pass. No tests written or run (owner, 2026-11-30); ticket 15 runs the suites once. No lint rule added, disabled or weakened
- [x] Work on WhisperAPP's `feat/stt-lease` (branched from its `dev`); nothing pushed without asking the owner

**Done** in WhisperAPP `feat/stt-lease` (239c9ee). Decisions: `expiresAt` = issue time + 40 s + `leaseSeconds`; a quota refusal comes before the lease-limit refusal; a Soniox failure gives the whole charge back; `SONIOX_API_KEY` is a required Worker secret, so a deploy fails until it is set. WhisperAPP `dev` is pnpm now: the checks are `pnpm lint`, `pnpm format`, `pnpm typecheck`.
