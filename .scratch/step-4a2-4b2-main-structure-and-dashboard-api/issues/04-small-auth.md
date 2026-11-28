# 04: `auth` with four jobs

**What to build:** `auth` does four jobs: who is signed in, sign-in from the browser link, sign-out, and a notice when the user changes. Everything else moves out. Sign-in, sign-out and switching accounts work as today. Follows [the spec](../spec.md), "Repositories and auth".

**Blocked by:** 03

**Status:** resolved

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Sign-in flows, and a mistake here shows only in the end-of-spec run.

- [x] `auth` exposes `currentUser()`, sign-in from the browser link, sign-out, and subscribe and unsubscribe to user changes. Nothing else
- [x] Broadcasting the user state to windows moves to the startup file, through `windows`
- [x] The profile and quota reads move to the feature that shows them, or into sign-in where they only refresh the stored user
- [x] The WhisperAPP HTTP calls stay parsed with zod
- [x] Services read the user only through `currentUser()`; the factory tickets (05-08) make it a passed dependency
- [x] Tests at seam 2, with WhisperAPP faked: sign-in stores the user, sign-out clears it, switching users fires the notice once, and the electron-store user survives a restart
- [x] Sessions, the stored user and the dashboard's user sync behave as today
- [x] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [x] No lint rule is silenced with a disable comment, and none is added
- [x] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done

## Comments

- `src/main/auth/auth.ts`: `startAuth({ store, apiBaseUrl, fetch, openBrowser, users, sessions })` restores the stored session (if WhisperAPP still accepts it) and returns `{ currentUser, startSignIn, completeSignIn, signOut, subscribe, unsubscribe }`. `startSignIn` + `completeSignIn` are the two halves of the browser-link sign-in (open the session page; the deep link back). `currentUser()` is a union: `{ kind: 'signedOut' } | { kind: 'signedIn'; profile; sessionUuid }`; `userIdOf(user)` gives the uid or `null`. `type Auth` is derived from `startAuth`. The WhisperAPP calls stay zod-parsed inside the module; the profile and quota read (`user-by-session`) is only in sign-in and restore, where it refreshes the stored user. electron-store keys are unchanged (`auth-session`: `sessionUuid`, `userProfile`).
- `src/main/auth/userState.ts`: `toUserState(user)`, the `get-current-user` / `user-state-changed` shape the windows show (unchanged). `shared/ipc.ts` types those channels from `UserState` and `Auth['startSignIn']`.
- The broadcast is in `index.ts` (`broadcastUserState`, subscribed to the notice, through `windows`), with the sign-out localStorage clear and reload as before. `featureBridge.initialize({ auth })` takes the auth for its three auth channels. The web stack's `currentUserId` / `currentCloudUser` read `auth.currentUser()`. `authService.ts` is deleted.
- Stop-gap for tickets 05-08: `src/main/auth/liveAuth.ts` (`startLiveAuth()`, called by `index.ts` after the database opens, and `currentUser()`). Services, `llmClient` and `sttService` import only `currentUser` from it (the session UUID comes from the signed-in user). The factory tickets pass `currentUser` (or `Pick<Auth, 'currentUser'>`) in and delete the file. Tests replace it with `vi.mock('.../auth/liveAuth', () => ({ currentUser: ... }))`.
- Behaviour changes: (1) the notice fires when the signed-in uid changes, so switching accounts (signing in as B while A is signed in) now sends `user-state-changed` once; before, the broadcast was skipped because `isLoggedIn` did not change, so the header kept A until a reload. Signing in again as the same user still sends nothing, as before. (2) WhisperAPP's error answers (`{ success: false, error }`, no `data`) now parse, so a refused sign-in throws WhisperAPP's message (for example `Session not found`) instead of a zod dump; the `auth-failed` event carries that message. (3) A deep link that arrives before auth has started is kept and processed after startup. (4) The dead "auth service not ready" check in `listenService.initializeNewSession` is gone.
- Tests: `tests/unit/auth/auth.test.ts` (11) runs `auth` on the real electron-store in a temp folder (`vi.importActual`), the real user and session repositories on `:memory:`, and `tests/support/fakeWhisperApp.ts` (WhisperAPP's auth routes behind a `fetch`). It covers sign-in storing the user, the deep-link display name, refused and malformed answers, a failed start, the stored user surviving a restart, a restart with an expired session, sign-out clearing the user and ending open sessions, switching users firing the notice once, no notice for the same user, and unsubscribe. `bridges.test` builds a real signed-out `auth`. The two finalize tests in crash-recovery now fake `llmClient` (they relied on it failing for want of a session UUID).
- Results: `pnpm type-check` passes; `pnpm test`: 37 files, 415 tests pass (was 36 / 404: +11 auth). `pnpm lint` not run: no ESLint config until the oxlint effort. No disable comment added. Electron suite not run (ticket 14 runs it).

