#!/usr/bin/env bash
# Dashboard screenshot harness. Headless Chromium against the real Hono app, in light and dark.
#   run.sh [--build]            compare against baselines/ (light) and baselines-dark/ (dark, once it exists);
#                               fails on any pixel off by more than antialiasing noise
#   run.sh update [--build]     rewrite baselines/ and baselines-dark/
#   run.sh shoot <dir> [--build]  save every screen to <dir>/light/ and <dir>/dark/, compare nothing
#                               (side-by-side.mjs turns two such folders into one page)
#   run.sh serve [--build]      serve the dashboard on http://full.localhost:4455/ (SCREENS_PORT to change it)
#                               with a dev-only toggle at the bottom: Demo / Worst case / Empty / One / 1,000 rows
# Other arguments go to Playwright, e.g. -g activity--empty --repeat-each 8.
# --build runs `pnpm build:web` first (whisper_web/out must be current).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
start=$SECONDS

mode=compare
build=0
shoot_dir=""
extra=()
while [ "$#" -gt 0 ]; do
  case "$1" in
    update) mode=update ;;
    serve) mode=serve ;;
    shoot)
      mode=shoot
      shift
      [ "$#" -gt 0 ] || { echo "run.sh shoot needs a folder" >&2; exit 2; }
      shoot_dir="$(mkdir -p "$1" && cd "$1" && pwd)"
      ;;
    --build) build=1 ;;
    *) extra+=("$1") ;;
  esac
  shift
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
  --alias:@/main/db/now-seconds="$here/stubs/now-seconds.ts" \
  --outfile="$here/.build/server.mjs" --log-level=warning

if [ "$mode" = serve ]; then
  export SCREENS_PORT="${SCREENS_PORT:-4455}"
  echo "open http://full.localhost:$SCREENS_PORT/activity"
  SCREENS_TOGGLE=1 exec node "$here/.build/server.mjs"
fi

SCREENS_PORT="$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
export SCREENS_PORT

args=(test -c "$here/playwright.config.ts")
case "$mode" in
  update)
    rm -rf "$here/baselines" "$here/baselines-dark"
    args+=(--update-snapshots=all)
    ;;
  shoot)
    rm -rf "$shoot_dir/light" "$shoot_dir/dark"
    export SCREENS_SHOOT_DIR="$shoot_dir"
    ;;
  compare)
    # Dark has no baselines until the owner approves the first dark set (run.sh update).
    args+=(--project light)
    [ -d "$here/baselines-dark" ] && args+=(--project dark)
    ;;
esac

args+=(${extra[@]+"${extra[@]}"})
status=0
nice -n 10 node_modules/.bin/playwright "${args[@]}" || status=$?
echo "run.sh $mode: exit $status, $((SECONDS - start))s"
exit "$status"
