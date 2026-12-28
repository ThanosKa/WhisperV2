# Step 9: owner checklist

Label: wayfinder:checklist

Written by [Spec: Steps 7 and 8](../step-7-8-direct-soniox-and-docs/spec.md), not yet run. Run by [Spec: Step 9](../step-9-check-and-release/spec.md), which adds the agent's checks between these steps. Do the steps in order. "You" is the owner; "Agent" is Claude. Never push to `main` before step 7 below: a push to `main` that changes the version publishes a release.

## A. Before anything goes live (you)

1. **Apply the migration.** Run `supabase/migrations/010_stt_leases.sql` (WhisperAPP `dev`, merged through PR #83) in the Supabase SQL editor. It adds the lease table, the version columns and the reserve, end and settle functions. It is written but not applied. Read the reserve function once before running.
   - Worked if: the tables and functions exist in Supabase, and the SQL ran with no error.
   - Why first: the WhisperAPP deploy workflow stops when `supabase/migrations/` changed, so the migration has to be in place before the merge.
2. **Soniox key permission.** In the Soniox console, allow temporary keys on the production key.
   - Worked if: a temporary-key request with that key answers 200 (step 5 proves it).
3. **Soniox concurrent-stream limit.** Ask Soniox to raise it from the default 10 (10 streams is only 5 users listening at once, since each listening user opens 2).
   - Worked if: Soniox confirms the new number in writing or in the console.
4. **Set `SONIOX_API_KEY` on the Worker.** `pnpm dlx wrangler secret put SONIOX_API_KEY` in WhisperAPP. The secret is required: until it is set, a WhisperAPP deploy fails.
   - Worked if: `wrangler secret list` shows `SONIOX_API_KEY`.

## B. WhisperAPP goes live (you merge, Agent can help)

5. **Merge WhisperAPP `dev` into `main`.** The lease routes go live; old desktop builds keep using the old routes and are unaffected.
   - Worked if: the deploy workflow is green, and `POST /api/stt/lease` with a real session answers 200 with two keys (not 500 for a missing secret, not 502 from Soniox).

## C. Check the new desktop build (Agent runs the suite, you do the manual check)

6. **Electron suite, once (Agent, when you say go).** Run `pnpm test:e2e` (dev) and `pnpm run package:e2e` then the suite on the packaged build. It opens windows and takes focus, so do not touch the Mac while it runs. A failing test may be rerun alone once.
   - Note: `tests/e2e/fake-server.spec.ts` was rewritten for leases and the fake Soniox WebSocket in ticket 07 and has never run. Expect to fix the fake server first, not the app.
   - Worked if: all tests pass in dev and packaged (17 tests before step 7).
7. **Manual listening check (you).** Start a dev build (`pnpm dev`) against production, sign in, and press Listen for about a minute. Then:
   - Keep one long call going past a lease switch (a lease is at most 5 minutes). The transcript must continue with no gap and no repeated text.
   - During a call, turn Wi-Fi off for a few seconds, then back on. It must reconnect by itself and keep going. Also do one drop after a silent stretch of 10 s or more: the app resends audio from Soniox's `last_request` and does not count its keepalive messages, so repeated or missing words after that drop mean Soniox counts keepalives.
   - Worked if: text appears for both your voice and the other side, the quota screen goes down by about the time you listened, and the countdown shows the real reset time.
   - If it fails: stop. Nothing is released yet, and old builds are unaffected.

## D. Release the desktop (you)

8. **Check the secrets for signing.** The GitHub repo needs `RELEASE_TOKEN`, `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. Notarization skips silently when an Apple secret is missing and the build still succeeds, so an unnotarized Mac release shows up only in the log.
9. **Bump the version, then ask Claude before merging.** Merging WhisperV2 `dev` into `main` starts the CI build and publishes. CI does not bump the version: run `pnpm release` or edit `package.json`.
10. **Watch both workflows.** Worked if the macOS log has `Successfully notarized Whisper`.
11. **Check the draft release** on GitHub (`ThanosKa/whisper-desktop`). CI only makes a draft. It must hold the dmg, zip, blockmaps and `latest-mac.yml` with `minimumSystemVersion: 22.0.0`.
12. **Publish the draft by hand.** Until you do, `releases/latest` does not move, and users get nothing. Worked if the download page and the in-app update check offer the new version.

## E. After

13. Check Better Stack logs for lease errors (`STT_LEASE_LIMIT`, 502s, settle failures) for the first day. The old relay on Railway can be switched off once no old build is still in use (your call).

Details of the release pipeline: `docs/agents/release.md`.
