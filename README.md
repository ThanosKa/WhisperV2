# Whisper

Whisper is a desktop assistant for live calls. It sits as a small overlay on your screen, transcribes what you and the other side say, and answers questions about the call with an LLM.

Download it from [www.app-whisper.com](https://www.app-whisper.com). Releases are published at [ThanosKa/whisper-desktop](https://github.com/ThanosKa/whisper-desktop).

This repo is the desktop app (Electron) and its local dashboard (`whisper_web/`, Next.js). Sign-in, the LLM and billing live in WhisperAPP, a separate repo.

## Run it

Needs Node from `.nvmrc` and pnpm (the version in `package.json`).

```bash
pnpm install
cp .env.example .env   # then fill in the values
pnpm dev               # rebuilds and restarts the app on change
```

`pnpm start` builds and launches once. `.env.example` lists the variables; `src/main/config/env.ts` shows how they are parsed.

## Test it

```bash
pnpm check              # lint, format:check, typecheck, test
pnpm test               # Vitest: the app's unit tests and the dashboard
pnpm test:integration   # Vitest: the listen flows against a fake Soniox server
```

`pnpm install` turns on a pre-push hook (`.githooks/pre-push`) that runs `pnpm check` before every push.

`pnpm test:e2e` runs the Electron suite (Playwright). It opens real windows, so run it only when you need it.

## Release

To release, bump the version in `package.json`; the merge into `main` publishes it through GitHub Actions. A merge into `main` that leaves the version alone publishes nothing. `pnpm release` bumps the version, commits, tags and pushes the current branch, so run it on a branch, not on `dev` or `main`.

## For AI agents

Agent instructions live in `CLAUDE.md`.
