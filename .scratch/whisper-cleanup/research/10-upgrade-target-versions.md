# Research: target versions for the upgrade

Ticket: `issues/10-upgrade-target-versions.md`. Input to step 1 of `issues/04-typescript-approach.md` (upgrades + pnpm on today's JS code).
Snapshot: commit `b274bc2` (main). Read-only research; no app code was changed. Line numbers refer to that commit.

**How versions were picked:** the npm registry on 2026-11-23 (`npm view <pkg> dist-tags`), highest stable release, never `beta`/`rc`/`alpha`/`next`/`canary`. Node versions come from https://nodejs.org/dist/index.json and https://github.com/nodejs/Release/blob/main/schedule.json. Electron's bundled Node and Chromium come from https://releases.electronjs.org/releases.json.

**What was run:** Electron 45.4.1 was installed in a scratch folder (outside the repo) to check `require()` of ESM packages, the global `fetch`, and an `electron-rebuild` of `better-sqlite3@9.6`. The `better-sqlite3@13.2.0`, `electron@45.4.1`, `app-builder-lib@26.18.1` and `sharp` tarballs were unpacked and read. Nothing was installed in the repo, and no build or test of the repo was run with the new versions.

---

## 1. Version table

"Touches code" means a breaking change that needs an edit in this repo. Details are in the sections below.

### Runtime and package manager

| Item | Today | Target | Touches code? |
| --- | --- | --- | --- |
| Node (tooling, CI) | unpinned; CI uses 20 | **26.13.1** (Active LTS "Lithium" since 2026-10-28; maintenance from 2027-10-20, EOL 2029-04-30) | CI files, `.nvmrc`, `engines` |
| pnpm | npm 11 | **12.23.0** | new `pnpm-workspace.yaml`, scripts, CI |

Node 20 reached end of life on 2026-04-30 (Node release schedule), and CI still runs it (`.github/workflows/build.yml:24`, `ci.yml:21`). Node 24 (maintenance LTS) is what Electron 45 bundles.

### Electron app (root `package.json`)

| Package | Today | Target | Touches code? |
| --- | --- | --- | --- |
| `electron` | ^30.5.1 (Node 20.16, Chromium 124) | **45.4.1** (Node 24.22.3, Chromium 156) | yes: macOS minimum, Linux Wayland (§3) |
| `better-sqlite3` | ^9.6.0 | **13.2.0** | no API change; delete `.npmrc` lines and the rebuild step (§4) |
| `electron-builder` | ^26.0.12 | **26.18.1** (npm `latest` tag says 26.18.0; 26.18.1 is on the `v26` tag, both stable; 27 is alpha) | config only (§11) |
| `electron-updater` | ^6.6.2 | **6.8.12** (`v26` tag; `latest` tag 6.8.11) | no |
| `electron-store` | ^8.2.0 | **12.0.0** | yes: `.default` on 2 requires + Jest mock (§5) |
| `@electron/notarize` | ^2.5.0 | **3.1.2** | needs Node ≥22.12 in CI; `appBundleId` now ignored (§5) |
| `express` | ^4.18.2 | **5.3.0** | yes: `listen` callback (§8) |
| `cors` | ^2.8.5 | **2.8.6** | no (keep it, see §14) |
| `sharp` | ^0.34.2 | **0.35.5** | no (§7) |
| `dotenv` | ^17.0.0 | **18.0.10** | no |
| `ws` | ^8.18.0 | **8.23.0** | no |
| `@playwright/test`, `playwright` | ^1.49.0 | **1.65.1** | no today (§10) |
| `esbuild` (only `build.js`, until electron-vite) | ^0.25.5 | **0.28.2** | no |
| `prettier` | ^3.6.2 | **3.10.1** | no (one-time reformat diff) |
| `node-fetch` | ^2.7.0 | **delete**: use global `fetch` | yes: 2 requires (§5) |
| `electron-squirrel-startup` | ^1.0.1 | **delete** (dead code) | yes: `src/index.js:10-12` (§5) |
| `jest`, `@jest/globals`, `@types/jest`, `jest-environment-node` | 29 | **delete** with the Vitest move | tests (§12) |
| 11 never-imported packages | | **delete** | no (§14) |

### `whisper_web/package.json`

| Package | Today | Target | Touches code? |
| --- | --- | --- | --- |
| `next` | ^14.2.30 | **16.4.6** | yes: `next.config.mjs`, `lint` script (§9.1) |
| `react`, `react-dom` | ^18 | **19.3.1** | no removed API is used (§9.2) |
| `@types/react`, `@types/react-dom` | ^18 | **19.3.0** | no |
| `tailwindcss` | ^3.3.0 | **4.3.5** + `@tailwindcss/postcss` 4.3.5 | yes: CSS, PostCSS config, renamed classes (§9.3) |
| `tailwindcss-animate` | ^1.0.7 | **replace** with `tw-animate-css` | yes |
| `autoprefixer` | ^10.4.16 | **delete** (Tailwind 4 prefixes itself) | `postcss.config.cjs` |
| `express` | ^4.19.2 | **5.3.0** (same version as root) | yes (§8) |
| `@types/express` | ^4.17.23 | **5.0.6** | no compile break found |
| `eslint` | ^8 | **10.15.0** | yes: flat config replaces `.eslintrc.json` |
| `eslint-config-next` | 14.0.4 | **16.4.6** | yes |
| `typescript` | ^5 | **6.0.3** (not 7.0.2, see §13.4) | yes: `baseUrl`, `moduleResolution`, `types` |
| `@testing-library/react` | ^14.1.2 | **16.3.3** + add `@testing-library/dom` ^10 | yes: new peer |
| `@testing-library/jest-dom` | ^6.1.5 | **8.0.0** (Vitest 5 only; Node ≥22) | yes, with Vitest |
| `lucide-react` | ^0.294.0 | **1.78.0** | no (all icon names still exist) |
| `react-markdown` | ^9.0.3 | **10.1.0** | no |
| `react-syntax-highlighter` | ^15.6.6 | **16.1.2** | no |
| `@playwright/test` | ^1.47.2 | **1.65.1** | no |
| `@types/node` | ^20 | **24.x** (24.19.2), matching the Node inside Electron (§13.6) | no |
| `@headlessui/react`, `framer-motion`, `shadcn-ui`, `axios`, `react-hot-toast` | | **delete**: never imported | no |
| `jest`, `jest-environment-jsdom`, `@types/jest`, `ts-node` | | **delete** with the Vitest move | tests |
| radix, cva, clsx, tailwind-merge, remark-gfm, postcss, user-event, `@types/cors` | | latest minor (same major) | no |

### Tools picked in ticket 04

| Package | Target | Notes |
| --- | --- | --- |
| `electron-vite` | **6.0.0** | peer `vite ^6‖^7‖^8`; Node `^20.19 ‖ >=22.12`. No Electron 45 entry yet (falls back to the Electron 44 build target) |
| `vite` | **8.3.8** | |
| `vitest` | **5.1.1** | Node `^22.12 ‖ ^24 ‖ >=26`; peer `vite ^6.4‖^7‖^8` |
| `eslint` | **10.15.0** (not 9: v9 is end of life since 2026-08-06) | |
| `typescript-eslint` | **8.74.0** | peer `eslint ^8.57‖^9‖^10`, `typescript >=4.8.4 <6.1.0` |
| `typescript` | **6.0.3** | 7.0.2 is `latest`, but typescript-eslint does not support it (§13.4) |
| `zod` | **4.6.7** | |
| `pino` / `pino-pretty` | **10.4.0** / **13.2.0** | |
| `@types/node` (Electron code) | **24.19.2** | matches Electron 45's Node 24 |

---

## 2. Node LTS to pin

- **Target: Node 26.13.1.** It became Active LTS on 2026-10-28, with maintenance from 2027-10-20 and end of life on 2029-04-30. Node 24 has been in maintenance since 2026-10-20 (https://github.com/nodejs/Release/blob/main/schedule.json; https://nodejs.org/dist/index.json shows `v26.13.1`, `lts: "Lithium"`, 2026-11-10).
- **Two Node versions are in play.** Tools (pnpm, Vite, Vitest, electron-builder, Next) run on system Node 26. The app's main process runs on Electron's own Node: 24.22.3 in Electron 45.4.1 (releases.json). That is why `@types/node` for code that runs inside Electron should be 24.x (§13.6).
- Every target tool accepts Node 26: Vitest `>=26.0.0`, electron-vite `>=22.12.0`, ESLint 10 `>=24`, Next 16 `>=20.9.0`, pnpm 11+ `>=22`, better-sqlite3 13 `>=22`, `@electron/notarize` 3 `>=22.12.0` (npm `engines` fields).
- **Corepack is gone.** Node 25.0.0 stopped shipping Corepack ("build: stop distributing Corepack", SEMVER-MAJOR, https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V25.md). So pnpm must be installed another way: locally with Homebrew or `npm i -g pnpm`, in CI with `pnpm/action-setup` (v6.1.1). This machine has pnpm 10.34.6 (Homebrew), which must go to 12.
- **Changes:** add `.nvmrc` with `26`; in root `package.json`, add `"engines": { "node": ">=26.13.1" }` and `"devEngines": { "packageManager": { "name": "pnpm", "version": "^12.23.0" } }`. pnpm 11 added `devEngines.packageManager` support for version ranges (pnpm v11.0.0 release notes). In both workflows, set `node-version: 26`.

---

## 3. Electron 30.5.1 → 45.4.1

Source: https://github.com/electron/electron/blob/main/docs/breaking-changes.md (sections 31.0 to 45.0). Each entry was grepped against `src/`, `tests/` and `notarize.js`.

**Support policy:** "The latest three stable major versions are supported" (https://www.electronjs.org/docs/latest/tutorial/electron-timelines). Today that is 45, 44 and 43 (latest patches 45.4.1, 44.11.5, 43.8.12, all on 2026-11-18). Electron 30 is out of support (its last release was 30.5.1, on 2024-09-12).

### Breaking changes that touch this repo

| Version | Change | Evidence | Required change |
| --- | --- | --- | --- |
| 33 | Native modules must compile as C++20 | `better-sqlite3@9.6` (`package.json:54`). **Verified:** `electron-rebuild -v 45.4.1` on 9.6.0 fails with `"C++20 or later required."` | Upgrade to better-sqlite3 13 (§4) |
| 38, 44 | macOS 11 support removed (38), then macOS 12 (44). **Electron 44+ needs macOS 13 Ventura** | `electron-builder.yml:74` `minimumSystemVersion: '11.0'` | Set `'13.0'`. Users on macOS 11 and 12 lose the app (product decision) |
| 38 | Linux runs as a native Wayland app in Wayland sessions (`ELECTRON_OZONE_PLATFORM_HINT` removed) | Window moves use `setBounds` (`src/window/smoothMovementManager.js:67,139,145,177`, `windowManager.js:87`). Capture uses `desktopCapturer.getSources` (`src/index.js:305-307`, `askService.js:110`) | On Wayland, apps cannot read or set global window positions (`docs/api/base-window.md`). The system picker appears on every `getSources` call (`docs/api/desktop-capturer.md`, Caveats). Either force X11 with `app.commandLine.appendSwitch('ozone-platform', 'x11')` before `ready`, or accept the new behavior. **Not tested** |
| 43 | Frameless windows get rounded corners on Linux by default | `windowManager.js:711`, `:961` (`frame: false, transparent: true`) | Add `roundedCorners: false` if square corners are wanted. Visual only |
| 42 | `electron` no longer downloads its binary in `postinstall`; it downloads on first run of `require('electron')` / `npx electron`, or with `npx install-electron --no` | `electron@45.4.1` has no install script; its `index.js` calls `install.js` when the binary is missing | No code change. With pnpm this means `electron` needs no build approval. In CI, run `pnpm exec install-electron --no` before tests that launch Electron |

### Checked: no change needed

- **Sandboxed preload (45: `Buffer`, `setImmediate`, `require('events'/'timers'/'url')` removed).** `src/preload.js` only uses `require('electron')`, `process.platform` and `process.env`, which are still available (`docs/api/process.md`).
- **Screen capture permission renamed to `display-capture` (45).** The repo has no `setPermissionRequestHandler`; only `setDisplayMediaRequestHandler` (`src/index.js:289`). If a permission handler is added later, it must allow `display-capture`, or Windows loopback and Linux capture break (`listenCapture.js:541`, `:476`).
- **`NSAudioCaptureUsageDescription` on macOS 14.2+ (39).** macOS system audio comes from `SystemAudioDump` (`sttService.js:615-623`), not from Electron's loopback, so no change. Add the key through `mac.extendInfo` only if macOS ever uses `audio: 'loopback'` (`src/index.js:323`).
- **Also checked, not applicable:** `File.path` (32), navigation APIs (32), `execCommand('paste')`, `WebFrameMain`, custom protocols on Windows (33), `console-message` arguments, `setPreloads` (35), utility process, `isVisibleOnAllWorkspaces` (37), `window.open` resizable (39), clipboard in the renderer (40, 44), dialogs defaulting to Downloads (43), ia32/armv7l (44), native `EventEmitter` for `ipcRenderer`, ASAR file descriptors, `safeStorage` (45). Also `globalShortcut`, `shell`, `systemPreferences.getMediaAccessStatus`/`askForMediaAccess`, `setContentProtection`, `setVisibleOnAllWorkspaces`, `setAlwaysOnTop`, `setIgnoreMouseEvents`, `open-url`/`second-instance`, `nativeImage.toJPEG`.
- **Node 20 → 24 APIs.** No use of `url.parse`, `punycode`, `new Buffer`, `util.is*`, `crypto.createCipher`, `fs.rmdir`, `spawn` with `shell: true`, or `process.binding`.

---

## 4. `better-sqlite3` 9.6 → 13.2.0, and whether it builds

- **Why today fails.** 9.6 does not build on Node 26 (ticket 01). It also cannot build for Electron 33+, which requires C++20 (verified above).
- **13.0.0 moved to N-API** (Node's stable native-module interface): "prebuilt binaries should theoretically work across different versions of Node.js and Electron … we've removed the deprecated `prebuild-install` dependency, and now prebuilt binaries are published directly with the `better-sqlite3` code itself" (https://github.com/WiseLibs/better-sqlite3/releases/tag/v13.0.0).
- **Verified in the 13.2.0 tarball:**
  - There is no `install` script, and `gypfile` is `false`.
  - `prebuilds/` holds `darwin-arm64`, `darwin-x64`, `linux-{x64,arm64}`, `linuxmusl-{x64,arm64}` and `win32-{x64,arm64}` `.node` files.
  - `lib/binding.js` picks a binary by `process.platform`/`process.arch`.
  - `binding.gyp` builds nothing (`'type': 'none'`) when a prebuild exists for the host, and compiles from source only when one is missing.
  - The binary needs N-API 10 (`NAPI_VERSION=10`), which both Node 24 (Electron 45) and Node 26 provide. `engines.node` is `>=22`.
- **Effect 1: one binary for both runtimes.** The same `.node` file loads in Electron 45 and in plain Node 26. So Vitest tests can use a real in-memory database without an Electron-specific rebuild. The tooling report's warning about an ABI mismatch (when a native binary is built for a different runtime) only applies to the old 9.x line.
- **Effect 2: nothing needs building at install.** No install script runs, so pnpm needs no `allowBuilds` entry for it. electron-builder's rebuild step is not needed either (§11).
- **Effect 3: universal macOS builds.** Both darwin binaries ship in every install, so the merged universal app has both.
- **API changes 9 → 13.** 10 to 12 only dropped old Node and Electron versions (release notes v10.0.0, v11.0.0, v12.0.0). 13 added `db.explain()` and `stmt.toString()`. `sqliteClient.js` only uses `new Database(path)`, `pragma`, `prepare().all/run`, and `exec` (`sqliteClient.js:1-225`). **No code change.**
- **Delete** `.npmrc` (`better-sqlite3:ignore-scripts=true`, `sharp:ignore-scripts=true`). npm has no per-package `ignore-scripts`. pnpm 11+ only reads auth and registry settings from `.npmrc` (§15), and neither package has an install script any more.
- **Not verified:** the glibc floor of the 13.x Linux prebuilds. 12.12.0 noted that Linux binaries for Electron ≥43 need glibc ≥2.41 (https://github.com/WiseLibs/better-sqlite3/releases/tag/v12.12.0). Check this on the oldest Linux distro you support.

---

## 5. Other main-process dependencies

### electron-store 8 → 12

- 9.0.0: "This package is now pure ESM" (https://github.com/sindresorhus/electron-store/releases/tag/v9.0.0). 12.0.0 needs Electron ≥35 and Node ≥22.
- **`require()` of ESM works in Electron 45 main** (Node 24: require(esm) is no longer experimental since 24.15.0, https://nodejs.org/docs/latest-v24.x/api/modules.html#loading-ecmascript-modules-using-require). It returns the module namespace object. **Verified in Electron 45.4.1:** `new (require('electron-store'))()` throws `TypeError: mod is not a constructor`; `new (require('electron-store').default)(…)` works, and `get`/`set`/`clear` behave as before.
- **Required changes:**
  - `src/features/settings/settingsService.js:2` and `src/features/common/services/authService.js:3` become `require('electron-store').default`.
  - The Jest mock (`tests/setup/jest.setup.js:85-110`) must also expose `.default`.
- **conf 16 (inside electron-store 12):** `get` with a non-string key throws, and an invalid dot-path key throws. Keys like `` `users.${uid}` `` (`settingsService.js:161,178`) are safe only if `uid` never contains `.` or `[` (**not verified**).

### electron-updater 6.6 → 6.8.12

Only minor and patch releases (https://github.com/electron-userland/electron-builder/releases). **No change.**

Existing bug, unrelated to the upgrade: `src/index.js:882` handles `update-downloaded` with the Squirrel argument list, so `releaseName` is `undefined` there.

### @electron/notarize 2.5 → 3.1.2

- 3.0.0 is ESM-only, needs Node ≥22.12, and removes the legacy `altool` strategy (https://github.com/electron/notarize/releases/tag/v3.0.0).
- `notarize.js:1` `const { notarize } = require('@electron/notarize')` still works through require(esm), because `notarize` is a named export (verified on Node 24).
- `appBundleId` (`notarize.js:55`) belonged to the removed legacy strategy and is now ignored. Delete it.
- **Required:** CI on Node ≥22.12.

### node-fetch 2 → delete

- `src/index.js:58` requires it and never calls it.
- `authService.js:2` uses it at lines 24, 43 and 192, with only `method`, `headers`, `.ok`, `.status` and `.json()`.
- **Verified:** the global `fetch` in Electron 45 main sends the same request. The only differences are `User-Agent: node` (instead of `node-fetch/1.0`), plus `accept-language: *` and `sec-fetch-mode: cors`.
- **Change:** delete both requires and the dependency.

### electron-squirrel-startup → delete

It only reacts to `--squirrel-*` arguments, which only a Squirrel.Windows installer passes. This app ships NSIS (`electron-builder.yml` `win.target: nsis`). electron-builder calls Squirrel.Windows "maintained, but deprecated. Please use nsis instead" (https://www.electron.build/docs/squirrel-windows).

**Change:** delete `src/index.js:10-12` and the dependency. Also delete the dead `make` script (`package.json:11`, `electron-forge make`; Forge is not installed).

### dotenv 17 → 18.0.10

18.0.0 adds a CLI and an opt-in fast parser, and moves the "injected env" message from stdout to stderr (https://github.com/motdotla/dotenv/blob/master/CHANGELOG.md). The repo calls `require('dotenv').config()` (`src/index.js:8`, `notarize.js:2`). **No change.**

### ws 8.18 → 8.23

Same major. **No change.**

---

## 6. Breaking changes in the rest of the root tooling (step 1 only)

- **esbuild 0.25 → 0.28.2.** 0.26, 0.27 and 0.28 are marked backwards-incompatible, but the changes are a binary-loader detail, macOS 12+ for the esbuild binary (Go 1.25), and integrity checks on the fallback download (https://github.com/evanw/esbuild/blob/main/CHANGELOG.md, releases v0.26.0, v0.27.0).
  - `build.js` uses `bundle`, `format: esm`, a `.js → jsx` loader, `sourcemap`, `external` and `define`. **No change.**
  - esbuild has a `postinstall` (`node install.js`), so it needs `allowBuilds: { esbuild: true }` under pnpm.
  - `build.js` is replaced by electron-vite in a later step.
- **Prettier 3.6 → 3.10.1.** Formatting changes only. 3.9 drops `import … assert {}` syntax, which is not used. Expect a one-time reformat diff (https://github.com/prettier/prettier/blob/3.10.1/CHANGELOG.md).

---

## 7. `sharp` 0.34 → 0.35.5

- **Breaking changes in 0.35.0:** Node ≥20.9; the `install` script removed (building from source is now opt-in); lossy AVIF tuning; `limitInputChannels`; removed `failOnError`, `paletteBitDepth` and the deprecated `sharpen` properties; `format.jp2k` renamed to `jp2` (https://github.com/lovell/sharp/releases/tag/v0.35.0).
- **Repo use:** `askService.js:73,76` only calls `resize({height})`, `jpeg({quality})`, `toBuffer()` and `metadata()`. **No change.** The `try/require` fallback (`askService.js:25-33`) stays.
- **Packaging.** sharp's install docs ask electron-builder users to `asarUnpack` `**/node_modules/sharp/**/*` and `**/node_modules/@img/**/*` (https://github.com/lovell/sharp/blob/main/docs/src/content/docs/install.md, "electron-builder"). `electron-builder.yml:34-37` already does this.
- **Cross-platform binaries.** sharp's prebuilt binaries are optional dependencies (`@img/sharp-<os>-<cpu>`), so a package manager installs only the current platform's binary.
  - For pnpm, sharp's docs say to use `supportedArchitectures`.
  - The mac target is `arch: universal` (`electron-builder.yml:82-87`), which needs both `darwin-x64` and `darwin-arm64` binaries.
  - **Likely existing bug (not verified):** today's npm install only has the build machine's arch. In a universal build, sharp would then fail to load on the other arch, and the code would silently use its fallback.
  - With pnpm, set `supportedArchitectures.cpu: [x64, arm64]` (§15).

---

## 8. Express 4 → 5.3.0 (root and `whisper_web`)

Source: https://expressjs.com/en/guide/migrating-5.html and the express 5.3.0 source.

- **Production uses the root Express.**
  - The Electron main process does `require('express')` (`src/index.js:57`) and loads `require('../whisper_web/backend_node/dist')` (`src/index.js:784`). The compiled `backend_node` then `require`s `express` and `cors`.
  - `electron-builder.yml:22-26` packages `whisper_web/backend_node/dist` but not `whisper_web/node_modules`. So in the packaged app both resolve to the **root** `express` and `cors`.
  - **Upgrade root and `whisper_web` Express together**, or dev and production run different majors.
- **`app.listen` callback now also receives listen errors.**
  - `src/index.js:833` and `:843` do `listen(port, '127.0.0.1', () => resolve(server))` and then `server.on('error', reject)`. In 5.x the callback is attached with `server.once('error', done)` (`lib/application.js:598-606`), so an `EADDRINUSE` would resolve as success.
  - **Change:** `listen(port, host, err => (err ? reject(err) : resolve(server)))`.
- **`req.body` is `undefined` when nothing was parsed** (it was `{}` in 4).
  - It is passed on unguarded at `backend_node/routes/user.ts:18`, `routes/presets.ts:18`, `routes/conversations.ts:59` and `backend_node/index.ts:51`.
  - The low-risk fix is `req.body ?? {}`. The frontend always sends JSON (`utils/api.ts:236-238`).
- **Checked, not applicable:** path syntax (only literal paths and `/:id`, `/:session_id`; no `*`, `?` or regex); the default `req.query` parser is now "simple" (no nested queries are used); removed methods (`app.del`, `req.param`, `res.json(obj, status)`, `res.send(status)`, `res.sendfile`); the `express.static` dotfiles default; `ParamsDictionary` typing in `@types/express` 5 (still compiles).

---

## 9. `whisper_web`: Next, React, Tailwind

### 9.1 Next 14.2 → 16.4.6

Guides: https://nextjs.org/docs/app/guides/upgrading/version-15 and `/version-16`.

- **The build exits with an error as things stand.** Turbopack is now the default for `next dev` and `next build`. A `webpack` key with no `turbopack` key exits with code 1, and `next.config.mjs:11-20` defines `webpack` on every platform.
  - **Change:** delete the `webpack` function. For the Windows polling it did, use `watchOptions: { pollIntervalMs: 1000 }` (in Next's config schema; read by both Turbopack and webpack), only on `win32`.
- **`swcMinify`** (`next.config.mjs:4`) was removed. It only causes a warning, but delete it.
- **`next lint` was removed** ("Use Biome or ESLint directly"). Change the `lint` script to `eslint .`. The root `web:lint` script calls it. Replace `.eslintrc.json` with `eslint.config.mjs` using `eslint-config-next/core-web-vitals` (https://nextjs.org/docs/app/api-reference/config/eslint).
  - Expect new findings from the React Compiler rules in `eslint-plugin-react-hooks` 7, which `eslint-config-next` 16 enables. Which lines would be flagged was not checked.
- **Minimums:** Node 20.9, TypeScript 5.1, React 19. Browsers: Chrome/Edge/Firefox 111+, Safari 16.4+.
- **Not applicable:**
  - Async `params`/`searchParams`/`cookies`/`headers`: every page is a client component using hooks.
  - `useSearchParams` is already inside `<Suspense>` (`app/activity/details/page.tsx:485`).
  - `next/image` changes: local SVGs only, and `unoptimized: true` is set.
  - Static-export limits; middleware → proxy; caching APIs.
- **Dev output moves to `<distDir>/dev`, which here is `out/dev`.** Electron serves `whisper_web/out` (`src/index.js:787,830`). The production build is unaffected, but check the dev flow.

### 9.2 React 18 → 19.3.1

Guide: https://react.dev/blog/2024/04/25/react-19-upgrade-guide.

- **No removed API is used.** Grep found none of: `propTypes`, `defaultProps`, string refs, `ReactDOM.render`, `react-dom/test-utils`, `react-test-renderer`, `findDOMNode`, `createFactory`, `contextTypes`, the global `JSX` namespace, `useFormState`.
- Every `useRef` already passes an argument. There are no ref callbacks with an implicit return.
- **Optional:** `React.ElementRef` is deprecated (use `ComponentRef`) in `components/ui/{avatar,tabs,select,sheet,dialog}.tsx`.
- `@testing-library/react` 16 needs **`@testing-library/dom` ^10** installed explicitly (https://github.com/testing-library/react-testing-library/releases/tag/v16.0.0). Add it.

### 9.3 Tailwind 3 → 4.3.5

Guide: https://tailwindcss.com/docs/upgrade-guide. Run `npx @tailwindcss/upgrade` on a branch; it rewrites most of the items below.

- **PostCSS.** `postcss.config.cjs` becomes `{ '@tailwindcss/postcss': {} }`. Drop `autoprefixer`.
- **CSS directives.** `app/globals.css:1-3` `@tailwind …` becomes `@import "tailwindcss";`.
- **Config file.** The JS config is no longer auto-detected. Either add `@config "../tailwind.config.ts"`, or move the tokens to `@theme inline` as shadcn does (https://ui.shadcn.com/docs/tailwind-v4).
  - Affected: `tailwind.config.ts:9-52` (`hsl(var(--x))` tokens) and `globals.css:31-80`.
- **Animations.** `tailwindcss-animate` → `tw-animate-css` (shadcn guidance). Its classes are used in `app/activity/details/page.tsx:199` and `components/ui/{dialog,select,sheet,toast}.tsx`.
- **`darkMode: ['class']`.** Keep it as `@custom-variant dark (&:is(.dark *));`.
- **Custom utility.** Delete the `.text-balance` block (`globals.css:24-28`); it is built in now.
- **Renamed scales.** These change how things look if not renamed:
  - `shadow-sm` → `shadow-xs`, and `shadow` → `shadow-sm`.
  - `rounded-sm` → `rounded-xs`, and `rounded` → `rounded-sm`.
  - `outline-none` → `outline-hidden` (24 places).
  - `flex-shrink/grow-*` → `shrink/grow-*` (`app/settings/privacy/page.tsx:35,53`).
- **Changed defaults:**
  - Buttons get `cursor: default`; add the guide's base rule to keep the pointer cursor.
  - Placeholder color changed (`app/personalize/page.tsx:242`).
  - `space-*`/`divide-*` selectors changed (42 uses). These need a visual check.
- **`components.json:7`** points at `tailwind.config.js` (the file is `.ts`). For v4 leave `config` blank (https://ui.shadcn.com/docs/components-json).
- **Browser floor: Safari 16.4, Chrome 111, Firefox 128.** The site is also opened in the user's own browser (`src/window/windowManager.js:663-665`, `shell.openExternal(.../personalize?desktop=true)`). Users on older Safari or Firefox would see broken styles. Next 16's floor is almost the same.

### 9.4 Other `whisper_web` packages

- **`lucide-react` 1.x.** Every imported icon still exists. `HelpCircle` and `Loader2` are now aliases. Brand icons were removed but none are used (https://lucide.dev/guide/react/migration).
- **`react-markdown` 10.** The only break is the removed `className` prop. `components/Markdown.tsx:19` puts `className` on a wrapping `div`, so it is not affected.
- **`react-syntax-highlighter` 16.** Moved to ESM-only `refractor` 5. The imports at `Markdown.tsx:6-7` still exist. `@types/react-syntax-highlighter` is in `dependencies`; move it to `devDependencies`.
- **Unused packages (delete).** Never imported (verified with a script over `app`, `components`, `hooks`, `lib`, `utils`, `backend_node`, `__tests__`, `e2e`): `@headlessui/react`, `framer-motion` (which is now published as `motion`), `shadcn-ui` (deprecated; the CLI is `npx shadcn@latest`), `axios`, `react-hot-toast`.

---

## 10. Playwright 1.49 → 1.65.1

- Electron support is still **experimental** (`require('playwright')._electron`), with "Supported Electron versions: v21+" and no maximum (https://playwright.dev/docs/api/class-electron).
  - Playwright's own repo tests against Electron 42.11.16 (`package.json` at v1.65.1). **Electron 45 is not in its test setup (not verified).**
- **Breaking changes 1.50 → 1.65** (https://playwright.dev/docs/release-notes). None touch `_electron.launch`, `firstWindow` or `close`.
  - Relevant for screenshot tests: since 1.50, `updateSnapshots: 'all'` updates every snapshot; use `'changed'` for the old behavior.
- **Fuse warning.** If fuses are ever added, launch hangs when the `EnableNodeCliInspectArguments` fuse is off.
- **No change today.** `tests/setup/electronHelper.js` launches `src/index.js`. After electron-vite it must launch `out/main/index.js` (or `.` with the updated `main`).

---

## 11. electron-builder 26.0 → 26.18.1

- **Same major; no config key is removed.** electron-builder 27 is still alpha (`27.0.0-alpha.15`), so stay on 26.
- **pnpm fixes since 26.0** (all in 26.x, from GitHub release notes for `electron-builder@26.16.0`–`26.18.1`):
  - pnpm 11 support (#9720).
  - Hoisted-layout nested deps (#9811, #10230).
  - `pnpm list` deduped stubs (#10200 backport #10207, #10323).
  - Windows workspace-root detection (#10189).
  - App named like a dependency (#10282).
  - `@electron/rebuild` 4.2.1 (#10315).
  - **Use ≥26.17.0 with pnpm 11+.**
- **Native rebuild is no longer needed.**
  - All native dependencies now ship N-API prebuilt binaries that do not depend on the Electron version: `better-sqlite3` 13, `sharp` 0.35, and `electron-liquid-glass` (built with `prebuildify --napi`, but unused).
  - **Change:** delete the `postinstall: "electron-builder install-app-deps"` script (`package.json:22`) and set `npmRebuild: false` in `electron-builder.yml`. `npmRebuild` defaults to `true` (app-builder-lib 26.18.1 `scheme.json`).
  - Without that change, the rebuild runs `node-gyp` on better-sqlite3. It compiles nothing, but still needs Python and a C++ toolchain.
  - **Check by launching the packaged app on each OS.**
- **`mac.minimumSystemVersion`** must be `'13.0'` (§3).
- **Unused files.** `afterSign: notarize.js` is the hook in use; `build/after-sign.js` only re-exports it and is referenced nowhere.

---

## 12. Tests: Jest → Vitest 5.1.1

Ticket 04 moves tests to Vitest.

- **Facts that shape when to do it:**
  - "Vitest doesn't support mocking modules imported using `require()`"; `vi.mock` "doesn't work with `require`" (https://vitest.dev/api/vi).
  - The root tests have 31 `jest.mock(` calls in 8 files and 107 `require(` calls in 19 files. The code under test (CommonJS `src/`) loads its dependencies with `require`.
  - **So the root unit tests cannot be ported to `vi.mock` until `src/` uses ESM `import` (step 2).** Keep Jest 29 for the root tests through step 1, or rewrite them to inject dependencies.
- **Vitest 5 breaking changes for a fresh setup** (https://vitest.dev/guide/migration):
  - `clearMocks` is on by default.
  - `vi.mock`/`vi.hoisted` outside the top level throw.
  - Unawaited async assertions fail the test.
  - Fake timers also mock `Temporal`.
  - Config files are not looked up from parent folders.
- **Jest notes** (https://vitest.dev/guide/migration/jest):
  - Globals are off by default.
  - `mockReset` restores the original implementation. This matters because `jest.config.js:13-15` turns on `clearMocks`, `resetMocks` and `restoreMocks`.
  - `__mocks__` folders are not auto-loaded.
- **`whisper_web` tests** are TS/ESM and can move to Vitest in step 1. jest-dom 8 already targets Vitest 5 (`@testing-library/jest-dom/vitest`).

---

## 13. Tools from ticket 04

### 13.1 electron-vite 6.0.0

Docs: https://electron-vite.org.

- **Requirements:** peer `vite ^6‖^7‖^8`; Node `^20.19 ‖ >=22.12`.
- **No Electron 45 entry yet.** Its version table stops at 44, so it targets `node24.18`/`chrome152` for Electron 45 (https://github.com/alex8088/electron-vite/blob/v6.0.0/src/electron.ts#L68-L135). It works, with a slightly older target than needed.
- **Breaking changes:**
  - v5: `externalizeDepsPlugin`/`bytecodePlugin` are replaced by `build.externalizeDeps` (on by default) and `build.bytecode`; no function config inside `main`/`preload`/`renderer`.
  - v6: Vite 8; `rollupOptions`/`rolldownOptions`; simplified resolve config (CHANGELOG v6.0.0).
- **Dependencies:** packages in `dependencies` stay external in main and preload, so `better-sqlite3` and `sharp` need no config. A `devDependency` that the code imports gets bundled (https://electron-vite.org/guide/dependency-handling).
- **Sandboxed preload** must be one bundle: `build.isolatedEntries` plus `externalizeDeps: false` (https://electron-vite.org/guide/dev, "Limitations of Sandboxing").
- **pnpm:** the only official guidance is in troubleshooting: for "Cannot find module" after packaging, hoist dependencies (https://electron-vite.org/guide/troubleshooting#distribution).

### 13.2 Vitest 5.1.1

See §12.

### 13.3 ESLint: 10, not 9

- **v9 is end of life since 2026-08-06** (https://eslint.org/version-support/). The "latest stable" rule gives **10.15.0**.
- **Breaking changes in 10** (https://eslint.org/docs/latest/use/migrate-to-10.0.0):
  - eslintrc removed.
  - Config lookup starts from each file's folder.
  - New `eslint:recommended` rules: `no-unassigned-vars`, `no-useless-assignment`, `preserve-caught-error`.
  - `/* eslint-env */` comments are errors.
  - `eslint.config.ts` needs jiti ≥2.2.
- typescript-eslint 8.74 and eslint-config-next 16.4 both accept ESLint 10.
- The root `lint` script uses the removed `--ext` flag (`package.json:19`), and ESLint is not even installed at the root. So this is a fresh setup.

### 13.4 TypeScript: 6.0.3, not 7.0.2

- **TS 7 has no compiler API yet.** 7.0 is the Go-native compiler and "does not ship with an API. We expect TypeScript 7.1 to ship with a new (and different) API" (https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/).
- **typescript-eslint does not support it.** 8.74.0 peer is `typescript >=4.8.4 <6.1.0` (checked with `npm view`). Its tracking issue https://github.com/typescript-eslint/typescript-eslint/issues/10940 is open, and the work targets TS 7.1.
  - `eslint-config-next` 16 uses typescript-eslint, so `whisper_web` lint is blocked too.
  - `ts-node` (used by `whisper_web/jest.config.ts`) also needs the JS API.
- **Next 16 itself works with TS 7.** It calls the project's `tsc` CLI by default (`experimental.useTypeScriptCli`).
- **Target `typescript@6.0.3`** (newest 6.x; the last JS-based release, "the bridge between 5.9 and 7.0").
  - Optional: add TS 7 as `"@typescript/native": "npm:typescript@^7.0.2"` for a fast `tsc` check (TS 7 blog).
  - Move to 7.x when typescript-eslint supports it.
- **TS 6 changes that touch `whisper_web`** (https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/):
  - `baseUrl` is deprecated (`tsconfig.json:29`). Delete it; `paths` still resolves.
  - `moduleResolution: "node"` is deprecated (`backend_node/tsconfig.json:6`). Use `"bundler"` or `"nodenext"`.
  - `types` defaults to `[]`. Add `"types": ["node", …]`. Without it, Next's whole-project type check fails on test files that use test globals.
  - Deprecations can be silenced for one release with `"ignoreDeprecations": "6.0"`; they become errors in 7.

### 13.5 zod 4.6.7, pino 10.4.0, pino-pretty 13.2.0

- **zod** needs TS ≥5.5 with `strict: true` (https://zod.dev).
- **pino** 10's only break is dropping Node 18 (https://github.com/pinojs/pino/releases/tag/v10.0.0).
- **Bundling pino is the risk.**
  - "It is not possible to bundle Pino without generating additional files" (worker files for transports). The docs list webpack, esbuild and Bun plugins but **no Vite/Rollup plugin** (https://getpino.io/#/docs/bundling).
  - Two ways to avoid it:
    1. Keep `pino` in `dependencies`, so electron-vite leaves it external.
    2. In dev, use `pino-pretty` as a stream (`pino(opts, pretty())`, from the pino-pretty README, https://github.com/pinojs/pino-pretty/blob/v13.2.0/Readme.md) instead of a worker transport.
  - **Not verified:** whether worker-thread transports load from inside `app.asar`.

### 13.6 `@types/node`

- Code that runs inside Electron (the main process, and `whisper_web/backend_node`, which main loads) runs on **Node 24**.
- `electron@45.4.1` itself depends on `@types/node ^24.9.0`.
- Use `@types/node` **24.x** (24.19.2) there, so the types do not offer Node 26 APIs that are missing at runtime.

---

## 14. Unused dependencies to delete

### Root: the 11 never-imported packages

Method: a script searched every `require(`, `import … from`, `import(` and `import '…'` in `src/` (except vendored `src/ui/assets/`), `tests/`, `scripts/`, `build.js`, `notarize.js`, `jest.config.js`, `playwright.config.js`, `electron-builder.yml`, `.github/` and the `package.json` scripts. This matches the list in `research/02-electron-inventory.md` §10.11.

| # | Package | Field | Evidence |
| --- | --- | --- | --- |
| 1 | `@google/genai` | dependencies | no reference |
| 2 | `@google/generative-ai` | dependencies | no reference |
| 3 | `axios` | dependencies | no reference |
| 4 | `jsonwebtoken` | dependencies | no reference |
| 5 | `react-hot-toast` | dependencies | no reference (React is not used by the Electron UI) |
| 6 | `react-markdown` | dependencies | no reference |
| 7 | `remark-gfm` | dependencies | no reference |
| 8 | `validator` | dependencies | no reference |
| 9 | `wait-on` | dependencies | no reference |
| 10 | `electron-liquid-glass` | optionalDependencies | no reference |
| 11 | `electron-reloader` | devDependencies | only in commented-out code (`src/index.js:1-6`) |

**More found in this pass (also safe to delete):**

- `@electron/fuses` (devDependency): no reference; no fuses are flipped anywhere.
- `dmg-license` (optionalDependency): no reference. `dmg-builder@26.18.1` no longer depends on it, and no DMG license file exists in `build/`.
- `@types/jest` and `jest-environment-node`: the repo is JS, and Jest bundles the node environment. They go with the Vitest move anyway.
- `node-fetch` and `electron-squirrel-startup`: imported, but dead (§5).

**Looks unused but must stay:**

- **`cors`** and **`express`.** No `src/` file imports `cors`, but `whisper_web/backend_node/dist`, loaded by `src/index.js:784`, `require`s both from the root `node_modules` in the packaged app (§8).
- **`dotenv`, `electron-store`, `electron-updater`, `better-sqlite3`, `sharp`, `ws`**: all imported.

### `whisper_web`

Delete `@headlessui/react`, `framer-motion`, `shadcn-ui`, `axios`, `react-hot-toast` (§9.4), and `autoprefixer` with Tailwind 4.

---

## 15. npm → pnpm with electron-builder

### Facts

- **pnpm 11 (2026-04-28)** (https://github.com/pnpm/pnpm/releases/tag/v11.0.0; migration guide https://pnpm.io/11.x/migration):
  - **`.npmrc` is for auth and registry only.** Every other setting, including `nodeLinker`, must go in `pnpm-workspace.yaml`.
  - `allowBuilds` replaces `onlyBuiltDependencies`.
  - `strictDepBuilds` is `true`: install fails if a dependency has unreviewed build scripts.
  - `minimumReleaseAge` defaults to 1 day.
  - Node 22+ required.
- **pnpm 12 (2026-08-26)** (https://github.com/pnpm/pnpm/releases/tag/v12.0.0):
  - Unknown keys in `pnpm-workspace.yaml` are reported, and fail the command when the project pins a pnpm version.
  - Canonical lockfiles.
  - `globalShims` can run the Node version a project pins.
- **pnpm's settings docs** (https://github.com/pnpm/pnpm.io/blob/main/docs/settings.md, `settings/node-modules.md`, `settings/build.md`, `settings/dependency-resolution.md`):
  - `nodeLinker` defaults to `isolated`; `hoisted` "creates a flat `node_modules` structure similar to the one created by `npm`" (pnpm FAQ).
  - `supportedArchitectures` installs optional dependencies for other OS/CPU targets.
- **electron-builder** has no pnpm page. Its node-module collector reads pnpm's real on-disk layout and supports both isolated and hoisted. It notes that pnpm 11 ignores `node-linker` in `.npmrc` (`packages/app-builder-lib/src/node-module-collector/pnpmNodeModulesCollector.ts`).
- **Other Electron tools say to hoist:**
  - Electron Forge: "If you are using pnpm, please set `node-linker=hoisted`" (https://www.electronforge.io/, "Packaging requires `node_modules` to be on disk"). The `.npmrc` form it shows is outdated for pnpm 11+.
  - electron-vite's troubleshooting says to hoist on "Cannot find module" after packaging.
- **No undeclared dependencies.** A script checked every bare import in root `src/`, `tests/`, `scripts/` and `whisper_web` against the declared dependencies; none is missing. So pnpm's strict isolated layout would not break imports in our own code.
- **Install scripts in the target tree:**
  - `esbuild` (`node install.js`): allow.
  - `electron-winstaller` (`select-7z-arch.js`): only for the Squirrel target, pulled in through electron-builder's peer `electron-builder-squirrel-windows`. Deny.
  - `electron` 42+, `better-sqlite3` 13 and `sharp` 0.35 have none.
  - Other packages may appear on the first install; `pnpm approve-builds` lists them.

### Recommended setup for step 1

Use one pnpm workspace with `whisper_web` as a package. This gives one lockfile and one install, and it is the standard monorepo layout.

```yaml
# pnpm-workspace.yaml (repo root)
packages:
  - whisper_web
nodeLinker: hoisted          # npm-like flat node_modules; what Forge and electron-vite advise for Electron packaging
allowBuilds:
  esbuild: true
  electron-winstaller: false # Squirrel.Windows only; we ship NSIS
supportedArchitectures:      # sharp binaries for both mac arches (universal build) and linux arm64
  os: [current]
  cpu: [current, x64, arm64]
```

- **Why `hoisted` for step 1:** it keeps the `node_modules` layout the app and `electron-builder.yml` were built and tested against. A break in step 1 then points at a version, not at the layout. Trying `isolated` later is an optional follow-up; electron-builder ≥26.17 supports it.
- **Delete** `.npmrc`, `package-lock.json` and `whisper_web/package-lock.json`, then run `pnpm install` from a clean tree.
- **Scripts:**
  - `setup`, `build:web` and `web:*` use `npm install`, `cd whisper_web && npm run …` and `--prefix`. Change them to `pnpm install` and `pnpm --filter whisper-frontend <script>`.
  - Delete `postinstall` (§11).
- **CI (both workflows):**
  - Add `pnpm/action-setup@v6`.
  - `actions/setup-node` (v7.1.0 is latest) with `node-version: 26` and `cache: pnpm`.
  - `pnpm install --frozen-lockfile`.
  - Replace `npx electron-builder` with `pnpm exec electron-builder`.
  - Before Electron e2e tests, run `pnpm exec install-electron --no`.
- **Pin pnpm** with `devEngines.packageManager` (§2).

---

## 16. The stale lockfile

- **Cause** (found with a script that resolves every entry in `package-lock.json`): the root lockfile's `node_modules/electron-winstaller@5.4.0` lists an optional dependency `@electron/windows-sign ^1.1.2` that the lockfile never records. That package pulls in `postject` and `fs-extra@11`, which matches the `npm ci` error in ticket 01.
  - This is the npm bug where optional dependencies go missing from a lockfile (https://github.com/npm/cli/issues/4828, which sharp's docs also cite).
  - The top-level ranges in the lockfile still match `package.json`.
  - `whisper_web/package-lock.json` resolves fully.
- **Fix:** none needed. Both `package-lock.json` files are deleted in the pnpm move, and `pnpm-lock.yaml` is generated fresh against the new versions. Do not run `pnpm import`: it would carry over the old versions that step 1 replaces anyway.
- Also add `'/.claude/'` to the test ignore patterns (ticket 01). Vitest 4+ only excludes `node_modules` and `.git` by default.

---

## 17. Biggest risks

1. **macOS 11 and 12 users are dropped** (Electron 44+ needs macOS 13). This is a product decision, not a code fix.
2. **Linux on Wayland.** Window positioning (`setBounds`) and screen capture behave differently under Electron 38+. Untested; X11 can be forced with one line.
3. **TS 7 vs typescript-eslint.** "Latest stable" taken literally (7.0.2) breaks linting in both packages. Pin 6.0.3 until typescript-eslint supports TS 7.
4. **Root tests cannot move to Vitest before ESM.** `vi.mock` does not intercept `require`. Keep Jest for the root tests in step 1, or rewrite them.
5. **Express 5 in two places.** Root and `whisper_web` must move together. The `listen` callback change would silently hide port errors.
6. **Tailwind 4 visual drift.** Renamed shadow, rounded and outline scales, button cursor, `space-*` selectors. Mostly automated by the upgrade tool, but needs a screenshot pass of the web pages. The step-0 screenshots cover only Electron windows.
7. **Packaging with pnpm.** Universal mac build (sharp for both arches), `npmRebuild: false`, and the hoisted layout must all be proven by launching the packaged app on mac, Windows and Linux.
8. **Electron 45 is newer than what Playwright (tested to 42) and electron-vite (table ends at 44) list.** Both work by fallback, but neither is officially tested on 45.

## 18. Unresolved

- The glibc floor of the better-sqlite3 13 Linux prebuilds (12.12 needed glibc ≥2.41 for Electron ≥43).
- Whether today's universal mac build already ships without sharp for one arch.
- Whether `uid` values used in `users.${uid}` store keys can contain `.` or `[` (conf 16 throws on invalid paths).
- Whether pino worker transports load from `app.asar` (avoided by the stream approach).
- Which lines the React Compiler lint rules in `eslint-config-next` 16 would flag.
- Whether `firstWindow()` in Playwright returns the header window, given the app opens several windows.
- Whether keeping `whisper_web` as a separate (non-workspace) pnpm project is preferred. The recommendation above is one workspace.
