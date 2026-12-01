# Dev tooling on the owner's Mac

Status: resolved

Superseded by the home repo's `.scratch/node-setup/spec.md` (one Node 26 and pnpm 12 setup for every project).

Found on 2026-12-01 while shipping the new logo (WhisperV2 #32, WhisperAPP #86). Nothing here breaks CI; it breaks running the checks locally, so an agent either fails or works around it. It covers both repos and lives here because WhisperAPP keeps `.scratch/` out of git.

## What the machine has

Three Node installs, and the first on `PATH` wins:

| Where | Version | Notes |
|-|-|-|
| `/opt/homebrew/bin/node` | 26.13.1 | first on `PATH`: this is `node` |
| `~/.nvm/versions/node/v20.19.4/bin` | 20.19.4 | also on `PATH`; its `corepack` (0.32.0) and `pnpm` shim are the ones that run |
| `fnm` | 24.22.2 (default), 24.22.3 | installed, but not first on `PATH`, so its default is not used |

What each repo asks for:

| Repo | Node | pnpm (`packageManager`) |
|-|-|-|
| WhisperV2 | `.nvmrc` 26, `engines` `^26.13.1` | 12.23.0 |
| WhisperAPP | CI: 20 for checks, 24.22.2 for `build:vinext` and deploy | 10.34.6 |

So `node` is 26 (right for WhisperV2), while `corepack` comes from the Node 20 install, and `build:vinext` needs 24.

## Tickets

- `issues/01-corepack-cannot-start-pnpm-12.md`: every `pnpm` command fails in WhisperV2.
- `issues/02-whisperapp-vinext-build-needs-node-24.md`: `pnpm build:vinext` cannot run locally as set up.
- `issues/03-whisperapp-node-modules-behind-dev.md`: lint and typecheck failed until `pnpm install`.

## Also seen (the `make-logo` skill, not these repos)

- `fetch_photos.mjs`: Openverse answers 401 to a guest search, so the logo book had no photos.
- `fetch_arena.mjs`: a second pull into the same folder rewrites `manifest.json` with only that pull's items (an empty pull left `"items": []`).
- `package_logo.py`: the trademark sheet said the mark is "squares and rectangles" for an arc and a circle; fixed by hand in WhisperAPP `brand/trademark-search.md`.
