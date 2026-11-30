Cluely Alternative

Whisper. Meeting Copilot

<img width="1535" height="825" alt="image" src="https://github.com/user-attachments/assets/80d70c9f-e492-4bcf-8d0b-2194b432dcab" />

Whisper – Electron + Next.js monorepo for the Whisper assistant.

This is the client a.k.a Desktop app. In order for this to work you need to connect it a server for the LLM and a microservice for the STT

## Documentation

| Document                                       | Description                                        |
| ---------------------------------------------- | -------------------------------------------------- |
| [SETUP.md](./SETUP.md)                         | Complete setup guide for developers                |
| [DATABASE.md](./DATABASE.md)                   | SQLite schema and data management                  |
| [EXTERNAL_SERVICES.md](./EXTERNAL_SERVICES.md) | STT relay and external service configuration       |
| [AGENTS.md](./AGENTS.md)                       | AI agent documentation for codebase navigation     |
| [docs/](./docs/)                               | Architecture deep-dives (auth, LLM, STT pipelines) |

## Prereqs

- Download & install Python and Node. On Windows also install Build Tools for Visual Studio.
- Use Node 20.x.x to avoid native build errors:

```
node --version
# If you need Node 20 via nvm:
# curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
# nvm install 20
# nvm use 20
```

## Repo layout

- `src/` – Electron app (windows, services, IPC).
- `whisper_web/` – Next.js web UI (the dashboard). Main serves its static export and its API (`src/main/webStack/`, Hono) on one port.
- `tests/` – Vitest (unit, integration) + Playwright (Electron e2e) for desktop; the dashboard's tests live in `whisper_web/`.
- `docs/` – Pipelines and architecture references.

## Install

```bash
npm run setup
```

## Dev

- Desktop: `pnpm dev` (electron-vite: rebuilds and restarts the app on change; it builds the dashboard export first when missing). `pnpm start` builds and launches once.
- Web UI alone: `cd whisper_web && npm run dev`. It has no API: `/api/...` runs only inside the desktop app, so the pages show a signed-out browser (the tests and the screenshot script answer `/api/...` from `whisper_web/__tests__/support/fixture.ts`).

## Build / package

- App (main, preload, renderer, with electron-vite): `pnpm run build:app`
- Web bundle: `npm run build:web`
- Everything (web, then app): `npm run build:all`
- Electron dist: `npm run build` (or `dist:mac | dist:win | dist:linux | dist:all`)
- Package only: `npm run package`; macOS release (CI only, it publishes): `pnpm run release:mac`

## Tests

- Vitest, desktop and dashboard: `pnpm test` (or `test:unit`, `test:integration`)
- Desktop Playwright: `npm run test:e2e` (headed/ui/debug variants available)
- Lint and format (Oxlint, oxfmt): `pnpm lint`, `pnpm lint:fix`, `pnpm format`, `pnpm format:check`; types: `pnpm typecheck`

## Release automation (monorepo)

- Command: `npm run release` (optional `BUMP=major|minor|patch`, defaults to patch).
- Actions:
  - Require clean git tree.
  - Bump version in root + `whisper_web` package.json and both lockfiles.
  - Commit with `Release vX.Y.Z`, tag `vX.Y.Z`, push commit + tag to origin.

## Environment Setup

1. Copy `.env.example` to `.env`
2. Configure required variables (see [SETUP.md](./SETUP.md#environment-variables))
3. For macOS distribution, set Apple signing credentials

```bash
cp .env.example .env
# Edit .env with your values
```

## Notes

- Env vars: see `.env.example` for all options, `src/main/config/env.ts` for how they are parsed; app settings and their defaults are in `src/main/config/config.ts` (overridden by `~/.whisper/config.json`).
