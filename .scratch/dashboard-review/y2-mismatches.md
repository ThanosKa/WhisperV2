# Y2: where the fake `answerApi` differs from the real Hono app

Fake: `whisper_web/__tests__/support/fixture.ts:365-494` (with `page()` at :330-352), served by MSW in `__tests__/support/desktop.ts:82-95`.
Real: `src/main/webStack/routes/{auth,user,conversations,presets}.ts`, `desktop-data.ts`, `inputs.ts`, and the repositories they call (`src/main/db/repositories/{session,preset,user}.ts`).
Baseline: `vitest run --project whisper_web --project main tests/unit/webStack whisper_web` passed, 14 files and 128 tests (measured, worktree 05a7d15).

The review claims 7 mismatches. 6 hold. 1 (`limit=abc`) is wrong. There are 11 more.

## The review's 7

| # | Review claim | Verdict | Request | Fake answers | Real answers |
|---|---|---|---|---|---|
| R1 | Missing preset | confirmed | `PUT /api/presets/nope` `{"title":"x"}` | 200 `{"message":"Preset updated successfully"}`, nothing changes (fixture.ts:422-430) | 500 `{"error":"Failed to update preset"}`: `preset.update` throws "Preset not found" (preset.ts:115-117), caught by answerOrFail (presets.ts:67) |
| R2 | Renaming a foreign session | confirmed | `PUT /api/conversations/<id of another uid>` `{"title":"x"}` | 200 `{"changes":1}`, and the title **is** changed (fixture.ts:477-482, no uid check) | 200 `{"success":false,"error":"Unauthorized"}`, title unchanged (conversations.ts:163-165) |
| R3 | Details after delete | confirmed | `DELETE /api/conversations/m1` then `GET /api/conversations/m1` | 200 with the old details: DELETE drops `state.sessions` only, not `state.details` (fixture.ts:485, :463) | 404 `{"error":"Session not found"}`: `deleteWithRelatedData` removes the row (session.ts:93-103) |
| R4 | Search | confirmed | `GET /api/conversations/search/page?q=plan&scope=all` | every session, `q` ignored for any scope other than `title` (fixture.ts:454-456) | sessions whose title or meeting summary contains "plan" (conversations.ts:264-276) |
| R5 | Stats | confirmed | `GET /api/conversations/stats` with details holding 3 user messages and `userQuestionCount: 0` | `totalQuestions: 0`: it reads the separate `state.userQuestionCount` (fixture.ts:446) | `totalQuestions: 3`: counts `role === "user"` ai_messages of each own session (conversations.ts:215-221) |
| R6 | Null date | confirmed | `GET /api/conversations/stats` with a listen session `started_at: null, ended_at: 1700000000` | adds `1700000000 - 0` seconds (`started_at ?? 0`, fixture.ts:441) | adds 0: rows with a falsy `started_at` are skipped (conversations.ts:210-212). `started_at` is nullable in `SessionRowSchema` (session.ts:15) |
| R7 | `limit=abc` | **dropped** | `GET /api/conversations/meetings?limit=abc` | `{"items":[],"nextOffset":0,"total":N}` | same. Fake: `Math.max(1, NaN)` is NaN and `slice(0, NaN)` is empty. Real: `whenNotANumber: 0` (inputs.ts:31-35). I ran both formulas in node for `limit=abc`, `limit=abc&offset=1`, `offset=abc`, `0`, `-5`, `1e2`, and they agree on every case. Both share a bug: empty `items` with a non-null `nextOffset` invites an endless load-more. `tests/unit/webStack/inputs.test.ts:54` pins the real behavior |

## Ones the review missed

