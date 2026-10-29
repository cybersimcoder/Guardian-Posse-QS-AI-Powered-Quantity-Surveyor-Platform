#!/usr/bin/env bash
# Explicit native schema operation; never starts the Hub or provisions tools.
set -euo pipefail
if [[ "$#" -ne 1 || ( "$1" != "--check" && "$1" != "--apply" ) ]]; then
  echo "Usage: bash scripts/offline/pi-telemetry-schema.sh --check|--apply" >&2
  exit 2
fi
mode="$1"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if [[ "$(uname -s)" != Darwin ]]; then
  echo "This wrapper is for the native Mac Hub only; no changes made." >&2
  exit 2
fi
if [[ ! -f "$repo_root/.env.offline" || -L "$repo_root/.env.offline" ]]; then
  echo "Existing non-symlink .env.offline required; do not create or copy credentials." >&2
  exit 2
fi
cd "$repo_root"
set -a
source "$repo_root/.env.offline"
set +a
if [[ -z "${DATABASE_URL:-}" && -z "${PGHOST:-}" ]]; then
  echo "Existing database connection configuration is missing; no changes made." >&2
  exit 2
fi
exec pnpm --filter @workspace/api-server exec tsx src/scripts/bootstrapPiTelemetry.ts "$mode"
