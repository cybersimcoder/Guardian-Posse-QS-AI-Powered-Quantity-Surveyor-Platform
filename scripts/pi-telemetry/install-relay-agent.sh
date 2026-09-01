#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ Pi Cubed — Relay Gateway Installer (Pi #2)
#  FAM-PCT · GP-#1265 · CRTA Sovereignty Chain
#
#  Role     : relay — verifies CRTA, forwards to hub, local cache on disconnect
#  Platform : Raspberry Pi OS 64-bit (Bookworm) / Debian aarch64 / x86_64
#
#  Usage:
#    bash install-relay-agent.sh [--hub-url URL] [--hub-info FILE] [--port PORT]
#
#  Architecture: Pi #1 (field) → Pi #2 (relay) → API Server (hub)
# ═════════════════════════════════════════════════════════════════════════════
set -euo pipefail

RED='\033[0;31m'; GRN='\033[0;32m'; YEL='\033[1;33m'
CYN='\033[0;36m'; BLD='\033[1m'; RST='\033[0m'

ok()   { echo -e "${GRN}[PASS]${RST} $*"; }
fail() { echo -e "${RED}[FAIL]${RST} $*"; exit 1; }
info() { echo -e "${CYN}[INFO]${RST} $*"; }
warn() { echo -e "${YEL}[WARN]${RST} $*"; }
sep()  { echo -e "${BLD}─────────────────────────────────────────────────────${RST}"; }

# ── Defaults ──────────────────────────────────────────────────────────────────
HUB_URL="${HUB_URL:-}"
HUB_INFO_FILE="${HUB_INFO_FILE:-$HOME/hub-info.env}"
LISTEN_PORT="${LISTEN_PORT:-8421}"
NODE_ID="${NODE_ID:-relay-$(openssl rand -hex 4)}"
CACHE_MAX="${CACHE_MAX:-500}"

for arg in "$@"; do
  case $arg in
    --hub-url=*)   HUB_URL="${arg#*=}" ;;
    --port=*)      LISTEN_PORT="${arg#*=}" ;;
    --node-id=*)   NODE_ID="${arg#*=}" ;;
    --cache-max=*) CACHE_MAX="${arg#*=}" ;;
    --hub-info=*)  HUB_INFO_FILE="${arg#*=}" ;;
  esac
done

if [[ -z "$HUB_URL" && -f "$HUB_INFO_FILE" ]]; then
  HUB_URL="$(sed -n 's/^HUB_URL=//p' "$HUB_INFO_FILE" | head -1)"
fi
[[ -n "$HUB_URL" ]] || fail "Hub URL required. Copy hub-info.env to this Pi, set HUB_URL, or pass --hub-url=http://<hub-host>:8080."
[[ "$HUB_URL" != *"your-hub"* && "$HUB_URL" != *"REPLACE_"* ]] ||
  fail "Placeholder hub URL is not allowed."

sep
info "Guardian Posse™ Pi Cubed — Relay Gateway (Pi #2)"
info "Node ID   : ${NODE_ID}"
info "Hub URL   : ${HUB_URL}"
info "Listen    : :${LISTEN_PORT}"
info "Cache Max : ${CACHE_MAX} packets"
sep

# ── 1. Platform check ─────────────────────────────────────────────────────────
OS="$(uname -s)"; ARCH="$(uname -m)"
[[ "$OS" != "Linux" ]] && fail "Linux required (got $OS)"
ok "Platform: $OS / $ARCH"

# ── 2. System packages ────────────────────────────────────────────────────────
info "Installing system packages..."
sudo apt-get update -qq
sudo apt-get install -y -qq curl jq openssl coreutils netcat-openbsd
ok "System packages ready"

# ── 3. UFW firewall ───────────────────────────────────────────────────────────
info "Configuring firewall..."
sudo ufw default deny incoming > /dev/null 2>&1 || true
sudo ufw default allow outgoing > /dev/null 2>&1 || true
sudo ufw allow 22/tcp comment 'SSH' > /dev/null 2>&1 || true
sudo ufw allow "${LISTEN_PORT}/tcp" comment 'Pi Cubed Relay' > /dev/null 2>&1 || true
sudo ufw --force enable > /dev/null 2>&1 || true
ok "Firewall: SSH + ${LISTEN_PORT} (relay accept)"

# ── 4. Generate relay key ─────────────────────────────────────────────────────
info "Generating relay node key..."
sudo mkdir -p /etc/pi-cubed
RELAY_KEY="$(openssl rand -hex 32)"
printf '%s\n' "$RELAY_KEY" | sudo tee /etc/pi-cubed/relay.key > /dev/null
sudo chmod 600 /etc/pi-cubed/relay.key
ok "Relay key: /etc/pi-cubed/relay.key"

