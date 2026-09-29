#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
function_body="$(sed -n '/^assert_hub_document_store() {/,/^}/p' "$repo_root/scripts/offline/install-mac-hub.sh")"
[ -n "$function_body" ] || { echo "Document-store assertion missing" >&2; exit 1; }

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
LOCAL_HUB_DIR="$scratch"
REAL_USER="test-hub"
HUB_SERVICE_GROUP="test-group"

# macOS stat -f is not available on Linux. Stub just its owner/mode responses
# so this runs the exact installer function, including its shell test syntax.
stat() {
  if [ "$1" = "-f" ]; then
    case "$2" in
      '%Su:%Sg') printf '%s:%s\n' "$REAL_USER" "$HUB_SERVICE_GROUP" ;;
      '%Lp') printf '700\n' ;;
      *) return 1 ;;
    esac
    return
  fi
  command stat "$@"
}
die() { echo "$*" >&2; exit 1; }
ok() { :; }

eval "$function_body"
assert_hub_document_store
echo "Mac Hub document-store assertion: PASS"