#!/bin/sh
# Ticket 12: renders every window with the four earlier harnesses (header and first-run setup,
# Ask and Listen, Ask's model chip and context ring, Settings / Plan / recovery toast / Screenshot)
# from one built renderer.
#
#   sh .scratch/kosmos-ui/cleanup-proof/shoot-all.sh <renderer dir> <label>
#
# Run it on dev's build ("before") and on the branch's build ("after"), then `compare.mjs`.
set -e
here=$(cd "$(dirname "$0")" && pwd)
proofs=$(dirname "$here")
renderer=$1
label=$2
if [ -z "$renderer" ] || [ -z "$label" ]; then
  echo "usage: shoot-all.sh <renderer dir> <label>"
  exit 2
fi
node "$proofs/header-proof/measure.mjs" "$renderer" "$label" "$here/shots/header"
node "$proofs/ask-listen-proof/shoot.mjs" "$renderer" "$label" "$here/shots/ask-listen"
node "$proofs/ask-context-proof/shoot.mjs" "$renderer" "$label" "$here/shots/ask-context"
node "$proofs/small-windows-proof/measure.mjs" "$renderer" "$label" "$here/shots/small-windows"
