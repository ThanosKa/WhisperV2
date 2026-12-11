#!/usr/bin/env bash
# Dashboard screenshot harness. Headless Chromium against the real Hono app.
#   run.sh [--build]            compare against baselines (fails on any pixel off by more than antialiasing noise)
#   run.sh update [--build]     rewrite baselines
# Other arguments go to Playwright, e.g. -g activity--empty --repeat-each 8.
# --build runs `pnpm build:web` first (whisper_web/out must be current).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
start=$SECONDS

mode=compare
build=0
extra=()
for arg in "$@"; do
  case "$arg" in
    update) mode=update ;;
    --build) build=1 ;;
    *) extra+=("$arg") ;;
  esac
done

cd "$root"
if [ "$build" = 1 ]; then
  nice -n 10 pnpm build:web
fi
[ -f whisper_web/out/index.html ] || { echo "whisper_web/out is missing: run with --build" >&2; exit 2; }

# The server runs the real createDashboardApp. electron's logger is swapped for a silent one;
# nothing else is stubbed, and better-sqlite3 is never loaded.
# The lockfile has no esbuild since #48, so fall back to a one-off pnpm dlx that leaves package.json alone.
if [ -x node_modules/.bin/esbuild ]; then
  esbuild=(node_modules/.bin/esbuild)
else
  esbuild=(pnpm dlx esbuild@0.28.2)
fi
"${esbuild[@]}" "$here/server.ts" --bundle --platform=node --format=esm \
  --target=node26 --packages=external --tsconfig="$here/tsconfig.json" \
  --alias:@/main/logger/logger="$here/stubs/logger.ts" \
  --outfile="$here/.build/server.mjs" --log-level=warning

SCREENS_PORT="$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
export SCREENS_PORT

args=(test -c "$here/playwright.config.ts")
if [ "$mode" = update ]; then
  rm -rf "$here/baselines"
  args+=(--update-snapshots=all)
fi

args+=(${extra[@]+"${extra[@]}"})
status=0
nice -n 10 node_modules/.bin/playwright "${args[@]}" || status=$?
echo "run.sh $mode: exit $status, $((SECONDS - start))s"
exit "$status"
