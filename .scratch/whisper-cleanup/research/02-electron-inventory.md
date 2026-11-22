# Research: Electron app inventory (`src/`)

Ticket: `issues/02-electron-inventory.md`. Input to `issues/04-typescript-approach.md`.
Snapshot: commit `b274bc2` (main). Read-only survey; no code was changed. Line numbers refer to that commit.

Sources: the repo's own files (cited as `path:line`), the npm registry (`npm view`, run 2026-11-22), and two Electron docs pages:

- Electron, "Process Sandboxing": https://www.electronjs.org/docs/latest/tutorial/sandbox
- Electron, "ES Modules (ESM) in Electron": https://www.electronjs.org/docs/latest/tutorial/esm

No `node_modules` exists in the worktree, so nothing was built or run. Every claim about runtime behavior below comes from reading the code, not from running it, and says so where that matters.

---

## 1. Size and shape

`src/` holds 28,729 lines across `.js`, `.html` and `.css` files (`wc -l`). There are 73 `.js` files outside `src/ui/assets/`.

| Part | Lines | What it is |
| --- | ---: | --- |
| Main process (`src/index.js`, `src/bridge/`, `src/features/`, `src/window/`) | 9,792 | Node/Electron code, CommonJS |
| Preload (`src/preload.js`) | 333 | One file, CommonJS |
| Renderer, first-party (`src/ui/**/*.js`, not counting `assets/` or `aec.js`) | 12,539 | Lit web components, ESM. 5,360 of these lines are `*.css.js` style modules |
| Vendored or generated JS (`src/ui/assets/*.js` + `src/ui/listen/audioCore/aec.js`) | 5,861 | Third-party or compiled code. Not candidates for conversion |
| HTML shells (`src/ui/app/*.html`) | 182 | 3 window entry pages |

Code that would actually need converting: about 22,700 lines (main + preload + first-party renderer). About 5,400 of the renderer lines are CSS written inside JavaScript template strings.

---

## 2. Build pipeline

### 2.1 Main process and preload: no build step

- `package.json:6`: `"main": "src/index.js"`. Electron runs the source files directly. Nothing compiles or bundles the main process.
- The preload is loaded straight from source: `path.join(__dirname, '../preload.js')` (`src/window/windowManager.js:721`, `:974`).
- `electron-builder.yml:23` packages `src/**/*` as-is into the asar archive (asar is on by default; the config never turns it off).

### 2.2 Renderer: esbuild via `build.js`

- `build.js:4-15`: `bundle: true`, `platform: 'browser'`, `format: 'esm'`, `loader: { '.js': 'jsx' }`, `sourcemap: true`, `external: ['electron']`, and `process.env.NODE_ENV` is inlined through `define`.
- `build.js:17-21`: three entry points, each bundled into `public/build/`:
  - `src/ui/app/HeaderController.js` → `public/build/header.js`
  - `src/ui/app/WhisperApp.js` → `public/build/content.js`
  - `src/ui/app/RecoveryToast.js` → `public/build/recovery-toast.js`
- The HTML pages load the bundles through relative paths: `src/ui/app/content.html:112` (`../../../public/build/content.js`), `header.html:25`, `recovery-toast.html:58`.
- `public/build/` is gitignored (`.gitignore:116`). It is created by `npm start` (`package.json:9` runs `build:renderer` first) and by `build:all` (`package.json:25`). `watch:renderer` runs `node build.js --watch` (`build.js:43-60`).
- The `jsx` loader is set, but no JSX appears in `src/ui/` (no React; the UI is Lit, see §4). The setting does nothing today.
- esbuild 0.25 is already a dev dependency (`package.json:80`). esbuild strips TypeScript types natively, so the renderer bundle could take `.ts` entries without adding a new tool (it does no type-checking; `tsc --noEmit` would have to run separately).

### 2.3 `whisper_web`: built separately, then served by the Electron main process

