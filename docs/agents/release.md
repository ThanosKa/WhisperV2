# Releasing Whisper

Read this before you build, package or publish. Never trigger a release yourself: a release is the owner's call (step 9 of the cleanup), and a merge into `main` that changes the version is one.

To release, bump the version in `package.json`; the merge into `main` publishes it.

## Pipeline

1. **Build** (`pnpm run build:all`): `build:web` builds the dashboard (`whisper_web`, Next.js) to `whisper_web/out/`; `build:app` runs electron-vite into `out/` (main, preload, renderer). `electron-builder.yml` packs `out/`, `src/renderer/assets/` and, as `extraResources`, `whisper_web/out`. `out/`, `dist/` and `whisper_web/out/` are gitignored.
2. **Package** (electron-builder, config in `electron-builder.yml`): artifacts go to `dist/`.
   - macOS: universal `dmg` and `zip`, hardened runtime, `entitlements.plist`, identity `Thanos Kazakis (GJ3U78VY54)`.
   - Windows: NSIS, x64. Linux: AppImage, deb, rpm, x64 and arm64. Neither is signed or notarized.
3. **Sign** (macOS): electron-builder signs with the certificate in `CSC_LINK` / `CSC_KEY_PASSWORD`.
4. **Notarize** (macOS): `afterSign: notarize.js` notarizes only the final universal `.app`. It skips quietly, and the build still succeeds, when the app is a per-architecture temp build or when `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` or `APPLE_TEAM_ID` is missing. An unnotarized macOS release therefore shows up only in the build log (`Skipping notarization`).
5. **Feed floor** (macOS): `scripts/add-mac-feed-minimum-system-version.js` adds `minimumSystemVersion` to `dist/latest-mac.yml`.
6. **Publish**: `scripts/release-mac.js` uploads `latest-mac.yml`, the `dmg`, the `-mac.zip` and their blockmaps to the GitHub release. It fails when any of the five kinds is missing. Windows and Linux upload through `electron-builder --publish always`.

Local scripts: `pnpm run dist:mac` (steps 1-5, `--publish never`), `pnpm run release:mac` (`dist:mac`, then step 6; needs `GH_TOKEN`), `dist:win`, `dist:linux`, `dist:all`. `pnpm run build` and `pnpm run package` do not touch the feed.

## The macOS floor

`mac.minimumSystemVersion` in `electron-builder.yml` is `"13.0"` (Electron 44 and later need macOS 13). It lands in two places:

- `Info.plist` as `LSMinimumSystemVersion`, written by electron-builder: `13.0`.
- The update feed as `minimumSystemVersion`, a Darwin version, written by the feed script: **`22.0.0`**. The script maps a macOS major to Darwin (11 to 20, 12 to 21, 13 to 22, 14 to 23, 15 to 24, 26 to 25) and throws on any other major.

The feed's minimum must stay `22.0.0`. Without it an older Mac is offered an update it cannot run. When you raise the floor, change the YAML value and add the new major to the script's map; the feed follows from the YAML.

## CI

