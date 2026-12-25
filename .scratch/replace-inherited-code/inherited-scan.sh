#!/usr/bin/env bash
# Prints "<lines> <file>" for every tracked text file with lines that git blame
# attributes to the first commit 533b9b9 (the spec's scan in
# .scratch/replace-inherited-code/spec.md).
#
#   inherited-scan.sh                 scan HEAD
#   inherited-scan.sh --merged [base] scan the merge commit that
#                                     `gh pr merge --merge` would make of HEAD
#                                     into base (default origin/dev), without
#                                     touching the work tree
#
# Run it from the repo root. A rewrite at the same path keeps blank lines and
# lone braces attributed to the old commit; remove the file in one commit and
# add the fresh one in the next, and the merged scan shows the file clean.
set -euo pipefail

rev=HEAD
if [ "${1:-}" = "--merged" ]; then
  base="${2:-origin/dev}"
  tree=$(git merge-tree --write-tree "$base" HEAD)
  rev=$(git commit-tree "$tree" -p "$base" -p HEAD -m "simulated merge")
fi

for f in $(git ls-tree -r --name-only "$rev" | grep -E '\.(ts|tsx|js|jsx|css|html|json|py)$' | grep -v -E 'lock|^\.scratch|^docs/'); do
  n=$(git blame -s --root "$rev" -- "$f" | grep -c '^533b9b9' || true)
  [ "$n" -gt 0 ] && echo "$n $f"
done | sort -rn
