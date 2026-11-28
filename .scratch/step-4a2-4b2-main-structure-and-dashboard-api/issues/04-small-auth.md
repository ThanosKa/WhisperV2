# 04: `auth` with four jobs

**What to build:** `auth` does four jobs: who is signed in, sign-in from the browser link, sign-out, and a notice when the user changes. Everything else moves out. Sign-in, sign-out and switching accounts work as today. Follows [the spec](../spec.md), "Repositories and auth".

**Blocked by:** 03

**Status:** open

**Label:** ready-for-agent

**Model:** Opus (run `/model opus` before `/implement`). Sign-in flows, and a mistake here shows only in the end-of-spec run.

- [ ] `auth` exposes `currentUser()`, sign-in from the browser link, sign-out, and subscribe and unsubscribe to user changes. Nothing else
- [ ] Broadcasting the user state to windows moves to the startup file, through `windows`
- [ ] The profile and quota reads move to the feature that shows them, or into sign-in where they only refresh the stored user
- [ ] The WhisperAPP HTTP calls stay parsed with zod
- [ ] Services read the user only through `currentUser()`; the factory tickets (05-08) make it a passed dependency
- [ ] Tests at seam 2, with WhisperAPP faked: sign-in stores the user, sign-out clears it, switching users fires the notice once, and the electron-store user survives a restart
- [ ] Sessions, the stored user and the dashboard's user sync behave as today
- [ ] `pnpm type-check`, `pnpm lint` and `pnpm test` pass (`pnpm lint` as the oxlint effort has set it up by then). The test counts are recorded in this ticket's comments
- [ ] No lint rule is silenced with a disable comment, and none is added
- [ ] Work on its own branch from `step-4a2-4b2`; the integration branch tip is merged in and `pnpm install` re-run before it reports done