- `.github/workflows/build.yml` ("Build and Release") never runs on pull requests. On a **push to `main`**, a first job compares `version` in `package.json` with the previous commit. Only when it changed does it build and publish a release, on `macos-latest`, `windows-latest` and `ubuntu-latest` in parallel. macOS runs `pnpm run release:mac`; Windows and Linux run `pnpm run build:all && pnpm exec electron-builder --<os> --publish always`.
- Secrets: `RELEASE_TOKEN` (as `GH_TOKEN`), `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`, `ERROR_REPORTS_DSN` (see Error reports). They are repository secrets of `ThanosKa/WhisperV2`, where the workflow runs, not of `ThanosKa/whisper-desktop`, which only receives the releases.
- `.github/workflows/ci.yml` ("CI", on Linux machines) runs on pull requests only. Into `dev`: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`. Into `main`: `pnpm check`, `pnpm test:integration`, `pnpm run package` (the packed app; the Linux installers are built only by `build.yml`, on a release). It never runs on a push and never runs the Electron suite.
- Node comes from `.nvmrc`; pnpm from `packageManager` in `package.json`.

## Error reports

A release build sends error reports only if it was built with the DSN of the Better Stack Errors app "Whisper Desktop" (personal team; the app's Ingest tab, `https://<token>@<host>/<app id>`). electron-vite bakes `MAIN_VITE_ERROR_REPORTS_DSN` into `out/main/` at build time; `build.yml` passes it from the repository secret `ERROR_REPORTS_DSN` to all three builds. A build without it sends nothing and logs `Error reports are off in this build` (`reason: "no-dsn"`) once at start. For a local build, put `MAIN_VITE_ERROR_REPORTS_DSN=...` in `.env` or the shell. `pnpm dev` sends nothing unless `.env` also sets `SEND_ERROR_REPORTS_IN_DEV=true`. Source maps are not uploaded.

## Where releases go

- Target: GitHub repo `ThanosKa/whisper-desktop`, `releaseType: draft`. CI uploads into a **draft** release named for the version in `package.json`; the owner publishes the draft on GitHub. Until then `releases/latest`, which the app's update check and download link use, does not move.
- The version is whatever `package.json` says (root `version`). CI does not bump it. A push to `main` without a bump publishes nothing.
- `pnpm release [major|minor|patch|x.y.z]` (`scripts/auto-release.js`) needs a clean working tree. It bumps `package.json` and `whisper_web/package.json`, commits `Release vX.Y.Z`, tags `vX.Y.Z`, then runs `git push` and pushes the tag. Run it on a branch, then open the pull request into `dev`; the merge into `main` starts the release above. It bumps and stages a `package-lock.json` only if one exists; this repo uses `pnpm-lock.yaml`, which holds no version, so the two `package.json` files are all it stages.

## Picking the version

The version has three numbers, major.minor.patch.

- **Patch** (2.0.1): fixes only.
- **Minor** (2.1.0): something new, and what people already use works as before.
- **Major** (3.0.0): people must relearn or lose something, or the plans change.

Never reuse a number that was published, and never replace the files of a published release: installed apps have already seen that version.

## Order for a real release

1. If the app needs new server behavior, the site goes live first. The runbook is `docs/credits-launch.md` in the WhisperAPP repo.
2. Bump `version` in `package.json` and `whisper_web/package.json` on the branch that goes into `main`.
3. The owner runs `pnpm test:e2e` on a Mac (it takes over the screen). When a window changed on purpose, `pnpm test:e2e --update-snapshots` first, and the new pictures are committed.
4. Merge into `main` only when the owner says so; the merge starts the release build when the version changed.
5. Watch both workflows. Check the macOS log for `Successfully notarized Whisper`.
6. Open the draft on GitHub and confirm `latest-mac.yml` contains `minimumSystemVersion: 22.0.0` and the dmg, zip and blockmaps are present.
7. Write the release notes in the draft: what is new, what is fixed and what the user must do, in plain words. No user, revenue or sign-up numbers.
8. The owner installs the draft's dmg over the last public version on a real Mac, then checks that it opens with no security warning, and that sign-in, old chats, one Ask and one Listen work.
9. The owner publishes the draft. From then on the site's download page and the in-app update offer it.
10. Check that `releases/latest` shows the new version and that an installed older copy is offered the update.

## When a published release is bad

Ship a fix with a higher number, because the app does not go back to a lower version. To stop new downloads while the fix builds, the owner marks the last good release as "latest" on GitHub. People who already updated stay on the bad version until the fix is out.

To reach only some people first, add `stagingPercentage: 10` to `latest-mac.yml`, `latest.yml` and the two `latest-linux` files in the draft before publishing, then raise it. It limits only the in-app update, not the download page. We have not used it yet.
