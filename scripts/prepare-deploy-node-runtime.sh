#!/bin/sh
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
OUT="$ROOT/deploy/node-runtime"
NODE_REAL="$(node -p 'process.execPath')"

case "$(uname -m)" in
  x86_64) LOADER_NAME="ld-linux-x86-64.so.2" ;;
  *)
    echo "Unsupported publish architecture for portable Node runtime: $(uname -m)" >&2
    exit 1
    ;;
esac

rm -rf "$OUT"
mkdir -p "$OUT/bin" "$OUT/lib"
cp -L --remove-destination "$NODE_REAL" "$OUT/bin/node"

ldd "$NODE_REAL" |
  awk '/=> \// {print $3} /ld-linux/ {for (i=1;i<=NF;i++) if ($i ~ /^\//) print $i}' |
  sort -u |
  while read -r library; do
    cp -L --remove-destination "$library" "$OUT/lib/$(basename "$library")"
  done

LOADER="$(
  ldd "$NODE_REAL" |
    awk '/ld-linux/ {for (i=1;i<=NF;i++) if ($i ~ /^\//) {print $i; exit}}'
)"

if [ -z "$LOADER" ]; then
  echo "Could not resolve the Node runtime loader." >&2
  exit 1
fi

cp -L --remove-destination "$LOADER" "$OUT/lib/$LOADER_NAME"

"$OUT/lib/$LOADER_NAME" \
  --library-path "$OUT/lib" \
  "$OUT/bin/node" \
  --version >/dev/null

echo "Prepared portable Node runtime at deploy/node-runtime."
node "$ROOT/scripts/prepare-deploy-pdf-tools.mjs"