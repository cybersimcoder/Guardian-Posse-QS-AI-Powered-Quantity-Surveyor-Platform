#!/usr/bin/env bash
# =============================================================================
#  first-boot-register.sh — Register this Pi node with the GP hub
#
#  Run automatically at the end of install.sh on first install.
#  Safe to re-run — idempotent: if the node is already registered it only
#  updates the last_seen timestamp.
#
#  Usage:
#    bash scripts/offline/first-boot-register.sh [--tier <home|enterprise|ot|nuclear>]
#    bash scripts/offline/first-boot-register.sh --local-only   # skip hub, register to local DB only
#
#  What it does:
#    1. Generates a stable UUID node ID (or reads the existing one from .env.offline)
#    2. Detects hostname, OS version, installed training packs
#    3. Registers with local GP API server (always)
#    4. If GP_RELAY_ID is set, also registers with gpcybersecurity.com hub
#    5. Seals a CRTA registration receipt and saves to .env.offline
# =============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env.offline"
LOG_PREFIX="  [register]"

LOCAL_ONLY=0
TIER_OVERRIDE=""
for arg in "$@"; do
  case "$arg" in
    --local-only) LOCAL_ONLY=1 ;;
    --tier) shift; TIER_OVERRIDE="$1" ;;
    --tier=*) TIER_OVERRIDE="${arg#--tier=}" ;;
  esac
done

log()  { printf '%s %s\n' "$LOG_PREFIX" "$1"; }
warn() { printf '%s !! %s\n' "$LOG_PREFIX" "$1"; }

# Load env
if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

API_PORT="${PORT:-8080}"
API_BASE="http://localhost:${API_PORT}/api"

# ── 1. Generate or read node ID ───────────────────────────────────────────────
if [ -n "${GP_NODE_ID:-}" ]; then
  NODE_ID="$GP_NODE_ID"
  log "Using existing node ID: $NODE_ID"
else
  # Generate a stable UUID based on machine-id (or random fallback)
  if [ -f /etc/machine-id ]; then
    NODE_ID="$(cat /etc/machine-id | sed 's/.\{8\}/&-/' | sed 's/.\{13\}/&-/' | sed 's/.\{18\}/&-/' | sed 's/.\{23\}/&-/' | cut -c1-36)"
  else
    NODE_ID="$(cat /proc/sys/kernel/random/uuid 2>/dev/null || python3 -c "import uuid; print(uuid.uuid4())" 2>/dev/null || date +%s%N | sha256sum | head -c 36)"
  fi
  log "Generated node ID: $NODE_ID"

  # Persist to .env.offline
  if grep -q "^GP_NODE_ID=" "$ENV_FILE" 2>/dev/null; then
    sed -i.bak "s|^GP_NODE_ID=.*|GP_NODE_ID=${NODE_ID}|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
  else
    printf 'GP_NODE_ID=%s\n' "$NODE_ID" >> "$ENV_FILE"
  fi
fi

# ── 2. Detect node metadata ───────────────────────────────────────────────────
HOSTNAME_VAL="$(hostname 2>/dev/null || echo "unknown")"
OS_VERSION="$(cat /etc/os-release 2>/dev/null | grep PRETTY_NAME | cut -d'"' -f2 || uname -sr)"

# Detect tier from env or pi-tier-config
TIER="${TIER_OVERRIDE:-${GP_PI_TIER:-home}}"
if [ -f "${REPO_ROOT}/scripts/offline/pi-tier-config.sh" ] && [ -z "$TIER_OVERRIDE" ]; then
  # shellcheck disable=SC1090
  TIER_DETECTED="$(source "${REPO_ROOT}/scripts/offline/pi-tier-config.sh" && echo "${PI_TIER:-home}" 2>/dev/null || true)"
  [ -n "$TIER_DETECTED" ] && TIER="$TIER_DETECTED"
fi

# Detect installed training packs
INSTALLED_PACKS="[]"
if command -v curl >/dev/null 2>&1; then
  PACKS_RESPONSE="$(curl -sf "${API_BASE}/fpe/training-packs" 2>/dev/null || echo "{}")"
  INSTALLED_PACKS="$(printf '%s' "$PACKS_RESPONSE" | python3 -c "
