#!/usr/bin/env bash
# Resolve the API build entry at runtime. New standalone bundles ship index.mjs;
# prior bundles used index.js, so this keeps upgrades safe without a second unit.
set -euo pipefail

INSTALL_DIR="${SPIDERCLAW_INSTALL_DIR:-/opt/spiderclaw}"
NODE_BIN="${SPIDERCLAW_NODE:-$(command -v node || true)}"
[ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ] || { echo "Node runtime is unavailable." >&2; exit 1; }
if [ -f "$INSTALL_DIR/dist/server.cjs" ]; then
  exec "$NODE_BIN" "$INSTALL_DIR/dist/server.cjs"
fi
if [ -f "$INSTALL_DIR/dist/index.mjs" ]; then
  exec "$NODE_BIN" "$INSTALL_DIR/dist/index.mjs"
fi
if [ -f "$INSTALL_DIR/dist/index.js" ]; then
  exec "$NODE_BIN" "$INSTALL_DIR/dist/index.js"
fi

echo "No API entry found at $INSTALL_DIR/dist/server.cjs, index.mjs, or index.js." >&2
exit 1