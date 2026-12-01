# `pnpm build:vinext` needs Node 24, the shell gives 26

Status: resolved

Superseded by the home repo's `.scratch/node-setup/spec.md` (one Node 26 and pnpm 12 setup for every project).

## What happens

WhisperAPP's `CLAUDE.md` asks for `pnpm build:vinext` on Node `^24.22` before calling a change done; CI and deploy run it on `24.22.2`. In a plain shell `node` is Homebrew's 26.13.1, so the production Worker build was not run for #86 (the logo change). `pnpm build` (Next) passed.

`fnm` already has 24.22.2 set as default, but `/opt/homebrew/bin` comes before it on `PATH`, so it never takes effect.

## To try

```sh
cd WhisperAPP
fnm exec --using 24.22.2 pnpm build:vinext
```

If that works, a `.node-version` (or `.nvmrc`) with `24.22.2` in WhisperAPP and fnm's `--use-on-cd` would pick the right Node per repo: 24 here, 26 in WhisperV2 (its `.nvmrc`).

## Comments
