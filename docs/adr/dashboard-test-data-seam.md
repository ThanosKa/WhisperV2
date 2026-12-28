# Dashboard tests run the real app over a data seam

Status: proposed

The dashboard's web tests answered /api/* with answerApi, a hand-written copy of the routes. It drifted: it got 7 answers wrong (a missing preset, renaming another user's session, details after a delete, search, stats, a meeting with no start) and 17 more that nothing checked.

createDashboardApp now takes a DashboardData: every read and write the routes make (profile, sessions, question count, meeting summaries, session details, presets, rename, delete, preset update). The desktop passes createCurrentUserData over SQLite. Tests pass createMemoryDashboardData over a plain object (tests/support). One contract test, tests/unit/dashboard/routes.test.ts, runs every route case on both, so the fake cannot drift without a failing test. whisper_web's MSW handler forwards /api/* to app.fetch of that real app.

Consequences: a new route rule is written once in each adapter and once in the contract. whisper_web test files may import tests/support/memory-dashboard-data and dashboard-app through @desktop-tests and @desktop. Rules that only SQLite has (cloud plan, per-user append text) stay SQLite-only cases.