# ── 5. Write config ───────────────────────────────────────────────────────────
info "Writing relay config..."
sudo tee /etc/pi-cubed/relay.env > /dev/null <<ENV
NODE_ID=${NODE_ID}
NODE_ROLE=relay
HUB_URL=${HUB_URL}
LISTEN_PORT=${LISTEN_PORT}
CACHE_MAX=${CACHE_MAX}
INTERVAL_SECONDS=2
LOG_LEVEL=info
ENV
ok "Config: /etc/pi-cubed/relay.env"

# ── 6. Write relay loop ───────────────────────────────────────────────────────
info "Writing relay gateway..."
sudo mkdir -p /opt/pi-cubed /var/lib/pi-cubed/relay-cache

sudo tee /opt/pi-cubed/relay-agent.sh > /dev/null <<'RELAYEOF'
#!/usr/bin/env bash
# Guardian Posse Pi Cubed — Relay Gateway (FAM-PCT GP-#1265)
# Accepts packets from Pi #1 field agent, verifies CRTA, forwards to hub
set -euo pipefail
source /etc/pi-cubed/relay.env

CACHE_DIR="/var/lib/pi-cubed/relay-cache"
mkdir -p "$CACHE_DIR"
EPOCH_SEQ=0
PREV_HASH="GENESIS"

# CRTA verification
verify_crta() {
  local node_id="$1" seq="$2" payload="$3" prev_hash="$4" claimed_hash="$5"
  local derived
  derived="$(echo -n "${node_id}:${seq}:${payload}:${prev_hash}" | openssl dgst -sha256 | awk '{print $2}')"
  [[ "$derived" == "$claimed_hash" ]]
}

# Relay heartbeat emitter
emit_heartbeat() {
  EPOCH_SEQ=$((EPOCH_SEQ + 1))
  local ts payload crta
  ts="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  local cache_count
  cache_count="$(ls "$CACHE_DIR"/*.json 2>/dev/null | wc -l)"
  payload="{\"relay_heartbeat\":true,\"cache_depth\":${cache_count},\"timestamp\":\"${ts}\"}"
  crta="$(echo -n "${NODE_ID}:${EPOCH_SEQ}:${payload}:${PREV_HASH}" | openssl dgst -sha256 | awk '{print $2}')"

  local pkt
  pkt="$(jq -nc \
    --arg nid "$NODE_ID" \
    --argjson seq "$EPOCH_SEQ" \
    --argjson pl "$payload" \
    --arg crta "$crta" \
    --arg prev "$PREV_HASH" \
    '{"nodeId":$nid,"role":"relay","epochSeq":$seq,"payload":$pl,"crtaHash":$crta,"prevCrtaHash":$prev}')"

  if curl -sf --connect-timeout 5 --max-time 10 \
      -X POST "${HUB_URL}/api/telemetry/ingest" \
      -H "Content-Type: application/json" -d "$pkt" > /dev/null 2>&1; then
    PREV_HASH="$crta"
  fi
}

