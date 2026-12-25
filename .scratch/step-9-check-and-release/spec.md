# Spec: Step 9, the final check and the release

Status: open
Label: ready-for-agent

Step 9 of [Order of the work](../whisper-cleanup/issues/07-work-order.md), the last step of the [Whisper cleanup map](../whisper-cleanup/map.md). It runs the [owner checklist](../whisper-cleanup/step-9-checklist.md) written by [Spec: Steps 7 and 8](../step-7-8-direct-soniox-and-docs/spec.md): the one full Electron run, the owner's manual check, and the deploy of both WhisperAPP and the desktop. The owner agreed this spec without changes (2026-12-01).

Decisions come from:

- The map's Notes: "When the Electron suite runs" and "Branches (WhisperV2)".
- [Step 9: owner checklist](../whisper-cleanup/step-9-checklist.md), for the order of the owner's actions.
- `docs/agents/release.md`, for the build, signing, notarization, CI and publishing.
- [Spec: Steps 2 and 3](../step-2-3-safety-net-upgrades/spec.md), Further Notes: the release path is new and must be checked before the first real release.
- [macOS minimum version](../whisper-cleanup/issues/12-macos-minimum-version.md), for the update feed's floor.

The spec starts from the state recorded in [Spec: Steps 7 and 8](../step-7-8-direct-soniox-and-docs/spec.md): WhisperV2 `dev` at PR #27, WhisperAPP `dev` at PR #83. WhisperV2 `main` and the last public release are both 1.7.0 (2025-12-21).

## Problem Statement

**Users still run the old app.** Every piece of the cleanup (pnpm and the new versions, TypeScript main, React windows, the direct path to Soniox, the macOS 13 floor) sits on `dev` in both repos. Nothing has reached a user. The installed 1.7.0 still talks to the Railway relay, and the owner still pays for and runs that relay for everyone.

**The new build has never been checked end to end.**

- The full Electron suite has not run on the final code. Its fake-server tests were rewritten for leases and a fake Soniox WebSocket in step 7 and have never run at all.
- No build has talked to real Soniox on a lease, switched leases mid-call, or reconnected after a real drop.
- The release path (`release-mac.js`, the feed floor script, CI on Node 26 and pnpm) is new and has never published.

**WhisperAPP cannot take the new build yet.** The lease table and functions are written but not applied, the Worker has no `SONIOX_API_KEY`, the Soniox key may not create temporary keys, and Soniox allows only 10 streams at once (5 listening users). Until all four are fixed, a new desktop build cannot listen.

**A wrong order breaks things for real users.** Merging WhisperAPP before the migration stops its deploy. Releasing the desktop before WhisperAPP is live gives every updated user a broken Listen. A feed without the macOS floor offers macOS 11-12 users an update they cannot open. A pull request into WhisperV2 `main` already uploads a release, so even opening it at the wrong time has an effect.

## Solution

The owner and the agent run the checklist in order, and each step has a test of "it worked" before the next one starts:

1. **Agent, before the owner acts:** the four checks and the build on `dev` once more, and a read-through of the release path against `docs/agents/release.md`.
2. **Owner, WhisperAPP prerequisites:** the migration, the Soniox key permission, the higher stream limit, and `SONIOX_API_KEY`.
3. **Owner, WhisperAPP live:** WhisperAPP `dev` merged into `main`. Old desktop builds are unaffected; the lease routes go live.
4. **Agent, the Electron suite once:** dev and packaged, offline against the fake server, after a warning to the owner because it opens windows and takes focus.
5. **Owner, the manual listening check:** a dev build against production, including a lease switch and a network drop.
6. **Agent, the version bump:** 1.7.0 to 2.0.0 in a pull request into `dev`.
7. **Owner, the release:** WhisperV2 `dev` merged into `main`; the agent watches CI and checks the draft; the owner publishes the draft.
8. **Agent, after:** one day of Better Stack logs read for lease errors, then the map closed.

If any check fails, the run stops there. Before step 7 nothing reaches a user, and old builds keep working through the relay whatever happens.

## User Stories