- `package.json:24`: `build:web` runs `cd whisper_web && npm run build`.
- `whisper_web/package.json:7-8`: `build` = `tsc -p backend_node/tsconfig.json` and then `next build`.
  - The Express bridge compiles to CommonJS in `whisper_web/backend_node/dist/` (`whisper_web/backend_node/tsconfig.json`: `"module": "commonjs"`, `"outDir": "dist"`, `"strict": true`).
  - Next.js runs as a static export into `whisper_web/out/` (`whisper_web/next.config.mjs`: `output: 'export'`, `distDir: 'out'`, `trailingSlash: true`).
- At runtime `src/index.js` does all the wiring (`startWebStack`, `src/index.js:754-850`):
  - It picks two free ports (`:758-771`) and writes them into `process.env.whisper_API_URL` and `whisper_WEB_URL` (`:774-777`).
  - It loads the compiled bridge with `require('../whisper_web/backend_node/dist')` (`:784`) and passes it an `EventEmitter` called `eventBridge` (`:68`, `:785`).
  - It serves the static site from `whisper_web/out` in dev, or `process.resourcesPath/out` when packaged (`:787`). If that folder is missing it calls `app.quit()` (`:791-799`).
  - It writes `runtime-config.json` to the OS temp folder and serves it (`:801-818`).
- Packaging: `electron-builder.yml:25` includes `whisper_web/backend_node/dist/**/*` inside the asar. `:30-32` copies `whisper_web/out` to `resources/out` (`extraResources`).
- The compiled bridge imports `express` and `cors` (`whisper_web/backend_node/index.ts:1-2`). In the packaged app these resolve from the root `node_modules`, which works because root `package.json:55,60` also lists `cors` and `express`.
- The bridge talks to the main process only through `eventBridge`: it emits `web-data-request`, and `src/index.js:451-626` (`setupWebDataHandlers`) answers with a `switch` over about 14 string channels (`'get-sessions'`, `'get-session-details'`, … `'get-batch-data'`, `:465-590`). This is a second, non-IPC set of channel strings that both sides must agree on.
- `npm start` does **not** rebuild `whisper_web` (`package.json:9`). `whisper_web/out` and `backend_node/dist` have to exist already (`npm run setup` builds them, `package.json:8`).

### 2.4 electron-builder

- Config: `electron-builder.yml` (appId `com.whisper.app`, GitHub publish as a draft, `whisper://` protocol, `afterSign: notarize.js`). Targets: mac dmg+zip universal, win nsis x64, linux AppImage/deb/rpm.
- `asarUnpack` (`electron-builder.yml:34-37`): `src/ui/assets/SystemAudioDump`, `**/node_modules/sharp/**/*`, `**/node_modules/@img/**/*`.
- `postinstall` = `electron-builder install-app-deps` (`package.json:22`). This rebuilds native modules against Electron's ABI. `.npmrc` sets `better-sqlite3:ignore-scripts=true` and `sharp:ignore-scripts=true`, so a plain `npm install` skips their own build scripts and `install-app-deps` handles them.
- CI (`.github/workflows/build.yml`): Node 20, `npm install` at the root and in `whisper_web`, then `npm run build:all && npx electron-builder --<os> --publish always` on a mac/win/linux matrix. `actions/checkout@v4` runs without `submodules:` (relevant to §6).
- Leftover script: `package.json:11` `"make"` calls `electron-forge make`, but no `@electron-forge/*` package is in the dependencies.

---

## 3. Main, preload, renderer: who runs where

### 3.1 Main process (CommonJS, Node)

