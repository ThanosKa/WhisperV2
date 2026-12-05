
# Y1: auth states, page behaviour, requests per load (verifier pass on 05a7d15)

Source: whisper_web/lib/auth.ts, lib/api/{auth,user,user-info,client}.ts, components/layout/{auth-guard,client-layout,sidebar}.tsx, app/page.tsx, app/login/page.tsx, app/settings/page.tsx; server src/main/webStack/routes/{auth,user}.ts, desktop-data.ts, src/main/db/current-user.ts. Request counts are inferred from code, not measured: no test asserts per-page totals, and I could not add one in read-only mode.

## Who mounts an auth check

- `ClientLayout` (client-layout.tsx:30-50) always renders `Sidebar`, which calls `useAuth` (sidebar.tsx:37), on every page including /login. Every page except /login is wrapped in `<AuthGuard requireAuth>` (:37-43).
- `AuthGuard` calls `useAuth` (auth-guard.tsx:52). It renders a spinner instead of the children until loaded. After that it mounts `RedirectIfUnauthorized` (key = uid|mode|requireAuth|redirectTo), which probes `isServedByDesktop()` again (:28).
- Pages with their own check: `useRedirectIfNotAuth` in activity, activity/details, help, download, settings/privacy and settings/billing; `useAuth` in settings and `/` (Home). `/` also runs `RedirectHome`, which probes again (app/page.tsx:20). Personalize has no own check.
- `useAuth` and `useRedirectIfNotAuth` are both `useAuthState` (lib/auth.ts:41-94). On mount: `readStoredAuth`. Desktop: `GET /api/auth/status` (any status but 404 means desktop), then `GET /api/user/profile`. Browser: localStorage `whisper_user`.

## Requests per page load, desktop signed in (client navigation keeps Sidebar and AuthGuard mounted)

| Page (first load) | auth/status | user/profile | Total auth calls | Data calls |
|---|---|---|---|---|
| /personalize | sidebar 1 + guard 1 + guard probe 1 = 3 | sidebar 1 + guard 1 = 2 | 5 | presets |
| /activity, /activity/details, /help, /download, /settings/privacy, /settings/billing | 3 + page 1 = 4 | 2 + page 1 = 3 | 7 | activity: meetings + questions + stats **twice**, because `key={uid}` remounts ActivityContent null to uid (activity/page.tsx:28, Σ3) |
| /settings | 4 | 3 | 7 | none |
| / (Home) | 3 + Home 1 + RedirectHome 1 = 5 | 2 + Home 1 = 3 | 8, then router.push to /personalize | |
| /login | sidebar 1 + login page 1 = 2 | sidebar 1 + auto-sync 1 = 2 | 4 | |

Each desktop `readStoredAuth` with a user also writes `whisper_user` with skipEvents (lib/auth.ts:26), so it sends no event. The `X-User-ID` header on every call is read from that same localStorage (client.ts:7-10).

## States and what each page does

| State | How it is detected | useAuth result | AuthGuard | Pages with useRedirectIfNotAuth | /settings | / (Home) | /login | Sidebar |
|---|---|---|---|---|---|---|---|---|
| A. Desktop, signed in | status 200, profile 200 | user, mode "webapp" | renders children; the probe finds a user, so nothing happens | render | renders; the "Local mode" badge branch is dead because mode is always "webapp" when user exists (settings/page.tsx:36,66) | push /personalize | auto-sync: stores whisper_user, dispatches userInfoChanged (login:35-36), push /settings after 1s | name + initial, click goes to /settings |
| B. Desktop, signed out | status 500 "Default user not initialized" (auth.ts:23-25, Σ11); profile 404 so getUserProfile throws | null, then `setUserInfo(null)` **with** the event (lib/auth.ts:61) | probe sees desktop and no user, push /login; children render behind it meanwhile | push /login | `router.push` in render (settings:31-33, Σ12) | push /login | auto-sync fails: "Desktop app user not found..." | signed-out look, click goes to /login |
| C. Browser, no whisper_user | status 404 | null + event | probe sees browser and no user, push /login | push /login | push in render | push /personalize, then the guard pushes /login | "Sign in with Account" goes to `process.env.API_BASE_URL \|\| http://localhost:3000` + /auth/sign-in?mode=electron (login:143-148, Σ9: the env var is empty in a static export) | signed out |
| D. Browser, valid whisper_user (uid not default_user) | status 404, localStorage parses (user-info.ts:3-8) | that user, "webapp" | renders | render, but every data call 404s (the only non-desktop host is `next dev`, which has no /api) | renders the stored user (pinned by settings-page.test.tsx:47-60) | push /personalize | browser branch as in C | user shown |
| E. Browser, whisper_user with uid "default_user" | lib/auth.ts:32 | null + event, and it removes the key | as C | as C | as C | as C | as C | as C |

The signed-out event loop (Σ8) is real. In state B or C every `useAuthState` instance calls `setUserInfo(null)`, which dispatches `userInfoChanged` (user-info.ts:45-48). Every instance, the dispatcher included, re-runs `checkStoredAuth` unless its own last run was under 100 ms ago (lib/auth.ts:75-82). `lastSyncTimeRef` starts at 0, so the first event always passes. If the status + profile round trip takes 100 ms or more, the cycle never stops. Three instances (sidebar, guard, page) multiply it. auth.test.ts:14-26 pins only the throttle.

main also clears whisper_user by injected JS and reloads windows on sign-out (src/main/auth/auth-ipc.ts:64-108). That is an src/main caller of the localStorage contract (the other session's area).

## The default_user claim

- Confirmed: the server never returns `default_user` as the current user. `currentUserId` is `userIdOf(auth.currentUser())` (start-dashboard.ts:42), and `userIdOf` gives `profile.uid` only when `kind === "signedIn"`, else null (db/current-user.ts:27-28). The signed-in uid comes from the cloud profile (auth.ts:96-120, 170-181). `userProfile()` returns null on a null id (desktop-data.ts:99-103), so status answers 500 and profile 404.
- One caveat: `presets()` falls back to `DEFAULT_USER_ID` when signed out (preset.ts:40), so default_user still exists server-side for presets. It never reaches the client as an identity.
- Of the 4 dashboard checks, 3 are dead: auth-guard.tsx:30, app/page.tsx:23 and sidebar.tsx:42 only ever see a user from `useAuth`, and that user is either the server profile or a localStorage user that already passed lib/auth.ts:32. lib/auth.ts:32 runs only in browser mode (state E), and nothing in today's code writes default_user to localStorage: login and lib/auth write only server profiles. So it is dead in practice. Remove it with the browser branch, not by itself.
- whisper_web/CLAUDE.md:23 is wrong in its second sentence ("default_user is the signed-out desktop user"): signed-out desktop has no user at all.

## Implementer notes

- Browser mode (C, D, E) has no working data path. CLAUDE.md:7 says the dashboard "is not a deployed site", and outside the desktop every `/api` call 404s. Decide whether to keep it before designing a three-state provider. Keeping it means a 4th state, "not desktop".
- After Y4 removes X-User-ID, the desktop writes of whisper_user (lib/auth.ts:26, login:35) have no reader left except the browser branch.
- Tests to rewrite: __tests__/lib/auth.test.ts, settings-page.test.tsx (3 auth cases), login-page.test.tsx, sidebar.test.tsx:69,118, activity-page.test.tsx:68, activity-details-page.test.tsx:252.
