# Spec: Steps 7 and 8, direct-to-Soniox and the new CLAUDE.md files

Status: open
Label: ready-for-agent

Steps 7 and 8 of [Order of the work](../whisper-cleanup/issues/07-work-order.md), from the [Whisper cleanup map](../whisper-cleanup/map.md), run as one spec (owner, 2026-11-30). They share one spec because most of step 8 does not touch the STT code and can be written while step 7 is built. Only `src/main/CLAUDE.md` waits for step 7, since the STT code it describes changes there.

Decisions come from:

- [STT relay decision](../whisper-cleanup/issues/08-stt-relay-decision.md).
- [Soniox temporary key test](../whisper-cleanup/issues/13-soniox-temp-key-test.md), for the facts about Soniox.
- [Direct-to-Soniox design](../whisper-cleanup/issues/14-direct-to-soniox-design.md), for the lease, the routes, switching, reconnect and errors.
- [macOS minimum version](../whisper-cleanup/issues/12-macos-minimum-version.md), for the version headers and the download-page text (moved to step 7 by [Spec: Steps 2 and 3](../step-2-3-safety-net-upgrades/spec.md)).
- [Which CLAUDE.md files, and what each says](../whisper-cleanup/issues/19-claude-md-files.md).
- WhisperAPP ADRs 0001 (quotas fail closed), 0003 (tests use an in-memory database fake) and 0004 (rejections differ per route).
- `CODING_STANDARDS.md` at the workspace root.

The spec starts from the state recorded in [Spec: Steps 5 and 6](../step-5-6-design-and-react-ui/spec.md), merged into `dev` through PR #24.

## Problem Statement

**Live transcription goes through a relay the owner has to run.** The desktop app sends both audio streams (`me`, the microphone, and `them`, system audio) over one WebSocket to the `websocket` relay on Railway. The relay holds the Soniox key, forwards the audio to Soniox, turns Soniox tokens into the app's own messages, and posts used seconds to WhisperAPP every few seconds. That is one more service to deploy, watch and pay for, written in its own style, between the user and Soniox.

**The relay has faults the user feels:**

- When the connection drops, the app does not reconnect. The user's transcript stops until they start listening again.
- When the daily STT quota runs out mid-call, the relay closes with a reset time equal to "now", so the quota screen shows no countdown.

**Nobody knows which app or macOS version users run.** The desktop sends neither, so the owner cannot tell when old builds are gone, and the Railway relay can never be switched off with confidence. The download page still says macOS 10.15, while the app needs macOS 13.

**Agents have no map of the code.** The cleanup deleted the old agent docs on purpose. WhisperV2's `CLAUDE.md` is a stub that says "the real files arrive in step 8". An agent working in main, the windows or the dashboard has to read the whole codebase to learn what lives where, which rules hold, and how to check its work. There is no README for a human either, and no written release procedure.

