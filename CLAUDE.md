# WhisperV2

The Whisper desktop app: an Electron overlay that listens to a call, transcribes it, and answers with an LLM. Electron + React + TypeScript, pnpm. It signs in, calls the LLM and gets speech-to-text leases through WhisperAPP (`../WhisperAPP`).

## Where things are

- `src/main/`: the Electron main process. Feature folders (`listen`, `ask`, `auth`, `settings`, `window`, ...) wired in `src/main/index.ts`. State lives here. Live transcription: `src/main/listen/stt/`.
- `src/preload/`: the bridge that exposes `window.api` to windows.
- `src/renderer/`: React windows, one folder per window. Look: `src/renderer/DESIGN.md`.
- `src/shared/`: the typed IPC channel list and the types main and renderer both import.
- `whisper_web/`: the dashboard, a Next.js static export that main serves, with its API (Hono, in `src/main/webStack/`), on one local port. It is its own pnpm workspace package. Look: `whisper_web/DESIGN.md`.
- `tests/`: Vitest (`unit`, `integration`) and Playwright (`e2e`). The dashboard keeps its Vitest tests in `whisper_web/__tests__/`.
- Terms: `GLOSSARY.md`. Tickets: `.scratch/` (committed, statuses in `docs/agents/issue-tracker.md`).
- Before changing structure, docs or tooling while the cleanup lasts, read `.scratch/whisper-cleanup/map.md`.

## Run it

- `pnpm test` covers unit, integration and the dashboard without opening a window.
- The Electron suite (`pnpm test:e2e`, `pnpm run package:e2e`) opens windows on the owner's screen and takes the window screenshots. It runs once, at the end of a cleanup or release, when the owner asks; a fix to one window is proven by running that single Electron test alone, when `pnpm test` cannot reach it.

## Deploy

- A push to `main` publishes a release. Before building, signing or publishing one, read `docs/agents/release.md`.

## Code

- `@/` is `src/` across areas.
