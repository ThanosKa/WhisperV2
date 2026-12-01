# WhisperV2

The Whisper desktop app: an Electron overlay that listens to a call, transcribes it, and answers with an LLM. It signs in and calls the LLM through WhisperAPP (`../WhisperAPP`). Live transcription lives in `src/main/listen/stt/`.

## Map

- `src/main/`: the Electron main process. Feature folders (`listen`, `ask`, `auth`, `settings`, `window`, ...) wired in `src/main/index.ts`. State lives here.
- `src/preload/`: the bridge that exposes `window.api` to windows.
- `src/renderer/`: React windows, one folder per window.
- `src/shared/`: the typed IPC channel list and the types main and renderer both import.
- `whisper_web/`: the dashboard, a Next.js static export that main serves, with its API (Hono, in `src/main/webStack/`), on one local port. It is its own pnpm workspace package.
- `tests/`: Vitest (`unit`, `integration`) and Playwright (`e2e`). The dashboard keeps its Vitest tests in `whisper_web/__tests__/`.

Each area has its own `CLAUDE.md` where it exists; it loads when you work there. Import across areas with the `@/` alias (`src/`).

## Checks

Run before you call a task done, and report any that fail: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`. Lint is Oxlint and format is oxfmt; `pnpm lint:fix` and `pnpm format` repair them.

Comments are banned by lint (`local/no-comments`): do not write them; let names and types say it. Only a license header, an `oxlint-disable` with its reason, and the few external-constraint notes already marked with one stay.

The Electron suite (`pnpm test:e2e`, `pnpm run package:e2e`) opens windows on the owner's screen. It runs once, at the end of a cleanup or release, when the owner asks. Prove a fix to one window by running that single Electron test alone, and only when `pnpm test` cannot reach it.

## Git

Branch names start with `feat/`. Open PRs into `dev`; merging `dev` into `main` is the owner's job. A push to `main` publishes a release, so never push there.

## Where to read next

- `docs/agents/release.md`: how a release is built, signed and published (when it exists).
- `src/renderer/DESIGN.md` and `whisper_web/DESIGN.md`: the look of the overlay and of the dashboard.
- `GLOSSARY.md` and `docs/adr/`: the project's words and decisions, when they exist. A Lease is defined in `../WhisperAPP/GLOSSARY.md`.
- `.scratch/whisper-cleanup/map.md`: the plan for the cleanup while it lasts. Read it before changing structure, docs or tooling.

## Agent skills

### Issue tracker

Local markdown files in `.scratch/`, committed to git. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