1. As a Whisper user on 1.7.0, I want to be offered the new version through the app's update check, so that I get it without downloading by hand.
2. As a Whisper user, I want the new version to look and behave like 1.7.0, so that the cleanup is invisible to me.
3. As a Whisper user, I want Listen in the new version to transcribe me and the other side from the first second, so that the update costs me nothing.
4. As a Whisper user, I want a long call to keep going across a lease switch with no gap and no repeated text, so that I never notice it.
5. As a Whisper user, I want Listen to come back by itself after a short Wi-Fi drop, so that I do not lose part of a call.
6. As a Whisper user, I want my daily quota to go down by about the time I listened, so that my plan means what it says.
7. As a Whisper user who runs out of quota, I want the countdown to show the real reset time, so that I know when I can listen again.
8. As a Whisper user on macOS 11 or 12, I want not to be offered an update my Mac cannot open, so that my working app is not replaced by a broken one.
9. As a Whisper user who has not updated, I want 1.7.0 to keep working exactly as today, so that the release does not break me.
10. As a new user, I want the download page to give me a build that opens on my Mac, so that my first try works.
11. As the owner, I want a list of the actions only I can do, in order, each with a sign that it worked, so that I never act on a step whose predecessor failed.
12. As the owner, I want the migration applied before WhisperAPP is merged, so that the deploy workflow does not stop on a changed migrations folder.
13. As the owner, I want `SONIOX_API_KEY` set before WhisperAPP is merged, so that the deploy does not fail on a missing secret.
14. As the owner, I want Soniox's stream limit raised before the desktop release, so that the sixth user listening at once is not refused.
15. As the owner, I want WhisperAPP live and proven before the desktop is released, so that updated users never call a route that does not exist yet.
16. As the owner, I want the full Electron suite run once on the final code, in dev and packaged, so that a packaging break is caught before users see it.
17. As the owner, I want a warning before the suite starts, so that I am not using the Mac while windows open and take focus.
18. As the owner, I want a failing Electron test rerun alone once and then fixed, not rerun until green, so that a real failure is not hidden.
19. As the owner, I want a failure in the fake server or a test fixed in the test code, and a failure in the app fixed in the app with its own small pull request, so that I know which kind of break it was.
20. As the owner, I want to listen for a minute on a dev build against production before anything ships, so that I hear the real Soniox path work once with my own ears.
21. As the owner, I want a drop after a silent stretch included in my check, so that I learn whether Soniox counts our keepalive messages.
22. As the owner, I want the run to stop at the first failed check, so that a half-working build never ships.
23. As the owner, I want the version bumped to 2.0.0 through a reviewed pull request into `dev`, not a direct push, so that `dev` keeps its rule that changes arrive by pull request.
24. As the owner, I want the bump in `dev` before I open the pull request into `main`, so that the release CI uploads 2.0.0 and not a second 1.7.0.
25. As the owner, I want the signing and notarization secrets checked before the merge, so that an unnotarized Mac build does not slip out silently.
26. As the owner, I want the agent to watch both release workflows and read the notarization line in the macOS log, so that I do not have to read build logs.
27. As the owner, I want the draft release checked for the dmg, the zip, the blockmaps and a `latest-mac.yml` with `minimumSystemVersion: 22.0.0` before I publish, so that the update feed is right the moment it goes live.
28. As the owner, I want to publish the draft myself, so that the moment users get the update is mine.
29. As the owner, I want the first day's logs read for lease errors, so that a problem real users hit is found the same day.
30. As the owner, I want the map closed and the work order marked done when the release is out, so that the cleanup has a clear end.
31. As the owner, I want the Railway relay left running after the release, so that users who have not updated keep Listen.
32. As an agent, I want each owner action to have a test I can run or read afterwards, so that I can confirm it before starting my next step.
33. As an agent, I want the order of the steps written in one checklist, so that I never merge, push or release out of order.
34. As an agent, I want the release doc and checklist to match what actually happened, so that the next release follows a true procedure.

## Implementation Decisions

### Delivery

- **The owner acts; the agent checks.** Applying the migration, the Soniox console, the Worker secret, both merges into `main` and publishing the draft are the owner's. The agent never pushes to `main`, never opens a pull request into WhisperV2 `main`, and never publishes a release. It tells the owner when the next owner step is ready and what "worked" looks like.
- **WhisperV2 branches:** any fix and the version bump go on `feat/step-9-*` branches with a pull request into `dev`, merged by the agent under the map's standing yes. WhisperAPP changes, if any, are pushed and merged only after asking.
- **No code review** and **mostly Sonnet**, as in steps 7 and 8 (owner, 2026-11-30). Opus only for debugging an unknown failure in the Electron suite or the manual check.
- **Tickets** follow the checklist's order. Each owner step is a ticket of its own (`ready-for-human`), so the frontier makes the waiting visible.

### Before the owner acts (agent)