| # | Mismatch | Request | Fake answers | Real answers |
|---|---|---|---|---|
| M1 | Signed out, every list | `desktop.user = null`, then `GET /api/conversations/meetings` (same for `/questions`, `/search/page`, `/stats`) | the full `state.sessions` page; stats computed from them | `{"items":[],"nextOffset":null,"total":0}`: `getAllByUserId({userId:null})` returns `[]` (session.ts:74-77); stats `{0,0}` |
| M2 | Signed out, details | `desktop.user = null`, then `GET /api/conversations/m1` | 200 details | 404 (desktop-data.ts:35, `!!currentUid` is false) |
| M3 | Owner filter on lists | session with `uid:"other"` in `state.sessions`, then `GET /api/conversations/meetings` | included | excluded: `WHERE uid = ?` (session.ts:80) |
| M4 | Foreign session, details | `GET /api/conversations/<foreign id>` | 200 details (fixture.ts:463, no uid check) | 404 (desktop-data.ts:81-86) |
| M5 | Deleting a foreign session | `DELETE /api/conversations/<foreign id>` | 200 and the session **is** removed (fixture.ts:485) | 200 `{"message":"Session deleted successfully"}`, nothing removed (conversations.ts:189-192) |
| M6 | Renaming a missing session, body | `PUT /api/conversations/nope` `{"title":"x"}` | 200 `{"changes":0}` | 200 `{"success":false,"error":"Unauthorized"}` (ownSession returns null for a missing row) |
| M7 | Order of lists | sessions in `state.sessions` not sorted by `started_at` | array order | `ORDER BY started_at DESC` (session.ts:80) |
| M8 | Search: empty q with title scope | `GET /api/conversations/search/page?q=&scope=title` | every session (`"".includes("")` is true) | `{"items":[],"nextOffset":null,"total":0}` (conversations.ts:293) |
| M9 | Search: summary scope | `GET /api/conversations/search/page?q=plan&scope=summary` | every session, ask sessions included, q ignored | only listen sessions whose summary tldr or text contains "plan" (conversations.ts:278-291) |
| M10 | Search: q and scope normalising | `?q=%20team%20&scope=title`; `?q=team&scope=%20TITLE`; `?q=team&scope=bogus` | q is not trimmed, so " team " misses "team"; " TITLE" and "bogus" are not `title`, so q is ignored and every session comes back | q trimmed and lowercased (conversations.ts:35-38); scope trimmed, lowercased, unknown means `title` (:26-30). `inputs.test.ts:78-95` pins the real side |
| M11 | Presets the user cannot change | `PUT /api/presets/<default preset>` `{"prompt":"new"}`; or `PUT /api/presets/<other user's or any non-default preset while signed out>` | 200, and the fake writes the prompt (fixture.ts:422-426) | 500 `{"error":"Failed to update preset"}`: "Cannot modify prompt for default presets" (preset.ts:121-123) or "Preset not found or permission denied." (preset.ts:176-178) |
| M12 | Preset body types | `PUT /api/presets/preset-1` `{"title":5}` | 200 and `title` becomes the number 5 (`isPresetBody` only checks "is an object", fixture.ts:360-363) | 500 `{"error":"Failed to update preset"}` from the zod hook (presets.ts:43-46) |
| M13 | Presets, signed out or another user | `desktop.user = null`, `GET /api/presets` | the whole `state.presets` | default presets plus `default_user` overrides only, sorted `is_default DESC, title ASC` (preset.ts:42-48) |
| M14 | "Plain browser" mode | `desktop.mode = "web"`, then any route but `/api/auth/status` | still answered with data (only auth/status checks `mode`, fixture.ts:380) | outside the desktop the only host is `next dev`, which has no `/api`: every call is 404 |
| M15 | Signed in, no local user row, cloud has no plan | `GET /api/user/profile` | not representable: `state.user` is the one source | 404, and auth/status 500: `mergeCloudPlan` returns the missing row (user.ts:41) |
| M16 | Server errors | any repository throw | the fake never answers 500 except preset PUT and auth/status | 500 per route (`answerOrFail` fail bodies, `ipcError: true` on profile) or onError's `{"error":"Internal Server Error"}` |
| M17 | Clock and trailing slash (low) | active meeting in stats; `GET /api/presets/` | `now` is `NOW`, fixed when the module loaded; trailing slashes stripped (fixture.ts:375) | `nowSeconds()` per request; Hono is strict, so `/api/presets/` falls through to static and 404s |

Not a mismatch, checked: a malformed session id. `SessionIdSchema` is `z.string().brand()` (shared/session-id.ts:3), so any string passes on both sides.
Routes the fake leaves unanswered on purpose (an MSW "no handler" failure): `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/search`, and `PUT|DELETE /api/user/profile`, `POST /api/user/find-or-create`, `GET /api/user/batch`. These are the 7 routes Y3 deletes.

## Notes for whoever builds Y2

- Point MSW at `app.fetch` from the real `createWebApp`. That closes R1-R6 and M1-M16 by construction. Only M17 (the clock) needs an injected `now`.
- Alias risk: whisper_web maps `@/*` to `["./*", "../src/*"]` (whisper_web/tsconfig.json). The src files resolve `@/main/...` only through the fallback. Prototype one import of `@desktop/main/webStack/web-app` as a value in the jsdom project before you plan around it. Today it is imported as a type only.
- "Nobody uses the screenshot dataset" is half true. The script that used it, `dashboard-screenshots.mjs`, was deleted in 05a7d15 (verified in the diff). But `fixtureState()` still feeds `__tests__/fixture.test.ts` and two tests in `__tests__/lib/api.test.ts:57-80`. `whisper_web/CLAUDE.md` (the Tests section) documents it. Rewrite or delete those in the same change.
- Writes skip `DesktopData` (confirmed): `conversations.ts:142,167,190`, `presets.ts:55`, `user.ts:49,111,130` call `repositories.*` directly.
