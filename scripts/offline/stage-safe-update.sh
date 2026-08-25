#!/usr/bin/env bash
# Extract a verified update archive into private staging, then copy it into the
# live install only after every archive member passes safe-extract.py checks.
set -euo pipefail

ARCHIVE="${1:-}"
DESTINATION="${2:-}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXTRACTOR="${SCRIPT_DIR}/safe-extract.py"

[[ -n "$ARCHIVE" && -f "$ARCHIVE" ]] || { echo "SAFE-STAGE: archive missing" >&2; exit 1; }
[[ -n "$DESTINATION" && -d "$DESTINATION" ]] || { echo "SAFE-STAGE: destination missing" >&2; exit 1; }
[[ -f "$EXTRACTOR" ]] || { echo "SAFE-STAGE: safe extractor missing" >&2; exit 1; }

STAGE_PARENT="$(mktemp -d "${TMPDIR:-/tmp}/gp-update-stage.XXXXXX")"
STAGE_DIR="${STAGE_PARENT}/contents"
cleanup() { rm -rf "$STAGE_PARENT"; }
trap cleanup EXIT

python3 "$EXTRACTOR" "$ARCHIVE" "$STAGE_DIR" --strip-components 1 \
  --exclude=".env.offline" --exclude="*.log" --exclude="backup-*" \
  --exclude=".pi-bundle-cache.tar.gz" --exclude="gp-update-audit.log" \
  --exclude=".gp-pending-update.json"

# safe-extract rejects links and special files, so this copy cannot follow an
# archive-provided link outside the staging directory.
cp -pR "$STAGE_DIR"/. "$DESTINATION"/