**The words are not written down.** "Lease", "audio stream" (as opposed to WhisperAPP's LLM Stream route) and "Chat" are used in tickets but in no glossary, and the decision to drop the relay has no ADR.

## Solution

**Step 7: the desktop talks to Soniox directly.** For the user, Listen works as before: same transcript, same daily quotas (Free 180 s, Pro 1,200 s, Pro Plus 5,400 s, Ultra 18,000 s of STT audio per usage day, both audio streams counting), same quota screen. What changes underneath:

- When the user starts listening, the desktop asks WhisperAPP for a **lease**. WhisperAPP checks the desktop session and the remaining daily quota and charges the lease up front. It returns two short-lived Soniox keys, one per audio stream.
- The desktop opens one WebSocket per audio stream straight to Soniox with those keys.
- Before a lease ends, the desktop takes the next one and moves both streams to it at a pause, so the transcript does not split.
- After a drop, the desktop reconnects to the same Soniox stream and resends the audio Soniox missed.
- When the user stops early, the desktop tells WhisperAPP how much it used, and the unused seconds are given back at once. WhisperAPP later settles each lease to the exact seconds Soniox billed.
- The quota screen now shows the real reset time.
- The desktop sends its app and macOS version with its calls to WhisperAPP, and WhisperAPP keeps the last seen pair per user.
- The download page says "macOS 13 or later".

The Railway relay keeps running unchanged for old builds. It is switched off later, outside this spec, once no paying user has used it for 30 days.

**Step 8: agent docs and a README.**

- **WhisperV2's root `CLAUDE.md`** is rewritten from scratch, and new ones are written in `src/main/`, `src/renderer/` and `whisper_web/`. Each holds only what the code does not say: the map of what lives where, reasons, gotchas and unwritten rules.
- **`docs/agents/release.md`** describes how a release is built, signed, notarized and published.
- **A short `README.md`** tells a human what Whisper is and how to run it and its tests.
- **The words and the decision are written down with step 7's code:** Lease, Audio stream and Chat in WhisperAPP's glossary, ADR 0006 for "leases instead of a relay", and a new WhisperV2 glossary.

Step 9 (the full Electron suite once, the owner's manual check, the deploy) stays last. This spec only writes the owner's checklist for it.

## User Stories

1. As a Whisper user, I want Listen to transcribe me and the other side exactly as before, so that the change is invisible to me.
2. As a Whisper user, I want my transcript to keep going after a short network drop, so that I do not lose part of a call.
3. As a Whisper user, I want the audio spoken during a short drop to still be transcribed, so that no sentence goes missing.
4. As a Whisper user, I want a long call to keep transcribing without a gap or a doubled sentence every five minutes, so that I never notice the lease change.
5. As a Whisper user on any plan, I want the same daily STT quota as today, so that my plan means what it says.
6. As a Whisper user who runs out of quota, I want the same quota screen as today, with a countdown to the real reset time, so that I know when I can listen again.
7. As a Whisper user who runs out of quota mid-call, I want the transcript to run to the end of what I paid for before the quota screen shows, so that I get every second of my quota.
8. As a Free user who stops and starts listening again within seconds, I want my unused seconds back at once, so that I am not shown a false quota screen.
9. As a Whisper user whose sign-in has expired, I want Listen to react as it does today, so that I know to sign in again.
10. As a Whisper user, I want to see the same disconnected state as today when Soniox is down or my network is gone for longer than the reconnect window, so that I know Listen stopped.
11. As a Whisper user who stops listening, I want the last words I said to still reach the transcript, so that the end of the call is not cut.
12. As a Whisper user, I want the macOS version on the download page to match what the app needs, so that I do not download a build my Mac cannot open.
13. As the owner, I want no relay of my own in the audio path for new builds, so that I have one less service to deploy and pay for.
14. As the owner, I want the main Soniox key to stay inside WhisperAPP, so that no user can take it from the app.
15. As the owner, I want each temporary key to open only one stream, for only as long as its lease, so that a key copied out of the app is worth almost nothing.
16. As the owner, I want every lease charged before it is used, so that a user can never transcribe more than their quota.
17. As the owner, I want every lease settled to what Soniox billed, so that quota counters match the real cost.
18. As the owner, I want a lease whose keys never opened a stream given back in full, so that a failed start costs the user nothing.
19. As the owner, I want a user to hold at most two open leases (current and next), so that a broken or hostile client cannot hoard keys.
20. As the owner, I want the lease route rate-limited per user like the other routes, so that it cannot be hammered.
21. As the owner, I want a database failure to refuse a lease rather than hand out unpaid audio, so that ADR 0001 (quotas fail closed) holds here too.
22. As the owner, I want old builds to keep working through the relay while I decide when to switch it off, so that nobody loses Listen the day the new build ships.
23. As the owner, I want to know the last app and macOS version each user ran, so that I can tell when old builds are gone and the relay can go.
24. As the owner, I want every WhisperAPP route the old builds call to keep its fields, status codes and headers, so that installed desktops do not break.
25. As the owner, I want the migration to be a file I apply myself, so that nothing changes the live database without me.
26. As the owner, I want a list of the things only I can do (apply the migration, set the Soniox secret, allow temporary keys on the Soniox key, raise Soniox's concurrent-stream limit) and their order, so that the release does not fail on a missing step.
27. As the owner, I want the Electron suite left out of this spec's runs, so that no windows open on my screen until step 9.
28. As the owner, I want a checklist for my one manual check at step 9, so that I check the right things once.
29. As an agent changing STT code, I want the lease, switching and reconnect rules tested at the listen-session level, so that I can change internals without breaking behaviour.
30. As an agent changing WhisperAPP's lease routes, I want route tests against the in-memory database fake, so that I can check quota rules without a real database.
31. As an agent, I want one `CLAUDE.md` per area (root, main, renderer, dashboard) that loads only where I work, so that I read only what my task needs.
32. As an agent, I want each `CLAUDE.md` to tell me what the code cannot (where things live, why, what bites), so that I do not have to read every file first.
33. As an agent, I want every path and claim in those files to be true when they are committed, so that I can trust them.
34. As an agent releasing a build, I want one release doc for build, signing, notarization, CI and publishing, so that I do not guess the steps.
35. As an agent, I want the rule against running the full Electron suite written where I will read it, so that I do not annoy the owner.
36. As an agent working across repos, I want the workspace `CLAUDE.md` to say how the desktop, WhisperAPP, Soniox and the old relay talk now, so that my picture of the system is right.
37. As an agent, I want Lease, Audio stream and Chat defined in WhisperAPP's glossary, so that code, tests and docs use one word for one thing.
38. As an agent, I want an ADR saying why leases replaced the relay, so that nobody brings the relay back by mistake.
39. As a developer new to the repo, I want a short README that says what Whisper is, how to run it and how to test it, so that I can start in minutes.

## Implementation Decisions

### Delivery

- **Two repos change.** WhisperV2 works on the integration branch `feat/step-7-8-soniox-and-docs`, which goes to `dev` as one PR. The map's standing yes covers pushing it and merging into `dev`.
- **WhisperAPP** works on `feat/stt-lease`, branched from its `dev` (CI runs on `dev` and `main`; `main` deploys production), with a PR into `dev`. The standing yes covers WhisperV2 only, so WhisperAPP's branch is pushed and merged only after asking the owner. Its `dev` → `main` merge is the deploy and belongs to step 9.
- **The contract is fixed here** (below), so the desktop tickets build against a fake WhisperAPP and do not wait for WhisperAPP's code.
- **No code review step** for this spec (owner, 2026-11-30: the product may change direction after the cleanup).
- **The Electron suite does not run** (map, "When the Electron suite runs"). The e2e fake server is still updated so the suite can run at step 9.

### WhisperAPP: the lease

- **A lease** is one charge that covers both audio streams for up to 300 s. It holds two temporary Soniox keys, one for `me` and one for `them`.
  - Length per audio stream: `min(300, floor(remaining / 2))` seconds, where `remaining` is the user's STT daily quota left on the current usage day.
  - Below 1 s per stream, the lease is refused as quota exceeded.
  - The charge is twice the length, to the usage day on which the lease is issued.
- **Temporary key settings** (Soniox `POST /v1/auth/temporary-api-key`):
  - `usage_type: transcribe_websocket`, `single_use: true`, `expires_in_seconds: 30`.
  - `max_session_duration_seconds` = lease length. This alone enforces the lease; a reconnect does not extend it.
  - `client_reference_id` = `<leaseId>:me` or `<leaseId>:them`.
  - The main key comes from a new Worker secret, `SONIOX_API_KEY`, and needs Soniox's "Temporary API keys" permission.
- **Storage.** A new migration adds a lease table next to `stt_usage_counters`. Each row records: the user, the usage day, the length, the amount charged, the state (open, ended, settled), the seconds the desktop reported, the settled seconds, and when it was created and ends.
- **Database functions.** Reserving a lease is one database function. In one transaction it locks the user's counter row for the day, counts the user's open leases, computes the length from the limit passed in (plan limits and custom grants are still resolved in TypeScript), inserts the lease and adds the charge. Ending and settling are database functions too, and they adjust the counter of the lease's own usage day. The in-memory database fake learns these functions (ADR 0003). The owner applies the migration (WhisperAPP guardrail).
- **Open leases.** An open lease is one not ended whose end time has not passed. A user may hold at most 2 open leases (the current one and the next).

### WhisperAPP: the routes

Both routes take the desktop session in `X-Session-UUID`, plus `X-App-Version` and `X-OS-Version`.

- **`POST /api/stt/lease`.**
  - 200 `{ leaseId, leaseSeconds, expiresAt, keys: { me, them }, quotaStatus }`. `quotaStatus` has the same shape as the internal usage route's: `audioSecondsUsed`, `audioSecondsRemaining`, `audioSecondsLimit`, `resetAt`.
  - 429 `STT_AUDIO_QUOTA_EXCEEDED` with the real `resetAt`.
  - 429 `STT_LEASE_LIMIT` when the user already has 2 open leases.
  - 401 or 404 for a missing, pending, expired or unknown session, worded the way ADR 0004 records for desktop routes.
  - 500 when the database fails (ADR 0001).
  - 502 when Soniox refuses to create a key; the reservation is then given back.
  - Rate-limited per user with the existing Upstash limiter.
- **`POST /api/stt/lease/{leaseId}/end`** with `{ seconds: { me, them } }`.
  - It carries the desktop's own count when a lease ends early: the user stopped, the quota ran out, or an error.
  - The unused seconds are given back at once. The lease must belong to the session's user. The call is idempotent: ending an ended lease changes nothing.
- **Settling** runs on the user's next lease request and on their next quota read (`/api/quota`), before the answer, with no Cron Trigger:
  - Every ended or expired lease of that user is settled to the exact Soniox figure, read from `GET /v1/usage-logs`. WhisperAPP pages through the logs and filters by `client_reference_id` itself.
  - A lease whose keys never opened a stream is given back in full. That is a lease with no log entry once its keys have expired and the lease has ended.
  - Soniox entries appear within about 20 s. A lease with no entry yet is left for the next settle.
  - A settle failure is logged and never blocks the answer: the up-front charge already covers the user.
- **Version headers.** One helper records the last `X-App-Version` and `X-OS-Version` per user, with when they were seen, and writes only when a value changed. The lease route and the LLM routes call it. A missing header is not an error, since old builds send none. The columns arrive in the same migration.
- **Unchanged:** `/api/internal/session/validate` and `/api/internal/stt/usage`, which the relay calls for old builds. Usage still arriving there comes from an old build, which is how the owner later sees when the relay can go.
- **Download page:** every locale says "macOS 13 or later".

### WhisperV2: the desktop STT

- **Modules** inside the listen feature, built by the existing composition root with their dependencies passed in:
  - **Lease client.** Asks for and ends leases over HTTPS against `API_BASE_URL`, and parses every answer with zod into a discriminated union: lease, quota exceeded (with `resetAt`), lease limit, signed out, failed.
  - **Soniox stream.** One WebSocket for one audio stream, opened with the temporary key in the `Authorization` header.
    - It sends the same config the relay sends today (model `stt-rt-v6`, 16 kHz mono `pcm_s16le`, language identification on, the same language hints, endpoint detection on), plus `enable_reconnect: true`.
    - It turns tokens into the cumulative text since the last `<end>`, the way the relay does, and reports a turn as complete on a final `<end>`. The listen code above it keeps its current partial and turn logic unchanged.
  - **STT service.** Keeps its public interface. It owns both streams, the current and next lease, switching and reconnecting. The relay socket, the relay message schema and the `STT_RELAY_URL` and `sttRelayUrl` settings are deleted, replaced by a Soniox WebSocket URL from config with an env override.
- **Version headers.** Every desktop call to WhisperAPP sends `X-App-Version` (the app version) and `X-OS-Version` (the macOS product version, e.g. `14.5`), from one place.
- **Timing** is one dependency with the design's production defaults:
  - Ask for the next lease 30 s before the current one ends.
  - Open the new sockets about 1 s before the switch.
  - Switch at the first `<end>` in the last 10 s, or hard at 2 s before the end.
  - Ping every 5 s.
  - Retry a reconnect about every 5 s inside Soniox's 20 s window.

  Tests pass short values.
- **Switching.**
  - Both audio streams move to the next lease together.
  - The old sockets get the empty end frame and are read until `finished`.
  - On a hard switch, the old stream's last text is flushed as its own utterance before the new stream's text continues. A word cut at the switch may split; the design allows this.
- **Reconnect.**
  - The desktop keeps the audio it sent since Soniox's last acknowledged request.
  - On a drop it reconnects to `reconnect_url` with the same key and resends from `last_request + 1`.
  - If the window passes, it takes a new lease and starts new streams.
  - Today the app does not reconnect at all; this is the one behaviour that improves.
- **Errors the user sees** use today's paths:
  - **Quota screen** (`onQuotaExceeded` with the real `resetAt`) when:
    - a lease is refused with `STT_AUDIO_QUOTA_EXCEEDED`;
    - Soniox ends a stream with `temp_api_key_session_expired` and the next lease was refused for quota.
  - **Signed-out handling** for a lease answer of 401 or 404.
  - **Today's generic disconnected state** for:
    - a Soniox 402, a 429 `max_concurrent_connections_reached` or a 503;
    - a WhisperAPP 500 or 502;
    - no network after the reconnect window.
- **Stop.** The desktop sends the end frame to both streams, reads them until `finished` so the last words reach the transcript, and ends the lease with its own count.
- **The e2e fake server** serves the lease routes and a fake Soniox WebSocket instead of the relay, so the step-9 Electron run exercises the new path.

### Step 8: docs

- **Rules for writing them.**
  - Written from scratch with the `writing-for-agents` skill by reading the final code. No deleted doc is used as a source.
  - Every path and claim is checked against the code before commit.
  - They hold only what the code does not say. Commands stay in `package.json`, and env vars and schemas stay in code.
  - A file past about 150 lines is split into a `CLAUDE.md` in the subfolder it describes.
- **Root `CLAUDE.md` (WhisperV2).** It covers:
  - What the app is and its parts (main, preload, renderer, shared, `whisper_web`).
  - How to verify a change: the four checks, and the rule that the full Electron suite runs only at the end. A single Electron test is run alone only to prove a fix to that window.
  - Branches and commits.
  - One-line pointers to `docs/agents/release.md`, the two `DESIGN.md` files, `GLOSSARY.md` and the map while the cleanup lasts.
  - The existing "Agent skills" section, kept.
- **`src/main/CLAUDE.md`** (after the STT code is final). It covers:
  - Feature folders and the composition root.
  - That only the window manager touches windows.
  - The typed IPC list.
  - Crash and session recovery, auto-update and the macOS 13 floor in the feed.
  - macOS permissions.
  - The web stack (Hono, one port, the dashboard API).
  - Leases and Soniox: where the timing lives, and why reconnect resends audio.
- **`src/renderer/CLAUDE.md`.** It covers:
  - One folder per window, and the shared components and hooks.
  - Kosmos components with Whisper's token values.
  - `window.api.<feature>` and `useIpcEvent`.
  - That state lives in main.
  - Audio capture outside React.
  - A pointer to its `DESIGN.md`.
- **`whisper_web/CLAUDE.md`.** It covers:
  - What the dashboard is.
  - The typed Hono client.
  - MSW handlers for tests and dev.
  - Kosmos components.
  - The theme test that forbids hard-coded colors.
  - A pointer to its `DESIGN.md`.
- **`docs/agents/release.md`.** It covers:
  - Build, signing, notarization, CI and publishing an update.
  - That a push to `main` publishes a release.
  - That the feed's minimum must be the Darwin version `22.0.0`.
- **`README.md`.** It covers:
  - What Whisper is and where to download it.
  - Setup and running for development.
  - How to run the tests.
  - That agent instructions live in `CLAUDE.md`.
- **Written with step 7's code, not in step 8:**
  - Lease, Audio stream (`me`/`them`, not the LLM Stream route) and Chat in `WhisperAPP/GLOSSARY.md`.
  - `WhisperAPP/docs/adr/0006`: leases charged up front and settled from Soniox usage logs, no relay.
  - A new `WhisperV2/GLOSSARY.md` with Dashboard, Audio stream, and Lease as a pointer to WhisperAPP's definition.
  - The data-flow lines in the workspace `CLAUDE.md`, WhisperAPP's `CLAUDE.md` and its quota docs that step 7 makes false. WhisperAPP's `CLAUDE.md` also gets the PR-target line fixed to `dev`.

## Testing Decisions

- **A good test checks what a caller sees, not how the code gets there.**
  - Lease answers, counter values, transcript lines and quota events count.
  - Query order, private helpers and timer counts do not.
  - Only what cannot run locally is faked: Soniox, and WhisperAPP as seen from the desktop.
- **Desktop seam: the listen session.** The existing Vitest integration tests drive the listen service through its public methods.
  - They run with a fake Soniox WebSocket server and the fake WhisperAPP, which gains the lease routes. These replace the fake relay.
  - Short timing values make lease switches and reconnects happen in a few hundred milliseconds.
  - Cases:
    - the transcript as today;
    - a switch at a pause and a hard switch, with no lost or doubled text;
    - a drop with resent audio;
    - a reconnect window that passes, followed by a new lease;
    - quota refused at start and at the next lease, with the real `resetAt`;
    - signed out;
    - Soniox 402, 429 and 503;
    - stop, with the last words kept and the lease ended with the right count;
    - version headers sent.
  - Prior art: the listen session and crash recovery integration tests.
- **Desktop unit tests** where logic is pure: tokens to text (ported from the relay's Soniox provider tests), and parsing of lease answers. Prior art: the STT service unit test.
- **WhisperAPP seam: the route handlers.** Jest route tests call `POST` directly with the in-memory database fake (ADR 0003). Soniox's HTTP API is stubbed at `fetch`, as the OpenRouter tests do.
  - Lease cases: length per plan and custom grant, Free's single 90 s lease, under 1 s refused, the 2-open-lease cap, rate limit, bad sessions, a database failure answering 500, a Soniox failure giving the reservation back.
  - End cases: early end gives back unused seconds, idempotency, a lease that belongs to someone else.
  - Settle cases: exact figure, a lease that never opened given back, an entry not yet there, settle on a quota read, a settle failure not blocking the answer, a lease from yesterday's usage day.
  - Version headers: recorded, and written only when changed.
  - The old internal routes: unchanged.
  - Prior art: the internal STT usage test, the quota golden test and the session rejections test.
- **The SQL itself** (the atomic reserve) cannot be run by the fake. It is reviewed in the migration and checked by the owner when applied (ADR 0003, consequences).
- **A live check against real Soniox**, with no windows and no app UI. A throwaway script under `.scratch` drives the desktop's Soniox stream and STT service with real temporary keys, minted from the main key already in the git-ignored `.scratch/whisper-cleanup/.env` (as in the temporary key test), and recorded speech. It checks the transcript, one lease switch and one forced drop. Cost is about a cent.
- **Docs** are checked by reading: every path exists, and every claim matches the code.
- **Every ticket ends** with lint, format check, typecheck, tests and build in the repo it changed. Never the Electron suite.

## Out of Scope

- Switching off the Railway relay and deleting `../websocket`: later, once no paying user has used it for 30 days.
- Any change to the relay. Its `stt-rt-v6` fix is already live.
- Running the full Electron suite, the owner's manual check and any deploy (WhisperAPP `dev` → `main`, the desktop release): step 9.
- Applying the migration, setting `SONIOX_API_KEY`, the Soniox key's temporary-key permission and raising Soniox's concurrent-stream limit: owner actions, listed in the step-9 checklist.
- New quotas, prices, plans or UI. The quota screen and disconnected state stay as they are.
- Showing the user an "unstable connection" state during a reconnect.
- [Error reporting from the desktop app](../whisper-cleanup/issues/20-error-reporting.md), still unspecified.
- The shared Kosmos UI package and the Soft look (parked in `.scratch/kosmos-presets/`).

## Further Notes

- **Order for the release** (written into the step-9 checklist):
  1. The owner applies the migration.
  2. The owner gives the Soniox key the temporary-key permission, raises the concurrent-stream limit from the default 10, and sets `SONIOX_API_KEY` on the Worker.
  3. WhisperAPP `dev` is merged into `main` (the lease routes go live; old builds are unaffected).
  4. A dev build of the desktop listens against production for a minute.
  5. The desktop is released.
- **Soniox's concurrent-stream limit** defaults to 10, which is 5 users listening at once. It must be raised before the release.
- **Behaviour changes on purpose in three places:**
  - Reconnect after a drop.
  - The quota screen's countdown now shows the real reset time.
  - The download page's macOS version.
- **Step 9's checklist** is written by this spec but not run.