- On `dev`, once: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm run build:all`. In WhisperAPP `dev`: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, and `pnpm build` with dummy Clerk keys.
- Read `build.yml`, `release-mac.js`, the feed-floor script and `electron-builder.yml` against `docs/agents/release.md`. Anything that does not match is fixed in a pull request into `dev`, or the doc line is fixed, before the release.
- The six release secrets are listed by name only (`gh secret list`). The agent reports which are missing. It never reads their values.

### WhisperAPP goes live (owner, agent checks)

- The owner applies `010_stt_leases.sql`, allows temporary keys on the production Soniox key, asks Soniox for a higher stream limit, and runs `wrangler secret put SONIOX_API_KEY`.
- The agent confirms what it can see: `wrangler secret list` shows the secret's name.
- The owner merges WhisperAPP `dev` into `main`. The agent watches the deploy workflow, then calls `POST /api/stt/lease` without a session and expects the documented 401 or 404, not 500. This proves the route is live without spending a user's quota. The real 200 with two keys is proven by the manual check.

### The Electron suite (agent, once)

- The owner is told first that windows will open and take focus.
- Order: `pnpm test:e2e` in dev, then `pnpm run package:e2e` and the suite on the packaged build (`WHISPER_E2E_APP=packaged`). Expected: 20 tests (4 smoke, 9 screenshots, 7 fake-server) pass in both.
- A failing test is rerun alone once. If it fails again:
  - A failure in the fake server or a test (expected first in `fake-server.spec.ts`, which has never run) is fixed in the test code.
  - A failure in the app is fixed in the app, each fix its own pull request into `dev`.
  - After a fix, only the failing tests run again, plus the whole suite once more on the packaged build only if the fix touched app code.
- A screenshot that differs is not re-baselined without the owner seeing the before and after.

### The manual check (owner)

- As in the checklist, step 7: a dev build against production, about a minute of Listen, one call past a lease switch, one Wi-Fi drop, and one drop after 10 s or more of silence.
- If the drop after silence shows repeated or missing words, Soniox counts the keepalive messages. The release stops, and the fix (counting keepalives in the resend position) gets its own small spec.

### The release (owner merges, agent watches)

- **Version 2.0.0.** A major bump: the Ask window, the dashboard and the plans change for the user, and so does the macOS floor. The agent edits `version` in the root and `whisper_web` `package.json` files in a pull request into `dev`. `pnpm release` is not used: it commits, tags and pushes from the current branch, which would push to `dev` directly.
- **The merge into `main` starts the upload.** `build.yml` never runs on pull requests; it runs on the push to `main` only when `version` in `package.json` changed, and uploads into the draft for that version. So the bump must be in `dev` before the owner merges into `main`.
- The agent watches both workflows (`gh run watch`), checks the macOS log for `Successfully notarized Whisper`, and checks the draft's assets: the dmg, the zip, both blockmaps and `latest-mac.yml` with `minimumSystemVersion: 22.0.0`. It reports any missing piece and stops.
- The owner publishes the draft. "Worked" is the download page and the in-app update check offering 2.0.0.
- No git tag is made by hand. electron-builder's draft release carries the tag.

### After (agent)

- For the first day after publishing, the agent reads Better Stack for `STT_LEASE_LIMIT`, 502s from the lease route and settle failures, and reports them.
- The map's Decisions-so-far gets a line for this spec, the work order records step 9 done, and the checklist is marked run. Any doc line the run proved false (release doc, checklist, the root `CLAUDE.md`'s rule on when the Electron suite runs) is fixed in the same pull request.

## Testing Decisions

- **No new tests** (owner, 2026-11-30). Step 9 runs what exists.
- **The one seam is the Electron suite:** Playwright driving the real app, in dev and packaged, offline against the local fake server (fake WhisperAPP with the lease routes, fake Soniox WebSocket). It tests what the user sees, not internals. Prior art: `smoke.spec.ts` (open, Ask, Listen, settings), `screenshots.spec.ts` (one screenshot per window), `fake-server.spec.ts` (the fake server's own contract).
- **The fast checks** (lint, format, typecheck, Vitest, the WhisperAPP Jest suite, both builds) run once before the owner acts, and again in any fix pull request.
- **The real Soniox path** is checked only by the owner's manual check. No automated test calls real Soniox or production WhisperAPP with a real session.
- **The release** is checked by reading CI logs and the draft's assets, not by a test.

## Out of Scope

- Switching off the Railway relay and deleting `../websocket`: later, once no paying user has used it for 30 days (the owner's call).
- [Error reporting from the desktop app](../whisper-cleanup/issues/20-error-reporting.md), still unspecified.
- Windows and Linux beyond what CI already builds and uploads. They are neither signed nor checked by hand.
- The shared Kosmos UI package and the Soft look (parked in `.scratch/kosmos-presets/`).
- Tests that steps 7 and 8 left out on purpose (the listen-session lease tests, WhisperAPP's lease route tests).
- Deleting `backup/card-and-sheet` and the local WhisperAPP `feat/stt-lease` branch: only when the owner says so.
- Audit of WhisperAPP and `websocket` against the cleanup's standards.

## Further Notes

- **Where to stop and wait for the owner:** after the agent's pre-checks; after each owner action in A (the migration, the Soniox console, the secret); before the Electron suite (the warning); after the suite, for the manual check; after the bump is in `dev`, for the merge into `main`; after the draft is checked, for publishing.
- **Rollback:**
  - WhisperAPP: the lease routes are additive, and old builds use the old routes. Reverting `main` takes them away without harming 1.7.0. The migration stays; it adds tables and functions only.
  - Desktop: an unpublished draft can be deleted. After publishing, users who updated stay on 2.0.0 until a 2.0.1 ships, so the manual check is the last safe gate.
- **The keepalive question** is the one known open risk: Soniox's `last_request` may or may not count keepalive messages. The drop after silence in the manual check answers it.
- **When the map ends:** with this spec done, the cleanup's destination is reached. Ticket 20 (error reporting) stays open in the map as the next effort.
