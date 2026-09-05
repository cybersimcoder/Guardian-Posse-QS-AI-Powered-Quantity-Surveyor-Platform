#!/usr/bin/env bash
set -euo pipefail
INSTALL_DIR="${QGX_INSTALL_DIR:-/opt/quadradisic-governor/current}"
NODE_BIN="${QGX_NODE:-$(command -v node || true)}"
[ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ] || { echo "Node runtime is unavailable." >&2; exit 1; }
[ -f "$INSTALL_DIR/dist/server.cjs" ] || { echo "Quadradisic runtime is absent." >&2; exit 1; }
exec "$NODE_BIN" "$INSTALL_DIR/dist/server.cjs"