- Entry: `src/index.js` (903 lines). It handles dotenv, the squirrel check, Windows dev protocol registration (`:23-42`), the single-instance lock, deep links (`:77-198`), auto-updater wiring (`:202-286`, plus a second `initAutoUpdater` at `:859-903`), the display-media handler (`:289-333`), service init order (`:338-360`), the web stack (§2.3), and the web-data request switch.
- `src/window/`: `windowManager.js` (1,125 lines; owns `windowPool = new Map()` at `:20` and exports 28 functions plus `windowPool` at `:1096-1125`), `windowLayoutManager.js`, `smoothMovementManager.js`.
- `src/bridge/`:
  - `featureBridge.js` registers 39 `ipcMain` handlers.
  - `windowBridge.js` registers 29.
  - `internalBridge.js` is a bare `EventEmitter` shared across main-process modules (`:5`). It carries 13 event names (`window:requestVisibility` is emitted from 12 places).
- `src/features/`: services are singletons exported as instances (for example `module.exports = askService`, `src/features/ask/askService.js:995`; `listenService.js:848`; `authService.js:412`). Repositories come in pairs, `index.js` (an adapter that injects the current user id) plus `sqlite.repository.js`, for ask, preset, providerSettings, session, user, settings, stt, summary.

### 3.2 Preload (CommonJS, one file)

- `src/preload.js` makes one global, `window.api`, through `contextBridge.exposeInMainWorld('api', …)` (`:4`). It has 19 namespaces, one per UI component (`platform`, `env`, `common`, `headerController`, `mainHeader`, … `listenCapture`, `renderer`; see `:6-328`).
- Its only `require` is `electron` (`:2`). It reads `process.platform` and `process.env.API_BASE_URL` (`:7-15`).
- Every window uses `nodeIntegration: false, contextIsolation: true` (`windowManager.js:718-722`, `:971-980`). `sandbox` is never set anywhere in `src/`. Per the Electron sandbox docs, "Starting from Electron 20, the sandbox is enabled for renderer processes without any further configuration". The app is on Electron `^30.5.1` (`package.json:77`), so the preload most likely runs sandboxed. That works today only because the preload is a single file that requires nothing except `electron`.
- The header window also sets `webSecurity: false` and `enableRemoteModule: false` (`windowManager.js:976-977`). `enableRemoteModule` was removed from Electron years ago and is ignored.

### 3.3 Renderer (ESM, bundled, browser)

- Three HTML pages: `header.html` (header window), `content.html` (shared by the listen, ask, settings, plan and screenshot windows; `windowManager.js:751,776,818,842,871`), and `recovery-toast.html` (`:896`).
- Renderer code reaches main **only** through `window.api` (285 references). No file under `src/ui/` requires `electron` or touches `ipcRenderer`.
- One exception to "renderer = ESM": `src/ui/listen/audioCore/` (`renderer.js`, `listenCapture.js`, `aec.js`) is CommonJS (`require`/`module.exports`). It is pulled into the ESM bundle by `import '../listen/audioCore/renderer.js'` (`src/ui/app/WhisperApp.js:8`), and esbuild resolves the mix.

---

## 4. UI technology in `src/ui/`

- **Lit 2.7.4, vendored as a minified file**: `src/ui/assets/lit-core-2.7.4.min.js`. 28 files import it by relative path, for example `import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js'` (`src/ui/app/WhisperApp.js:1`). It is not an npm dependency.
- 14 custom elements, all registered with `customElements.define(...)` (for example `ask-view` at `src/ui/ask/AskView.js:1783`, `whisper-app` at `src/ui/app/WhisperApp.js:165`). All use `static properties = {…}` (14 occurrences) and no decorators.
- Styles: one `*.css.js` module per component, exporting a Lit `css` tagged template (5,360 lines total; `ask-view.css.js` alone is 1,568).
- `HeaderController.js` is a plain class (`HeaderTransitionManager`, `:16`) that swaps header elements by hand in the DOM.
- Other vendored libraries:
  - `smd.js` (streaming-markdown, ESM, imported at `AskView.js:2`).
  - `marked-4.3.0.min.js`, loaded as a classic `<script>` (`content.html:110`) and read from `window.marked`.
  - `highlight-11.9.0.min.js` and `dompurify-3.0.7.min.js`, loaded at runtime by injecting a `<script>` tag (`AskView.js:321-337`, `:466-474`) and read from `window.hljs` and `window.DOMPurify`.
