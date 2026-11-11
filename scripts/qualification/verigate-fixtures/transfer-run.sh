#!/bin/sh
# Packet launcher: writes only a new, private result directory.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
ROOT=$(CDPATH= cd -- "$HERE/../../.." && pwd -P)
if [ "${1:-}" = "--verify-report" ]; then
  test "$#" -eq 2 || exit 64
  exec env -i PATH="$PATH" node --disable-warning=ExperimentalWarning --permission \
    --allow-fs-read="$HERE" --allow-fs-read="$ROOT/package.json" \
    --allow-fs-read="$ROOT/lib/nucleus-sdk/package.json" \
    --allow-fs-read="$ROOT/lib/nucleus-sdk/src/codec.ts" \
    --allow-fs-read="$ROOT/lib/nucleus-sdk/src/fastCodec.ts" \
    --allow-fs-read="$ROOT/lib/nucleus-sdk/src/codebookBuilder.ts" \
    --import="$HERE/guard.mjs" "$HERE/transfer-exercise.mjs" "$@"
fi
if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != "--require-isabelle" ]; }; then exit 64; fi
umask 077
OUT=$(mktemp -d "$HERE/results-XXXXXXXX")
rc=0
env -i PATH="$PATH" node --disable-warning=ExperimentalWarning --permission \
  --allow-fs-read="$HERE" --allow-fs-read="$ROOT/package.json" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/package.json" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/src/codec.ts" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/src/fastCodec.ts" \
  --allow-fs-read="$ROOT/lib/nucleus-sdk/src/codebookBuilder.ts" \
  --import="$HERE/guard.mjs" "$HERE/transfer-exercise.mjs" "$@" \
  > "$OUT/report.part" 2> "$OUT/SUMMARY.txt" || rc=$?
mv "$OUT/report.part" "$OUT/report.json"
cat "$OUT/SUMMARY.txt"
printf '\nRetained report: %s/report.json\nExit: %s (2 = blocked full-chain acceptance, not a passing installation)\n' "$OUT" "$rc"
exit "$rc"
