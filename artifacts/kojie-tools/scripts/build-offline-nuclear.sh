#!/usr/bin/env bash
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/release/kojie-nuclear-suite-offline"
ARCHIVE="$ROOT/release/kojie-nuclear-suite-offline.tar.gz"

fail() {
  printf 'offline build failed: %s\n' "$1" >&2
  exit 1
}

rm -rf "$OUT" "$ARCHIVE" || fail "could not clean release output"
mkdir -p "$OUT" || fail "could not create release output"

(
  cd "$ROOT" || exit 1
  BASE_PATH=/ VITE_DESKTOP_OFFLINE=true pnpm exec vite build --config vite.config.ts --outDir "$OUT/public"
) || fail "Vite build did not complete"

cp "$ROOT/offline-nuclear/server.mjs" "$ROOT/offline-nuclear/README.txt" "$OUT/" ||
  fail "could not stage launcher and instructions"

(
  cd "$OUT" || exit 1
  find . -type f ! -name SHA256SUMS -print0 |
    sort -z |
    xargs -0 sha256sum > SHA256SUMS
  sha256sum -c SHA256SUMS >/dev/null
) || fail "checksum manifest verification failed"

tar -C "$ROOT/release" -czf "$ARCHIVE" "$(basename "$OUT")" ||
  fail "could not create release archive"

printf 'Offline package: %s\n' "$ARCHIVE"