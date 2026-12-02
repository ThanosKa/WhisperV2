# WhisperAPP `node_modules` were behind `dev`

Status: resolved

Superseded by the home repo's `.scratch/node-setup/spec.md` (one Node 26 and pnpm 12 setup for every project).

## What happens

After switching WhisperAPP from an old branch to a fresh `origin/dev`, the checks failed though the code was fine:

- `pnpm lint`: `sh: oxlint: command not found`
- `pnpm format:check`: `sh: oxfmt: command not found`
- `pnpm typecheck`: `vite.config.ts: Cannot find module '@rolldown/plugin-babel'`

`dev` had moved to Oxlint, oxfmt and a newer vinext; the installed packages were from before. `pnpm install --frozen-lockfile` fixed all three without changing the lockfile.

## Worth deciding

Small, but an agent can read these as real failures. Options: a line in WhisperAPP's `CLAUDE.md` ("after switching to a branch with a different lockfile, run `pnpm install --frozen-lockfile` before the checks"), or leave it.

## Comments
