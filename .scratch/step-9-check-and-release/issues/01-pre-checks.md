# 01: Agent pre-checks on both `dev` branches

**What to build:** Before the owner touches anything live, both repos are proven green once more on `dev`, the release path is proven to match its doc, and the owner knows which release secrets are missing. Follows [the spec](../spec.md), "Before the owner acts (agent)".

**Blocked by:** None (can start immediately)

**Status:** done

**Model:** Sonnet (run `/model sonnet` before `/implement`).

- [x] WhisperV2 `dev`: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm run build:all` pass
- [x] WhisperAPP `dev`: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, and `pnpm build` with dummy Clerk keys pass
- [x] `build.yml`, `release-mac.js`, the feed-floor script and `electron-builder.yml` are read against `docs/agents/release.md`; every mismatch is fixed in code or in the doc, in a `feat/step-9-*` pull request into WhisperV2 `dev`
- [x] The six release secrets (`RELEASE_TOKEN`, `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) are listed by name with `gh secret list`; missing ones are reported to the owner. Values are never read
- [x] A failure stops the run: report it to the owner, do not start ticket 02 or 04
- [x] The Electron suite is not run here

## Result

- WhisperV2 `dev`: lint, format:check, typecheck, test (791 tests), build:all pass. WhisperAPP `dev`: lint, format:check, typecheck, test, build (dummy Clerk keys) pass. Electron suite not run.
- Release path read against `docs/agents/release.md`: no code mismatch. One doc gap fixed: the doc now says the six secrets live in `ThanosKa/WhisperV2`.
- Secrets in `ThanosKa/WhisperV2`: all six exist (names only). `ThanosKa/whisper-desktop` has none, which is expected.
