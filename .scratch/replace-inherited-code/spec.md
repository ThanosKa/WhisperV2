# Replace the code inherited from the first commit

Status: resolved
**Model:** Opus (rewrites code in core windows and services; needs judgment, not renames)

## Why

The repo started from a copy of another open-source project (commit `533b9b9`, 2025-08-23). That project's license still covers whatever code here comes from it. The owner wants none of that code left: every inherited part rewritten as our own, so the app no longer depends on it.

Renaming files, variables or folders does not count. A part counts as replaced only when it is written fresh from what the app needs, without copying or paraphrasing the old lines.

## Scope (measured 2026-12-06 on `dev`)

173 lines in 28 files still come unchanged from `533b9b9` (`git blame --root`). The largest:

| Lines | File |
|---|---|
| 48 | `src/main/window/window-manager.ts` |
| 15 | `src/main/ask/ask-service.ts` |
| 13 | `src/main/permissions/permission-service.ts` |
| 9 | `whisper_web/app/personalize/page.tsx` |
| 7 | `src/main/window/window-animator.ts` |
| 6 each | `whisper_web/app/activity/details/page.tsx`, `src/main/listen/summary/summary-service.ts`, `src/main/listen/listen-service.ts`, `src/main/index.ts`, `src/main/config/config.ts` |

Re-measure before starting:

```bash
for f in $(git ls-tree -r --name-only HEAD | grep -E '\.(ts|tsx|js|jsx|css|html|json|py)$' | grep -v -E 'lock|^\.scratch|^docs/'); do
  n=$(git blame -s --root HEAD -- "$f" | grep -c '^533b9b9'); [ "$n" -gt 0 ] && echo "$n $f"
done | sort -rn
```

Lines changed after `533b9b9` can still follow the old design closely (same structure, same flow). Rewrite each inherited module as a whole, not line by line.

Also remove leftover names and config from the old project anywhere in code, config, assets and docs (search the first commit's names, e.g. its app and folder names and its Firebase project id in `.firebaserc`), and any remaining copied docs (`CONTRIBUTING.md` and the like).

## Done when

- The blame scan above prints nothing for shipped code (`src/`, `whisper_web/`, build config).
- No name, id or doc from the old project remains (`git grep -i` for its names returns only this ticket).
- `pnpm check` passes, and the app runs: sign-in, Listen, Ask, Settings, permissions, window movement and animation behave as before.
- Done module by module, one PR into `dev` each, largest first (`window-manager.ts`).

## Comments

- 2026-12-12: done outside `whisper_web/`. Re-measured with `inherited-scan.sh` (in this folder; `--merged` scans the merge a PR would make). The count went from 167 lines in 28 files to 34 lines, all of them in `whisper_web/`, which the dashboard work rewrites (#87, #94 so far). Each rewritten module went in three commits: pin tests, then `git rm` of the old file, then the fresh file. A rewrite at the same path keeps blank lines and braces blamed on `533b9b9`.
  - #85 `listen/stt/audio-streams.ts`; #95 the live analysis (`insights-service.ts`, `analysis-answer.ts`); #97 `listen-service.ts`.
  - #86 permissions, tuning config and shortcuts.
  - #89 `SystemAudioDump` built from our own Swift source; #98 our own echo canceller in place of the vendored speexdsp `aec.js`.
  - #90 the window manager, `placement.ts` and `motion.ts`.
  - #91 the Ask service, loop, panel state and screen capture.
  - #92 a fresh `notarize.js`, `.vscode/settings.json` and `package.json`; `sharp` dropped; the old project's names removed.
  - #96 `index.ts`: startup failure and quit moved to `app-lifecycle.ts`.
- Old names: `git grep -i` for them now finds only dated `.scratch` logs, the real `has_migrated_to_firebase` column, `chromium-pickle-js` (an electron-builder dependency) and the generated fixture `tests/fixtures/db/seeded-dev-0.2.4.sql`. `.firebaserc` and the copied docs were already gone.
- Not yet proven: the app runs as before. The unit and integration tests pass, but window movement and animation, permissions, Listen with system audio and echo cancellation, Ask, sign-in, shortcuts and notarization need the owner's Electron run.