- Observation (not run): `AskView.loadLibraries` uses the paths `'../../assets/…'` (`AskView.js:324,328,332`). A relative `script.src` resolves against the page URL (`src/ui/app/content.html`), which would point at `src/assets/`, a folder that does not exist. `marked` is already loaded by `content.html:110`, so only `hljs` and `DOMPurify` would be affected. Worth checking at runtime before any move, because typing these globals would mean deciding whether they load at all.
- Types: the npm `lit@2.7.4` package ships declarations (`npm view lit@2.7.4 typings exports` → `index.d.ts` and `./development/*.d.ts`). The vendored minified file has none.

---

## 5. Module system

| Area | System | Count |
| --- | --- | --- |
| `src/index.js`, `src/preload.js`, `src/bridge/*`, `src/features/**`, `src/window/*` | CommonJS | every file |
| `src/ui/app`, `ask`, `listen` (views), `plan`, `screenshot`, `settings` | ESM (`import`/`export`) | 29 files |
| `src/ui/listen/audioCore/*` | CommonJS inside the ESM bundle | 3 files |

- No file mixes the two systems. No `import()` calls. No `require` with a computed (non-literal) path.
- Neither `package.json` has `"type": "module"`.
- Electron docs (ESM page): ESM support "was added in `electron@28.0.0`". "Sandboxed preload scripts are run as plain JavaScript without an ESM context". Unsandboxed ESM preloads "_must_ use the `.mjs` file extension". So the main process could become ESM on Electron 30, but a sandboxed preload cannot. It would have to stay CommonJS or be bundled into one file.
- The sandbox docs also say the sandboxed preload's `require` "cannot load files, you will not be able to use CommonJS modules to separate your preload script into multiple files". Splitting the preload into typed modules therefore means bundling it.

---

## 6. Native and binary dependencies

| Dependency | Where used | Notes |
| --- | --- | --- |
| `better-sqlite3` `^9.6.0` (native addon) | only `src/features/common/services/sqliteClient.js:1` | WAL mode (`:20`). Rebuilt by `install-app-deps`. No bundled types (`npm view better-sqlite3@9.6.0 types` is empty). `@types/better-sqlite3@9.6.0` exists on npm |
| `sharp` `^0.34.2` (native, via `@img/*`) | `src/features/ask/askService.js:25-33`, optional `try { require('sharp') }`, used at `:70-80` | Unpacked from asar (`electron-builder.yml:36-37`). Ships types (`lib/index.d.ts`) |
| `SystemAudioDump` | `src/ui/assets/SystemAudioDump`, a Mach-O universal binary (x86_64 + arm64), 179 KB, committed to git | Spawned by `sttService.js:610-630`. Path is hard-coded: packaged `process.resourcesPath/app.asar.unpacked/src/ui/assets/SystemAudioDump`, dev `app.getAppPath()/src/ui/assets/SystemAudioDump` (`sttService.js:615-617`). Killed with `pkill -f SystemAudioDump` (`:578-592`). macOS only. No source for it in the repo |
| `aec.js` (WASM) | `src/ui/listen/audioCore/aec.js` (2,892 lines) | Emscripten output with the WASM inlined as base64 (`:121-122`, one 151 KB line). Exported as CommonJS (`:2887-2891`). Used by `listenCapture.js:1-22` via `cwrap('AecNew'…)`. Needs no native build |

---

## 7. The `aec` submodule

- `.gitmodules` declares `[submodule "aec"] path = aec, url = https://github.com/samtiz/aec.git`.
- The git index has **no gitlink** for it (`git ls-files -s` shows no mode-160000 entry), `git submodule status` prints nothing, and no `aec/` directory exists. The declaration has been orphaned since the first commit (`533b9b9`, the only commit touching `.gitmodules`).
- Nothing references the `aec/` path: no script, build file, CI step or source file. The only "aec" hits are the prebuilt `src/ui/listen/audioCore/aec.js`, its consumer `listenCapture.js`, and `docs/stt-pipeline.md:48`. `listenCapture.js:5` has a comment "reuse only one Rust Aec*", which suggests the WASM was compiled from that Rust repo. The repo does not record how it was built.
- Implication: the submodule entry has no effect on builds. `aec.js` is a build artifact with no build recipe in this repo.

