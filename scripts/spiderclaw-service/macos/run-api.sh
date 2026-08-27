#!/usr/bin/env bash
# Verified launchd entrypoint for the separately delivered SpiderClaw runtime.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
runtime="${SPIDERCLAW_RUNTIME_DIR:-$here/../../runtime}"
if [ -f "$runtime/index.mjs" ]; then exec node "$runtime/index.mjs"; fi
if [ -f "$runtime/index.js" ]; then exec node "$runtime/index.js"; fi
printf 'SpiderClaw runtime entrypoint is absent (expected index.mjs or index.js)\n' >&2
exit 1