import json,sys
try:
  d=json.load(sys.stdin)
  packs=[p['packId'] for p in d.get('packs',[]) if p.get('isInstalled')]
  print(json.dumps(packs))
except: print('[]')
" 2>/dev/null || echo "[]")"
fi

log "Hostname: $HOSTNAME_VAL"
log "Tier:     $TIER"
log "OS:       $OS_VERSION"

# ── 3. Register with local API ────────────────────────────────────────────────
log "Registering with local GP API (${API_BASE})..."

# Wait for API to be ready (up to 30s)
for i in $(seq 1 30); do
  if curl -sf "http://localhost:${API_PORT}/health" >/dev/null 2>&1; then break; fi
  sleep 1
  if [ "$i" -eq 30 ]; then
    warn "API server not reachable — local registration skipped"
    LOCAL_REG_SKIPPED=1
  fi
done

LOCAL_REG_SKIPPED="${LOCAL_REG_SKIPPED:-0}"

if [ "$LOCAL_REG_SKIPPED" = 0 ]; then
  PAYLOAD="{\"nodeId\":\"${NODE_ID}\",\"hostname\":\"${HOSTNAME_VAL}\",\"tier\":\"${TIER}\",\"osVersion\":\"${OS_VERSION}\",\"installedPackIds\":${INSTALLED_PACKS}}"

  RESPONSE="$(curl -sf -X POST "${API_BASE}/pi/register" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD" 2>/dev/null || echo '{"ok":false}')"

  RECEIPT="$(printf '%s' "$RESPONSE" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('receipt',''))" 2>/dev/null || echo "")"

  if [ -n "$RECEIPT" ]; then
    log "Local registration receipt: $RECEIPT"
    # Persist receipt
    if grep -q "^GP_NODE_RECEIPT=" "$ENV_FILE" 2>/dev/null; then
      sed -i.bak "s|^GP_NODE_RECEIPT=.*|GP_NODE_RECEIPT=${RECEIPT}|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
    else
      printf 'GP_NODE_RECEIPT=%s\n' "$RECEIPT" >> "$ENV_FILE"
    fi
  else
    warn "Local registration did not return a receipt"
  fi
fi

# ── 4. Register with hub (if configured) ─────────────────────────────────────
if [ "$LOCAL_ONLY" = 1 ]; then
  log "Local-only mode — skipping hub registration"
elif [ -z "${GP_RELAY_ID:-}" ] || [ -z "${GP_RELAY_JWT_SECRET:-}" ]; then
  log "Hub credentials not set — skipping remote registration (local-only mode)"
  log "  To enable hub sync: set GP_RELAY_ID and GP_RELAY_JWT_SECRET in .env.offline"
else
  HUB_URL="${HUB_REGISTRATION_URL:-https://gpcybersecurity.com/api/pi/register}"
  log "Registering with hub at $HUB_URL ..."

  HUB_PAYLOAD="{\"nodeId\":\"${NODE_ID}\",\"hostname\":\"${HOSTNAME_VAL}\",\"tier\":\"${TIER}\",\"relayId\":\"${GP_RELAY_ID}\",\"osVersion\":\"${OS_VERSION}\"}"

  HUB_RESPONSE="$(curl -sf -X POST "$HUB_URL" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer ${GP_RELAY_JWT_SECRET}" \
    -d "$HUB_PAYLOAD" \
    --max-time 15 \
    2>/dev/null || echo '{"ok":false,"error":"hub unreachable"}')"

  HUB_OK="$(printf '%s' "$HUB_RESPONSE" | python3 -c "import json,sys; print(json.load(sys.stdin).get('ok','false'))" 2>/dev/null || echo "false")"

  if [ "$HUB_OK" = "True" ] || [ "$HUB_OK" = "true" ]; then
    log "Hub registration successful"
  else
    warn "Hub registration failed (hub may be unreachable — this is OK for air-gapped deployments)"
    warn "Response: $(printf '%s' "$HUB_RESPONSE" | head -c 200)"
  fi
fi

log "Node registration complete."
log "  Node ID: $NODE_ID"
[ -n "${RECEIPT:-}" ] && log "  Receipt: $RECEIPT"
