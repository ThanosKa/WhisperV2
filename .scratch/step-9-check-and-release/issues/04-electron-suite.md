# 04: Agent: the Electron suite, once, dev and packaged

**What to build:** The final desktop code is proven to open, Ask, Listen against the fake server, and draw every window the same as before, both from source and as a packaged app. Follows [the spec](../spec.md), "The Electron suite (agent, once)", and [the checklist](../../whisper-cleanup/step-9-checklist.md), step 6.

**Blocked by:** 01 (pre-checks). The suite runs offline against the local fake server, so it does not wait for WhisperAPP.

**Status:** deferred (owner, 2026-12-01: no release now; more refactoring comes first, so these wait until a release is due)

**Model:** Sonnet (run `/model sonnet` before `/implement`). Opus only to debug a failure whose cause is unknown.

- [ ] The owner is warned first that windows will open and take focus, and says go
- [ ] `pnpm test:e2e` passes in dev: 20 tests (4 smoke, 9 screenshots, 7 fake-server)
- [ ] `pnpm run package:e2e`, then the suite with `WHISPER_E2E_APP=packaged`, passes the same 20
- [ ] A failing test is rerun alone once. If it fails again: a fake-server or test failure (expected first in `fake-server.spec.ts`, which has never run) is fixed in the test code; an app failure is fixed in the app, each fix its own `feat/step-9-*` pull request into `dev`
- [ ] After a fix only the failing tests rerun, plus the whole packaged suite once more if the fix touched app code
- [ ] No screenshot is re-baselined without the owner seeing the before and after
- [ ] Any fix pull request passes lint, format, typecheck and unit tests; no lint rule added, disabled or weakened
