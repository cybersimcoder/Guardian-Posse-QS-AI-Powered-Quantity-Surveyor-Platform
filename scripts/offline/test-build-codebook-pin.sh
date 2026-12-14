#!/usr/bin/env bash
# Regression test for scripts/offline/build-codebook.sh digest pinning and
# install.sh / install-mac-hub.sh wiring.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# 1. Syntax check all touched installer scripts
bash -n \
  "$REPO_ROOT/scripts/offline/build-codebook.sh" \
  "$REPO_ROOT/scripts/offline/install.sh" \
  "$REPO_ROOT/scripts/offline/install-mac-hub.sh"

# 2. Verify build-codebook.sh --pin-env --env-file writes both NUCLEUS_CODEBOOK_PATH
#    and the exact 64-char NUCLEUS_CODEBOOK_APPROVED_DIGEST while preserving other keys
ENV_TEST="$TMP_DIR/.env.offline"
printf 'PORT=18080\nCUSTOM_KEEP=yes\nNUCLEUS_CODEBOOK_APPROVED_DIGEST=stale\n' > "$ENV_TEST"
chmod 600 "$ENV_TEST"

# Run build-codebook.sh pointing at our temp env file; restore any pre-existing .nucleus/codebook.json
ORIG_CB=""
if [ -f "$REPO_ROOT/.nucleus/codebook.json" ]; then
  ORIG_CB="$TMP_DIR/orig-codebook.json"
  cp "$REPO_ROOT/.nucleus/codebook.json" "$ORIG_CB"
fi
restore_cb() {
  if [ -n "$ORIG_CB" ]; then
    cp "$ORIG_CB" "$REPO_ROOT/.nucleus/codebook.json"
  else
    rm -f "$REPO_ROOT/.nucleus/codebook.json"
  fi
}
trap 'restore_cb; rm -rf "$TMP_DIR"' EXIT

bash "$REPO_ROOT/scripts/offline/build-codebook.sh" --pin-env --env-file "$ENV_TEST" >/dev/null

ACTUAL_DIGEST="$(node -e "console.log(JSON.parse(require('fs').readFileSync('$REPO_ROOT/.nucleus/codebook.json','utf8')).artifactDigest)")"
[[ "$ACTUAL_DIGEST" =~ ^[a-f0-9]{64}$ ]] || { echo "FAIL: invalid artifactDigest '$ACTUAL_DIGEST'" >&2; exit 1; }

grep -qx 'PORT=18080' "$ENV_TEST" || { echo "FAIL: PORT was lost" >&2; exit 1; }
grep -qx 'CUSTOM_KEEP=yes' "$ENV_TEST" || { echo "FAIL: CUSTOM_KEEP was lost" >&2; exit 1; }
grep -qx "NUCLEUS_CODEBOOK_PATH=$REPO_ROOT/.nucleus/codebook.json" "$ENV_TEST" || { echo "FAIL: NUCLEUS_CODEBOOK_PATH not pinned" >&2; exit 1; }
grep -qx "NUCLEUS_CODEBOOK_APPROVED_DIGEST=$ACTUAL_DIGEST" "$ENV_TEST" || { echo "FAIL: NUCLEUS_CODEBOOK_APPROVED_DIGEST not pinned to exact digest" >&2; exit 1; }
COUNT_DIGEST="$(grep -c '^NUCLEUS_CODEBOOK_APPROVED_DIGEST=' "$ENV_TEST")"
[ "$COUNT_DIGEST" -eq 1 ] || { echo "FAIL: expected 1 digest line, got $COUNT_DIGEST" >&2; exit 1; }

# 3. Verify --no-pin-env does NOT modify the env file
ENV_NOPIN="$TMP_DIR/.env.nopin"
printf 'PORT=18080\n' > "$ENV_NOPIN"
bash "$REPO_ROOT/scripts/offline/build-codebook.sh" --no-pin-env --env-file "$ENV_NOPIN" >/dev/null
if grep -q '^NUCLEUS_CODEBOOK_APPROVED_DIGEST=' "$ENV_NOPIN"; then
  echo "FAIL: --no-pin-env unexpectedly modified env file" >&2
  exit 1
fi

# 4. Verify install.sh and install-mac-hub.sh both invoke build-codebook.sh --pin-env
grep -q 'build-codebook.sh" --pin-env --env-file' "$REPO_ROOT/scripts/offline/install.sh" || { echo "FAIL: install.sh missing build-codebook --pin-env" >&2; exit 1; }
grep -q 'build-codebook.sh" --pin-env --env-file' "$REPO_ROOT/scripts/offline/install-mac-hub.sh" || { echo "FAIL: install-mac-hub.sh missing build-codebook --pin-env" >&2; exit 1; }

echo "PASS: build-codebook.sh digest pinning & installer wiring verified (digest=$ACTUAL_DIGEST)"
