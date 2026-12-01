# Releasing Whisper

Read this before you build, package or publish. Never trigger a release yourself: a release is the owner's call (step 9 of the cleanup), and a push to `main` is one.

## Pipeline

1. **Build** (`pnpm run build:all`): `build:web` builds the dashboard (`whisper_web`, Next.js) to `whisper_web/out/`; `build:app` runs electron-vite into `out/` (main, preload, renderer). `electron-builder.yml` packs `out/`, `src/renderer/assets/` and, as `extraResources`, `whisper_web/out`. `out/`, `dist/` and `whisper_web/out/` are gitignored.
2. **Package** (electron-builder, config in `electron-builder.yml`): artifacts go to `dist/`.
   - macOS: universal `dmg` and `zip`, hardened runtime, `entitlements.plist`, identity `Thanos Kazakis (GJ3U78VY54)`.
   - Windows: NSIS, x64. Linux: AppImage, deb, rpm, x64 and arm64. Neither is signed or notarized.
3. **Sign** (macOS): electron-builder signs with the certificate in `CSC_LINK` / `CSC_KEY_PASSWORD`.
4. **Notarize** (macOS): `afterSign: notarize.js` (`build/after-sign.js` re-exports it) notarizes only the final universal `.app`. It skips quietly, and the build still succeeds, when the app is a per-architecture temp build or when `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` or `APPLE_TEAM_ID` is missing. An unnotarized macOS release therefore shows up only in the build log (`Skipping notarization`).
5. **Feed floor** (macOS): `scripts/add-mac-feed-minimum-system-version.js` adds `minimumSystemVersion` to `dist/latest-mac.yml`.
6. **Publish**: `scripts/release-mac.js` uploads `latest-mac.yml`, the `dmg`, the `-mac.zip` and their blockmaps to the GitHub release. It fails when any of the five kinds is missing. Windows and Linux upload through `electron-builder --publish always`.

Local scripts: `pnpm run dist:mac` (steps 1-5, `--publish never`), `pnpm run release:mac` (`dist:mac`, then step 6; needs `GH_TOKEN`), `dist:win`, `dist:linux`, `dist:all`. `pnpm run build` and `pnpm run package` do not touch the feed.

## The macOS floor

`mac.minimumSystemVersion` in `electron-builder.yml` is `"13.0"` (Electron 44 and later need macOS 13). It lands in two places:

- `Info.plist` as `LSMinimumSystemVersion`, written by electron-builder: `13.0`.
- The update feed as `minimumSystemVersion`, a Darwin version, written by the feed script: **`22.0.0`**. The script maps a macOS major to Darwin (11 to 20, 12 to 21, 13 to 22, 14 to 23, 15 to 24, 26 to 25) and throws on any other major.

The feed's minimum must stay `22.0.0`. Without it an older Mac is offered an update it cannot run. When you raise the floor, change the YAML value and add the new major to the script's map; the feed follows from the YAML.

## CI

- `.github/workflows/build.yml` ("Build and Release") runs on every **push to `main`**, which builds and publishes a release; pull requests into `main` run the same build and publish too. It runs `macos-latest`, `windows-latest` and `ubuntu-latest` in parallel. macOS runs `pnpm run release:mac`; Windows and Linux run `pnpm run build:all && pnpm exec electron-builder --<os> --publish always`.
- Secrets: `RELEASE_TOKEN` (as `GH_TOKEN`), `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. They are repository secrets of `ThanosKa/WhisperV2`, where the workflow runs, not of `ThanosKa/whisper-desktop`, which only receives the releases.
- `.github/workflows/ci.yml` ("Tests", `macos-latest`) runs on push to `main` and on pull requests into `dev` and `main`: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`. It never runs the Electron suite.
- Node comes from `.nvmrc`; pnpm from `packageManager` in `package.json`.

## Where releases go

- Target: GitHub repo `ThanosKa/whisper-desktop`, `releaseType: draft`. CI uploads into a **draft** release named for the version in `package.json`; the owner publishes the draft on GitHub. Until then `releases/latest`, which the app's update check and download link use, does not move.
- The version is whatever `package.json` says (root `version`). CI does not bump it. Pushing to `main` without a bump uploads into the existing draft of the same version.
- `pnpm release [major|minor|patch|x.y.z]` (`scripts/auto-release.js`) needs a clean working tree. It bumps `package.json` and `whisper_web/package.json`, commits `Release vX.Y.Z`, tags `vX.Y.Z`, then runs `git push` and pushes the tag. Pushing from `main` starts the release above. It only touches `package-lock.json` files if they exist, and this repo uses `pnpm-lock.yaml`.

## Order for a real release

1. Merge `dev` into `main` only when the owner says so; the push starts the CI build.
2. Watch both workflows. Check the macOS log for `Successfully notarized Whisper`.
3. Open the draft on GitHub and confirm `latest-mac.yml` contains `minimumSystemVersion: 22.0.0` and the dmg, zip and blockmaps are present.
4. The owner publishes the draft.
