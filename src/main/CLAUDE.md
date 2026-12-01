# Main process

The Electron main process. It owns every window, all state, the database, and every network call (WhisperAPP and Soniox). Renderers only draw what main sends.

## Layout

- One folder per feature (`ask`, `auth`, `listen`, `settings`, `shortcuts`, `permissions`, `window`, `llm`, `webStack`, `db`). A feature has a `*-service.ts` (logic), a `*-repository.ts` (SQLite) and a `*-ipc.ts` (its IPC handlers).
- `index.ts` is the composition root: it builds every service with its dependencies passed in, then calls `registerIpc` (`register-ipc.ts`) once. Wire a new service there; a feature does not import another feature's singleton.
- Only `window/window-manager.ts` creates or touches a `BrowserWindow` (with `window-layout-manager.ts` and `smooth-movement-manager.ts` inside it). Everyone else goes through the `windows` object: `windows.send` to one window, `windows.broadcast` to all.
- Every call to WhisperAPP goes through `whisper-app/whisper-app-fetch.ts`, which adds `X-App-Version` and `X-OS-Version`. Build a new WhisperAPP client on the `fetch` it wraps, not on bare `fetch`.

## IPC

- The channel list and payload schemas live in `src/shared/ipc.ts`. A channel exists only there first; `ipc/typed-ipc.ts` (`handle`, `on`) parses each payload with its schema, and `ipc/send-event.ts` sends events. A payload that fails its schema is logged and dropped.
- A new channel needs three edits: the list in `src/shared/ipc.ts`, the handler in the feature's `*-ipc.ts`, and the preload bridge in `src/preload/`.

## Recovery and updates

- Crash recovery: a listen session without an end time is stranded. `listen-service.ts` (`bootstrapRecovery`, run at the end of startup in `index.ts`) finds the latest one with transcripts and shows the `recoveryToast` window; the user's choice comes back through `listen:handleRecoveryAction`.
- Quit: `before-quit` in `index.ts` stops audio capture, which ends the Listen session and its lease, then closes the database. New shutdown work belongs in that path.
- Auto-update (`auto-update.ts`, `auto-update-ipc.ts`) checks once at startup and broadcasts what happens. Whisper needs macOS 13; the update feed's `minimumSystemVersion` is Darwin `22.0.0`, so an older Mac is never offered an update (see `docs/agents/release.md`).

## Permissions

`permissions/permission-service.ts` reads microphone and screen access (and opens the settings pane) on macOS only. On Windows and Linux it returns fixed values. Check the `platform === "darwin"` branch when you change it. System audio on macOS comes from the native `SystemAudioDump` binary started by `listen/stt/stt-service.ts`; `listen/audio-sources.ts` answers `getDisplayMedia` for Windows loopback.

## Web stack

`webStack/` serves the dashboard (`whisper_web/out`) and its Hono API on `127.0.0.1` with a random port, one origin for pages and `/api`. `start-dashboard.ts` starts it and returns the URL (`registerWindowIpc` hands it to windows); it quits the app when the dashboard build is missing. Routes are in `webStack/routes/`, each reading the current user from `auth`. The renderer's `window.api` and the dashboard never share a transport: change one without assuming the other.

## Listen

Live transcription (leases, the two Soniox streams, reconnects, timing) is `listen/stt/`. Before changing it, or anything that starts or ends a lease, read `listen/stt/CLAUDE.md`.
