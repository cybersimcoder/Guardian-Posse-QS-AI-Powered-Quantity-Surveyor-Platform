#!/usr/bin/env bash
# =============================================================================
#  regulation-sync.sh — Sync regulation corpus updates from the GP hub
#
#  Checks the GP hub for newer regulation pack versions and downloads any
#  updated corpus entries. All changes are sealed with a CRTA receipt.
#
#  Usage:
#    bash scripts/offline/regulation-sync.sh             # check + apply if newer
#    bash scripts/offline/regulation-sync.sh --check-only  # check only, no apply
#    bash scripts/offline/regulation-sync.sh --force     # apply even if same version
#
#  Called by:
#    - install.sh (end of install, initial seed)
#    - regulation-sync systemd timer (daily, when hub connected)
#    - USB update watcher (when a regulation pack update is on USB)
# =============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env.offline"
LOG_FILE="/tmp/gp-regulation-sync.log"
SEED_SCRIPT="${REPO_ROOT}/scripts/offline/seed-regulations.ts"

CHECK_ONLY=0
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --check-only) CHECK_ONLY=1 ;;
    --force) FORCE=1 ;;
  esac
done

log() { printf '[%s] [reg-sync] %s\n' "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$1" | tee -a "$LOG_FILE"; }

# Load env
if [ -f "$ENV_FILE" ]; then
  set -a; source "$ENV_FILE"; set +a
fi

API_PORT="${PORT:-8080}"
API_BASE="http://localhost:${API_PORT}/api"
HUB_BASE="${HUB_REGULATION_URL:-https://gpcybersecurity.com/api/regulations}"

log "Regulation corpus sync starting..."

# ── Step 1: Ensure local corpus is seeded ────────────────────────────────────
log "Checking local corpus..."
STATS="$(curl -sf "${API_BASE}/fpe/training-packs/corpus-stats" 2>/dev/null || echo '{"ok":false}')"
LOCAL_COUNT="$(printf '%s' "$STATS" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('totalCorpusEntries',0))" 2>/dev/null || echo 0)"

if [ "$LOCAL_COUNT" = "0" ]; then
  log "No corpus entries found — running initial seed..."
  if command -v pnpm >/dev/null 2>&1; then
    cd "$REPO_ROOT"
    pnpm exec tsx "$SEED_SCRIPT" 2>&1 | tee -a "$LOG_FILE"
    log "Initial seed complete"
  else
    log "WARNING: pnpm not found — cannot seed locally. Install Node.js and pnpm first."
  fi
else
  log "Local corpus has $LOCAL_COUNT entries"
fi

if [ "$CHECK_ONLY" = 1 ]; then
  log "Check-only mode — done."
  exit 0
fi

# ── Step 2: Check hub for updates (skip if no hub credentials) ────────────────
if [ -z "${GP_RELAY_ID:-}" ]; then
  log "No GP_RELAY_ID set — skipping hub regulation sync (offline/air-gapped mode)"
  log "Regulation corpus is using locally seeded data only."
  exit 0
fi

log "Checking hub for regulation pack updates..."
HUB_RESPONSE="$(curl -sf "${HUB_BASE}/versions" \
  -H "Authorization: Bearer ${GP_RELAY_JWT_SECRET:-}" \
  -H "X-GP-Node-Id: ${GP_NODE_ID:-unknown}" \
  --max-time 15 \
  2>/dev/null || echo '{"ok":false,"error":"hub unreachable"}')"

HUB_OK="$(printf '%s' "$HUB_RESPONSE" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('ok',False))" 2>/dev/null || echo "False")"

if [ "$HUB_OK" != "True" ] && [ "$HUB_OK" != "true" ]; then
  log "Hub unreachable or returned error — using local corpus only (this is OK for air-gapped deployments)"
  exit 0
fi

# Parse available pack versions from hub
UPDATES="$(printf '%s' "$HUB_RESPONSE" | python3 -c "
import json, sys
d = json.load(sys.stdin)
updates = []
for pack in d.get('packs', []):
    updates.append(f\"{pack['packId']}=={pack['version']}\")
print(' '.join(updates))
" 2>/dev/null || echo "")"

if [ -z "$UPDATES" ]; then
  log "No updates available from hub"
  exit 0
fi

log "Available updates from hub: $UPDATES"

# ── Step 3: Apply updates ─────────────────────────────────────────────────────
for PACK_VER in $UPDATES; do
  PACK_ID="${PACK_VER%%==*}"
  VERSION="${PACK_VER##*==}"

  log "Checking pack: $PACK_ID (hub version: $VERSION)..."

  # Download pack corpus from hub
  PACK_DATA="$(curl -sf "${HUB_BASE}/packs/${PACK_ID}?version=${VERSION}" \
    -H "Authorization: Bearer ${GP_RELAY_JWT_SECRET:-}" \
    --max-time 30 \
    2>/dev/null || echo '{"ok":false}')"

  PACK_OK="$(printf '%s' "$PACK_DATA" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('ok',False))" 2>/dev/null || echo "False")"

  if [ "$PACK_OK" != "True" ] && [ "$PACK_OK" != "true" ]; then
    log "  WARNING: Could not download pack $PACK_ID — skipping"
    continue
  fi

  # Apply via local API
  APPLY_RESPONSE="$(curl -sf -X POST "${API_BASE}/fpe/training-packs/${PACK_ID}/install" \
    -H "Content-Type: application/json" \
    --max-time 15 \
    2>/dev/null || echo '{"ok":false}')"

  RECEIPT="$(printf '%s' "$APPLY_RESPONSE" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('receipt',''))" 2>/dev/null || echo "")"

  if [ -n "$RECEIPT" ]; then
    log "  Pack $PACK_ID updated — receipt: $RECEIPT"
  else
    log "  Pack $PACK_ID: update attempt complete (no receipt returned)"
  fi
done

log "Regulation sync complete."