---

## 8. Existing ESLint, TypeScript and test config

- **Root:** no `tsconfig.json`, no `jsconfig.json`, no ESLint config, and no `eslint` or `typescript` in root `package.json`. Yet `package.json:19` defines `"lint": "eslint --ext .ts,.tsx,.js ."`, which cannot run from the root dependencies.
- No `// @ts-check` anywhere in `src/`. Only 57 JSDoc `@param`/`@type`/`@returns` tags across `src/`.
- Prettier is configured (`.prettierrc`: 4 spaces, width 150, single quotes). `.prettierignore` skips `src/ui/assets`.
- `functions/.eslintrc.js`: a leftover Firebase Functions config (eslint-config-google). `functions/` holds only it and a `.gitignore`.
- `whisper_web/.eslintrc.json`: `next/core-web-vitals`. `whisper_web/tsconfig.json`: strict, `allowJs: false`, bundler resolution. `whisper_web/backend_node/tsconfig.json`: strict, CommonJS, ES2020.
- `CLAUDE.md` says "Write TypeScript by the rules in @CODING_STANDARDS.md". That file is **not tracked in git**: it is missing from this worktree and present only as an untracked file in the main checkout. Its rules are relevant here. It says a linter bans `console`, `any`, type assertions, `!`, and positional parameters, and it asks for a schema library for parsing data at the boundary. For scale: `src/` has 724 `console.*` calls, and no schema library (`zod` etc.) is a dependency of either package.
- Tests: Jest (`jest.config.js`) matches `tests/**/*.test.js` with `testEnvironment: 'node'` and collects coverage from `src/features/**/*.js` and `src/bridge/**/*.js`. There are 7 unit and 6 integration test files. Tests `jest.mock` source modules by relative path (for example `src/window/windowManager`, 5 mocks). Playwright e2e launches `src/index.js` directly (`tests/setup/electronHelper.js:10`). CI runs `npm test` at the root and in `whisper_web` (`.github/workflows/ci.yml:34-39`).

---

## 9. Largest and most coupled files

### 9.1 By line count (first-party; vendored files excluded)

| Lines | File |
| ---: | --- |
| 1,783 | `src/ui/ask/AskView.js` |
| 1,568 | `src/ui/ask/ask-view.css.js` |
| 1,142 | `src/features/listen/summary/summaryService.js` |
| 1,125 | `src/window/windowManager.js` |
| 995 | `src/features/ask/askService.js` |
| 903 | `src/index.js` |
| 848 | `src/features/listen/listenService.js` |
| 807 | `src/ui/app/MainHeader.js` |
| 740 | `src/features/listen/stt/sttService.js` |
| 642 | `src/ui/settings/SettingsView.js` |
| 626 | `src/ui/listen/audioCore/listenCapture.js` |
| 530 | `src/ui/app/PermissionHeader.js` |

Excluded as vendored or generated: `aec.js` 2,892, `smd.js` 1,722, `highlight-11.9.0.min.js` 1,212.

### 9.2 By number of importers (fan-in; static `require`/`import` with literal paths, including lazy requires)

| Importers | File | Imported by |
| ---: | --- | --- |
| 28 | `src/ui/assets/lit-core-2.7.4.min.js` | every UI component and style module |
| 12 | `src/features/common/services/authService.js` | featureBridge, 6 repository adapters, llmClient, listenService, sttService, settingsService, index.js |
| 10 | `src/features/common/services/sqliteClient.js` | all 9 `sqlite.repository.js` files + databaseInitializer |
| 7 | `src/window/windowManager.js` | windowBridge, askService, listenService, sttService, summaryService, settingsService, index.js |
| 5 | `src/features/common/repositories/session/index.js` | askService, authService, listenService, summaryService, index.js |
| 4 | `settingsService.js`, `askService.js`, `bridge/internalBridge.js` | |

