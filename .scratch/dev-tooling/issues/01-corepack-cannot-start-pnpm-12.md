# Corepack cannot start pnpm 12 in WhisperV2

Status: resolved

Superseded by the home repo's `.scratch/node-setup/spec.md` (one Node 26 and pnpm 12 setup for every project).

## What happens

In `WhisperV2/` (`packageManager: pnpm@12.23.0`), every `pnpm` command fails before it runs:

```
Error: Cannot find module '/Users/thaka/.cache/node/corepack/v1/pnpm/12.23.0/bin/pnpm.cjs'
```

`corepack install` downloads the package and then fails the same way.

## Why

- The `pnpm` and `corepack` that run are the Node 20 install's (`~/.nvm/versions/node/v20.19.4/bin`), corepack 0.32.0.
- That corepack starts pnpm from `bin/pnpm.cjs`. pnpm 12's package has no `bin/` folder: it ships `pnpm` (a launcher script) and `pnpm-native` at the package root. pnpm 11 still had `bin/pnpm.mjs` (`~/.cache/node/corepack/v1/pnpm/11.28.2/bin/`).
- CI is not affected: it uses `pnpm/action-setup@v6`, not corepack.

## Workaround used

Put the downloaded pnpm 12 on `PATH` ahead of the shim, so nested `pnpm run` calls find it too:

```sh
export PATH=$HOME/.cache/node/corepack/v1/pnpm/12.23.0:$PATH
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test
```

All four passed this way on 2026-12-01.

## Options

- Install pnpm 12 outside corepack (`npm i -g pnpm@12` under Node 26, or Homebrew) and stop using the Node 20 corepack shim.
- Or update corepack under the Node that runs it, then check that it knows pnpm 12's layout.
- Either way, decide which Node install owns `pnpm`, so this repo (pnpm 12) and WhisperAPP (pnpm 10, `build:vinext` on Node 24, ticket 02) both resolve.

## Comments
