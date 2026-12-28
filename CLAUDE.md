# WhisperV2

The Whisper desktop app: an Electron overlay that listens to a call, transcribes it, and answers with an LLM. Electron + React + TypeScript, pnpm. It signs in, calls the LLM and gets speech-to-text leases through WhisperAPP (`../WhisperAPP`).

## Where things are

- `src/main/`: the Electron main process. Feature folders (`listen`, `ask`, `auth`, `settings`, `window`, ...) wired in `src/main/index.ts`. State lives here. Live transcription: `src/main/listen/stt/`.
- `src/preload/`: the bridge that exposes `window.api` to windows. One method per invoke or send channel (events go through `window.api.events.on`), generated into `channel-api.generated.ts` by `pnpm generate:preload`; do not edit that file by hand.
- `src/renderer/`: React windows, one folder per window. Look: `packages/ui/DESIGN.md`, its Desktop section.
- `src/shared/`: the typed IPC channel list (`ipc-channels.ts`, channels named `feature:kebab-action`), and the types and texts main and renderer both import (the pill texts: `summary-prompts.ts`).
- `whisper_web/`: the dashboard, a Next.js static export that main serves, with its API (Hono, in `src/main/dashboard/`), on one local port. It is its own pnpm workspace package. Look: `packages/ui/DESIGN.md`.
- `tests/`: Vitest (`unit`, `integration`), Playwright (`e2e`) and the `break-ui` browser harness (`pnpm break-ui`, see `src/renderer/CLAUDE.md`; `pnpm break-ui:dashboard` and `pnpm seed:dashboard`, see `whisper_web/CLAUDE.md`). The dashboard keeps its Vitest tests in `whisper_web/__tests__/`.
- Terms: `GLOSSARY.md`. Tickets: `.scratch/` (committed, statuses in `docs/agents/issue-tracker.md`).
- Before changing structure, docs or tooling while the cleanup lasts, read `.scratch/whisper-cleanup/map.md`.

## Run it

- `pnpm check` (lint, format:check, typecheck, `pnpm test`) is what "done" means; the pre-push hook in `.githooks/` runs it before every push (`pnpm install` turns the hook on).
- `pnpm test` covers unit tests and the dashboard without opening a window. `pnpm test:integration` runs the listen flows against a fake Soniox server.
- The Electron suite (`pnpm test:e2e`, `pnpm run package:e2e`) opens windows on the owner's screen and takes the window screenshots. It runs once, at the end of a cleanup or release, when the owner asks; a fix to one window is proven by running that single Electron test alone, when `pnpm test` cannot reach it.

## Deploy

- To release, bump the version in `package.json`; the merge into `main` publishes it. Before building, signing or publishing one, read `docs/agents/release.md`.
- CI: a pull request into `dev` runs lint, format:check and typecheck; a pull request into `main` runs `pnpm check`, `pnpm test:integration` and `pnpm run package` (the packed app, without the Linux installers that `build.yml` makes on a release). A merge into `dev` runs nothing.

## Code

- `@/` is `src/` across areas.