Highest fan-out: `src/index.js` (15 local modules), `listenService.js` (10), `summaryService.js` (8), `featureBridge.js` and `askService.js` (7 each).

### 9.3 Import cycles

A strongly-connected-component pass over the require graph finds two cycles:

1. **7 modules:** `windowManager` ↔ `askService` ↔ `listenService` ↔ `sttService` ↔ `summaryService` ↔ `settingsService` ↔ `shortcutsService`. `windowManager.js:6-8` requires `shortcutsService` and `askService` at the top, and the services require `windowManager` back.
2. **2 modules:** `authService` ↔ `repositories/user/index.js`.

The code breaks these cycles at runtime by requiring inside function bodies. Across `src/` there are 64 `require` calls inside function bodies: `src/index.js` 24, `listenService.js` 17, `summaryService.js` 5, `featureBridge.js` 4, and others. Some of these only load `electron`, `crypto` or `path`. The ones that matter for the cycles are the local-module requires listed under "lazy edges" by the graph pass: windowManager (from 5 modules: windowBridge, listenService, sttService, summaryService, index.js), settingsService, the repositories, llmClient, internalBridge, and authService ↔ user repository. Examples: `listenService.js:48,97,126,249,680,735,763` all re-require `../../window/windowManager` to read `windowPool`. `windowBridge.js:8` carries the comment "Require windowManager at initialization to resolve circular dependency". `repositories/user/index.js:5-9` uses a `getAuthService()` lazy getter.

---

## 10. Things that will make a TypeScript move hard

Each item is a fact plus the trade-off it implies. None of them is a recommendation.

1. **Import cycles held together by lazy `require`.** In CommonJS-emitting TS, `import x = require()` or a `require` inside a function still works. Moving to ESM `import` hoists every import to the top of the file. That changes when modules evaluate and can turn the 7-module cycle into `undefined` bindings at startup. Choices: keep CJS output and keep lazy requires, or break the cycles first (a structure change, ticket "Code structure after TypeScript").
2. **Paths tied to `src/` layout.** A TS build that writes to a separate `dist/` would break these unless each one is updated or the output mirrors `src/`:
   - `package.json:6` (`main`)
   - preload path `windowManager.js:721,974`
   - `loadFile('../ui/app/*.html')` at `windowManager.js:751-989`
   - HTML → `../../../public/build/*.js` and `../assets/*.js`
   - the `SystemAudioDump` path `sttService.js:615-617` together with `electron-builder.yml:35` (asarUnpack)
   - `require('../whisper_web/backend_node/dist')` and the `whisper_web/out` path at `src/index.js:784-787`
   - `electron-builder.yml:23` `files: src/**/*`
   - Jest `testMatch`/`collectCoverageFrom` on `*.js` (`jest.config.js:3-9`) and 20+ `jest.mock('../../../src/…')` paths
   - Playwright `src/index.js` (`tests/setup/electronHelper.js:10`)
3. **The preload is sandboxed by default (Electron ≥ 20) and cannot load local files.** A typed preload split into modules would need a bundle step (esbuild is already present). A single-file preload compiled 1:1 to CJS would not.
4. **IPC channel strings live in three places with no shared definition:**
   - preload: 93 distinct channel names
   - `ipcMain` handlers: 68 (featureBridge + windowBridge)
   - `webContents.send` main → renderer: 26 literal channel names, plus 5 helpers that send a variable channel (`listenService.js:47-52`, `sttService.js:52-56`, `summaryService.js:391-395`, `settingsService.js:68-70`, `shortcutsService.js:73`)

   Mismatches already exist:
   - Preload invokes `open-shortcut-settings-window` (`preload.js:262`, called from `SettingsView.js:140`) with no main handler.
   - `get-preset-templates`, `get-web-url` and `open-login-page` have handlers (`featureBridge.js:117-118`, `windowBridge.js:36`) that the preload never exposes.
   - Main sends `enter-personalize-mode`, `feature:ask:progress` and `window:focus-change` with no preload listener.

   A typed channel map would have to be built by hand from these three places plus `internalBridge` (13 events) and the `eventBridge` web-data switch (§2.3).
