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
- Quit: `before-quit` in `index.ts` stops audio capture, which ends the Listen session and its lease, then closes the database. Keep new shutdown work in that path.
- Auto-update (`auto-update.ts`, `auto-update-ipc.ts`) checks once at startup and broadcasts what happens. Whisper needs macOS 13; the update feed's `minimumSystemVersion` is Darwin `22.0.0`, so an older Mac is never offered an update (see `docs/agents/release.md`).

## Permissions

`permissions/permission-service.ts` reads microphone and screen access (and opens the settings pane) on macOS only. On Windows and Linux it returns fixed values. Check the `platform === "darwin"` branch when you change it. System audio on macOS comes from the native `SystemAudioDump` binary started by `listen/stt/stt-service.ts`; `listen/audio-sources.ts` answers `getDisplayMedia` for Windows loopback.

## Web stack

`webStack/` serves the dashboard (`whisper_web/out`) and its Hono API on `127.0.0.1` with a random port, one origin for pages and `/api`. `start-dashboard.ts` starts it and returns the URL (`registerWindowIpc` hands it to windows); it quits the app when the dashboard build is missing. Routes are in `webStack/routes/`, each reading the current user from `auth`. The renderer's `window.api` and the dashboard never share a transport: change one without assuming the other.

## Listen, leases and Soniox

Live transcription is `listen/stt/`. The desktop talks to Soniox directly; there is no relay.

- A **lease** is WhisperAPP's grant for one Listen stretch: `POST /api/stt/lease` checks the session and the daily quota, charges the seconds up front, and returns `leaseSeconds` plus one temporary Soniox key per audio stream (`me`, the microphone; `them`, system audio). `lease-client.ts` parses the answer into a union (`lease`, `quotaExceeded` with `resetAt`, `leaseLimit`, `signedOut`, `failed`). Handle every kind; a refusal is a state, not an exception.
- `soniox-stream.ts` is one WebSocket to Soniox with one key. `stt-service.ts` runs both streams of a lease and keeps the public interface `listen-service.ts` uses.
- All timing lives in `stt-timing.ts` (`SttTiming`, values in `productionSttTiming`). `stt-service.ts` takes it as one injected argument; do not write a delay literal anywhere else. A lease's end is measured on the desktop's clock from when its streams started opening (open time plus `leaseSeconds`), not from the server's `expiresAt`.
- Long calls: before a lease ends the service takes the next lease (`nextLeaseBeforeEndMs`), opens its sockets, and moves both streams over at the first endpoint (pause) inside `switchWindowMs`, or hard at `hardSwitchBeforeEndMs`, so the transcript does not split. The old streams finish first and their last words are flushed before the new text replays.
- Reconnect resends audio on purpose. Soniox acknowledges nothing as it goes, so after a drop a stream reconnects to Soniox's `reconnect_url` with `last_seq`, and Soniox answers with `last_request`, how many requests it received. The stream resends everything after that, including audio captured during the drop, so no speech is lost. It therefore keeps every request it sent (not pings), trims only at a reconnect, and drops replies whose `seq` it has already seen. If the window `reconnectWindowMs` passes, the service ends the lease and restarts both streams on a new one.
- Ending: stop sends the end frame to both streams, reads until `finished`, flushes the last words to the transcript, then ends the lease with the desktop's count (each stream's open seconds, rounded up, capped at the lease). WhisperAPP returns the unused seconds at once and settles the exact figure later from Soniox's own usage, so the desktop's count is not the bill.
- A lease or switch refused for quota ends in `onQuotaExceeded` with the real `resetAt`; the quota screen shows it. WhisperAPP caps live leases per user (`leaseLimit`), and a switch briefly holds two, so end the old lease as soon as the new streams carry the audio.
- `SONIOX_WS_URL` (env) overrides `sonioxWsUrl` in `config/config.ts`; the default is Soniox's real-time endpoint.
- Quotas and the lease routes are WhisperAPP's; its docs are the source for them.

## Checking a change

The four checks from the root `CLAUDE.md`. The Electron suite stays out.
