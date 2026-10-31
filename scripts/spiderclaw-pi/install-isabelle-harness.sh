#!/usr/bin/env bash
# Evaluation only: no JDK/package installation, signing, Hub changes or activation.
# The API download embeds the runner so the downloaded .sh remains standalone.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v node >/dev/null 2>&1 || { echo "Node.js 20+ is required." >&2; exit 1; }
exec node "$SCRIPT_DIR/isabelle-harness.mjs" --source-root "$SCRIPT_DIR/../.." "$@"
