#!/bin/sh
# Builds src/renderer/assets/SystemAudioDump, the universal (arm64 + x86_64)
# macOS system audio capture binary, from native/system-audio-dump/main.swift.
# Needs the Xcode command line tools. Commit the binary with its source.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
source="$root/native/system-audio-dump/main.swift"
output="$root/src/renderer/assets/SystemAudioDump"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

for arch in arm64 x86_64; do
  xcrun swiftc -O -swift-version 6 -module-name SystemAudioDump \
    -target "$arch-apple-macos13.0" "$source" -o "$work/$arch"
done
lipo -create "$work/arm64" "$work/x86_64" -output "$output"
lipo -info "$output"