5. **Globals on `window`.**
   - `window.api` (285 uses) needs one declared type that matches `preload.js`.
   - `window.marked`, `window.hljs` and `window.DOMPurify` come from classic `<script>` tags (§4).
   - `window.whisper` and `window.listenCapture` are assigned in `audioCore/renderer.js:6-13` and `listenCapture.js:620-626`, but nothing in `src/` reads them.
   - `shortcutsService.js:162` runs `executeJavaScript('window.captureManualScreenshot && …')`. No code defines `window.captureManualScreenshot`, and `renderer.js:11-12` copies `listenCapture.captureManualScreenshot` and `getCurrentScreenshot`, which `listenCapture.js:610-618` does not export. These are dead references that a type-checker would report.
   - `authService.js:151-169` reads `global.modelStateService`, which nothing sets (`index.js:72` comment: "no global modelStateService").
   - `authService.js:301,330` pushes data into the web dashboard with `executeJavaScript` on a string template.
6. **Vendored Lit and libraries.** Typing Lit components needs the npm `lit` package, which has types (§4), in place of the minified copy (28 import sites). `marked`, `highlight.js` and `DOMPurify` would need either declared globals or npm packages. `aec.js` (Emscripten) and `smd.js` would likely stay JS, with `.d.ts` shims or `allowJs`.
7. **Mixed module systems in the renderer bundle.** The CJS `audioCore/` files sit inside ESM code. esbuild handles the mix, but `tsc` checking them needs `allowJs`/`checkJs` or a conversion.
8. **Unparsed boundary data.**
   - `process.env` is read for 13 variables (`whisper_*`, `API_BASE_URL`, `STT_RELAY_URL`, `NODE_ENV`, …), with `dotenv` loaded at `src/index.js:8`.
   - IPC payloads, the WebSocket relay (`ws` in `sttService.js`), `node-fetch` responses and SQLite rows enter untyped.
   - `CODING_STANDARDS.md` asks for schema parsing at boundaries, and no schema library is installed.
9. **Lint gap.** The standards assume a linter that enforces strict rules, but the root has no ESLint or TS dependency or config (§8). The 724 `console.*` calls alone would fail a `no-console` rule.
10. **Type packages needed** (from `npm view`, 2026-11-22):
    - `better-sqlite3`, `node-fetch@2` and `ws` ship no types. `@types/*` packages exist on DefinitelyTyped (`@types/better-sqlite3@9.6.0` confirmed).
    - `express@4` has no bundled types (`@types/express` is already in `whisper_web`).
    - `sharp`, `electron-store@8`, `electron-updater` and `dotenv@17` ship their own types.
11. **Unused root dependencies** (no `require`/`import` found in `src/`, `whisper_web/backend_node/`, `build.js`, `notarize.js`, `scripts/` or `tests/`): `@google/genai`, `@google/generative-ai`, `axios`, `jsonwebtoken`, `react-hot-toast`, `react-markdown`, `remark-gfm`, `validator`, `wait-on`, `electron-liquid-glass` (optional), `electron-reloader` (only in commented-out code, `src/index.js:1-6`). Not a blocker for TS, but they add install weight and possible type noise.

---

## 11. Open questions this survey could not settle

- Whether `hljs`/`DOMPurify` actually load in `AskView` at runtime (§4). Needs a run of the app.
- Whether the renderer is really sandboxed at runtime. The docs give the default, but this was not checked in a running app.
- How `aec.js` and `SystemAudioDump` were built. No recipe exists in this repo.