# Forward a packet to hub (or cache on failure)
forward_packet() {
  local pkt="$1"
  if curl -sf --connect-timeout 5 --max-time 15 \
      -X POST "${HUB_URL}/api/telemetry/ingest" \
      -H "Content-Type: application/json" -d "$pkt" > /dev/null 2>&1; then
    return 0
  else
    # Cache for later flush
    local cache_count
    cache_count="$(ls "$CACHE_DIR"/*.json 2>/dev/null | wc -l)"
    if (( cache_count < CACHE_MAX )); then
      echo "$pkt" > "${CACHE_DIR}/$(date +%s%N).json"
      echo "[$(date -u +%H:%M:%S)] RELAY cached (cache=${cache_count})"
    else
      echo "[$(date -u +%H:%M:%S)] RELAY cache full — dropping oldest"
      ls -t "$CACHE_DIR"/*.json 2>/dev/null | tail -1 | xargs rm -f
      echo "$pkt" > "${CACHE_DIR}/$(date +%s%N).json"
    fi
    return 1
  fi
}

# Flush cache when hub is reachable
flush_cache() {
  local files
  files=("$CACHE_DIR"/*.json)
  [[ -f "${files[0]}" ]] || return 0
  local count=0
  for f in "${files[@]}"; do
    [[ -f "$f" ]] || continue
    if curl -sf --connect-timeout 5 --max-time 15 \
        -X POST "${HUB_URL}/api/telemetry/ingest" \
        -H "Content-Type: application/json" -d "@$f" > /dev/null 2>&1; then
      rm -f "$f"
      count=$((count + 1))
    fi
  done
  (( count > 0 )) && echo "[$(date -u +%H:%M:%S)] RELAY flushed $count cached packets"
}

echo "[$(date -u +%H:%M:%S)] Relay Gateway ${NODE_ID} — started (port: ${LISTEN_PORT})"

# Start HTTP listener on LISTEN_PORT that accepts POST /api/telemetry/ingest
# Uses bash + nc for dependency-free operation; body is forwarded to hub
while true; do
  # Heartbeat + cache flush every INTERVAL_SECONDS
  emit_heartbeat
  flush_cache &

  # Accept single inbound connection, parse HTTP POST body, verify CRTA, forward
  {
    read -r method path _version || true
    headers=(); body=""
    content_length=0
    while IFS=$'\r' read -r line; do
      line="${line%%$'\r'}"
      [[ -z "$line" ]] && break
      headers+=("$line")
      if [[ "${line,,}" =~ ^content-length:\ *([0-9]+) ]]; then
        content_length="${BASH_REMATCH[1]}"
      fi
    done
    (( content_length > 0 )) && IFS= read -r -N "$content_length" body

    if [[ "$method" == "POST" && "$body" != "" ]]; then
      node_id="$(echo "$body" | jq -r '.nodeId // empty')"
      seq="$(echo "$body" | jq -r '.epochSeq // 0')"
      claimed_crta="$(echo "$body" | jq -r '.crtaHash // empty')"
      prev_crta="$(echo "$body" | jq -r '.prevCrtaHash // "GENESIS"')"
      payload_str="$(echo "$body" | jq -c '.payload // {}')"

      if [[ -n "$node_id" ]] && verify_crta "$node_id" "$seq" "$payload_str" "$prev_crta" "$claimed_crta"; then
        forward_packet "$body"
        printf 'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 27\r\n\r\n{"ok":true,"verified":true}'
        echo "[$(date -u +%H:%M:%S)] RELAY verified epoch=${seq} node=${node_id:0:12} crta=${claimed_crta:0:12}"
      else
        printf 'HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: 38\r\n\r\n{"ok":false,"error":"CRTA verify failed"}'
        echo "[$(date -u +%H:%M:%S)] RELAY CRTA FAIL epoch=${seq} node=${node_id:0:12}"
      fi
    else
      printf 'HTTP/1.1 200 OK\r\nContent-Length: 17\r\n\r\n{"ok":true,"r":1}'
    fi
  } | nc -l -p "$LISTEN_PORT" -q 1 2>/dev/null || true

  sleep "${INTERVAL_SECONDS}"
done
RELAYEOF

sudo chmod +x /opt/pi-cubed/relay-agent.sh
ok "Relay agent: /opt/pi-cubed/relay-agent.sh"

# ── 7. Systemd service ────────────────────────────────────────────────────────
info "Installing systemd service: pi-relay-agent..."
sudo tee /etc/systemd/system/pi-relay-agent.service > /dev/null <<SERVICE
[Unit]
Description=Guardian Posse Pi Cubed — Relay Gateway (FAM-PCT GP-#1265)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
EnvironmentFile=/etc/pi-cubed/relay.env
ExecStart=/usr/bin/bash /opt/pi-cubed/relay-agent.sh
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=pi-relay-agent

[Install]
WantedBy=multi-user.target
SERVICE

sudo systemctl daemon-reload
sudo systemctl enable --now pi-relay-agent
ok "Service pi-relay-agent enabled and started"

# ── 8. Health check ───────────────────────────────────────────────────────────
sep
sleep 3
if sudo systemctl is-active --quiet pi-relay-agent; then
  ok "pi-relay-agent is running"
else
  warn "Service may not have started — check: journalctl -u pi-relay-agent -f"
fi

sep
echo ""
ok "Pi Cubed Relay Gateway installed successfully!"
echo ""
echo -e "  Node ID    : ${NODE_ID}"
echo -e "  Role       : relay (Pi #2 — CRTA verification + forwarding)"
echo -e "  Listen     : :${LISTEN_PORT} (accepts from Pi #1 field agent)"
echo -e "  Hub        : ${HUB_URL}"
echo -e "  Cache dir  : /var/lib/pi-cubed/relay-cache"
echo -e "  Cache max  : ${CACHE_MAX} packets"
echo ""
echo -e "  Point Pi #1 field agent at: http://$(hostname -I | awk '{print $1}'):${LISTEN_PORT}"
echo ""
echo -e "  Logs       : journalctl -u pi-relay-agent -f"
echo -e "  Config     : /etc/pi-cubed/relay.env"
sep
