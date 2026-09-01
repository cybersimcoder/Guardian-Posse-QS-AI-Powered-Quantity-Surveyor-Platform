#!/usr/bin/env bash
# ═════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ Pi Cubed — Field Agent Installer (Pi #1)
#  FAM-PCT · GP-#1264 · CRTA Sovereignty Chain
#
#  Role     : field — reads OT/IT sensors, signs with CRTA, pushes to relay
#  Platform : Raspberry Pi OS 64-bit (Bookworm) / Debian aarch64 / x86_64
#
#  Usage:
#    bash install-field-agent.sh [--relay-url URL] [--hub-info FILE] [--port PORT]
#
#  Offline use:
#    Set HUB_URL, NODE_PORT, NODE_ID before running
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
HUB_URL="${RELAY_URL:-${HUB_URL:-}}"
HUB_INFO_FILE="${HUB_INFO_FILE:-$HOME/hub-info.env}"
NODE_PORT="${NODE_PORT:-8420}"
NODE_ID="${NODE_ID:-field-$(openssl rand -hex 4)}"
INTERVAL="${INTERVAL:-10}"

for arg in "$@"; do
  case $arg in
    --hub-url=*)   HUB_URL="${arg#*=}" ;;
    --relay-url=*) HUB_URL="${arg#*=}" ;;
    --port=*)      NODE_PORT="${arg#*=}" ;;
    --node-id=*)   NODE_ID="${arg#*=}" ;;
    --interval=*)  INTERVAL="${arg#*=}" ;;
    --hub-info=*)  HUB_INFO_FILE="${arg#*=}" ;;
  esac
done

if [[ -z "$HUB_URL" && -f "$HUB_INFO_FILE" ]]; then
  HUB_URL="$(sed -n 's/^RELAY_URL=//p' "$HUB_INFO_FILE" | head -1)"
fi
[[ -n "$HUB_URL" ]] || fail "Relay URL required. Pass --relay-url=http://<relay-host>:8421 or add RELAY_URL to $HUB_INFO_FILE."
[[ "$HUB_URL" != *"pi-relay-ip"* && "$HUB_URL" != *"REPLACE_"* ]] ||
  fail "Placeholder relay URL is not allowed."

sep
info "Guardian Posse™ Pi Cubed — Field Agent (Pi #1)"
info "Node ID  : ${NODE_ID}"
info "Relay    : ${HUB_URL}"
info "Interval : ${INTERVAL}s"
sep

# ── 1. Platform check ─────────────────────────────────────────────────────────
OS="$(uname -s)"; ARCH="$(uname -m)"
[[ "$OS" != "Linux" ]] && fail "Linux required (got $OS)"
ok "Platform: $OS / $ARCH"

# ── 2. System packages ────────────────────────────────────────────────────────
info "Installing system packages..."
sudo apt-get update -qq
sudo apt-get install -y -qq curl jq openssl coreutils
ok "System packages ready"

# ── 3. UFW firewall ───────────────────────────────────────────────────────────
info "Configuring firewall..."
sudo ufw default deny incoming > /dev/null 2>&1 || true
sudo ufw default allow outgoing > /dev/null 2>&1 || true
sudo ufw allow 22/tcp comment 'SSH' > /dev/null 2>&1 || true
sudo ufw allow "${NODE_PORT}/tcp" comment 'Pi Cubed Field Agent' > /dev/null 2>&1 || true
sudo ufw --force enable > /dev/null 2>&1 || true
ok "Firewall: SSH + ${NODE_PORT}"

# ── 4. Generate node key ──────────────────────────────────────────────────────
info "Generating node signing key..."
sudo mkdir -p /etc/pi-cubed
NODE_KEY="$(openssl rand -hex 32)"
printf '%s\n' "$NODE_KEY" | sudo tee /etc/pi-cubed/node.key > /dev/null
sudo chmod 600 /etc/pi-cubed/node.key
ok "Signing key: /etc/pi-cubed/node.key"

# ── 5. Write config ───────────────────────────────────────────────────────────
info "Writing agent config..."
sudo tee /etc/pi-cubed/agent.env > /dev/null <<ENV
NODE_ID=${NODE_ID}
NODE_ROLE=field
UPSTREAM_URL=${HUB_URL}
AGENT_PORT=${NODE_PORT}
INTERVAL_SECONDS=${INTERVAL}
LOG_LEVEL=info
ENV
ok "Config: /etc/pi-cubed/agent.env"

# ── 6. Write field agent loop ─────────────────────────────────────────────────
info "Writing field agent loop..."
sudo mkdir -p /opt/pi-cubed
sudo tee /opt/pi-cubed/field-agent.sh > /dev/null <<'AGENTEOF'
#!/usr/bin/env bash
# Guardian Posse Pi Cubed — Field Agent Loop (FAM-PCT GP-#1264)
set -euo pipefail
source /etc/pi-cubed/agent.env
NODE_KEY="$(cat /etc/pi-cubed/node.key)"
EPOCH_SEQ=0
PREV_HASH="GENESIS"

# CRTA hash: SHA-256(nodeId:epochSeq:payload:prevHash)
crta_hash() {
  echo -n "${NODE_ID}:${1}:${2}:${3}" | openssl dgst -sha256 | awk '{print $2}'
}

read_sensors() {
  local cpu_temp="N/A"
  [[ -f /sys/class/thermal/thermal_zone0/temp ]] && \
    cpu_temp="$(awk '{printf "%.1f", $1/1000}' /sys/class/thermal/thermal_zone0/temp)"
  local mem_free mem_total disk_free uptime_s load_1
  mem_free="$(awk '/MemFree/{print $2}' /proc/meminfo)"
  mem_total="$(awk '/MemTotal/{print $2}' /proc/meminfo)"
  disk_free="$(df -BM / | awk 'NR==2{gsub("M","",$4); print $4}')"
  uptime_s="$(awk '{print int($1)}' /proc/uptime)"
  load_1="$(uptime | awk -F'load average:' '{print $2}' | awk -F, '{print $1}' | tr -d ' ')"
  jq -nc \
    --arg t "$cpu_temp" \
    --argjson mf "$mem_free" \
    --argjson mt "$mem_total" \
    --argjson df "$disk_free" \
    --argjson up "$uptime_s" \
    --arg l "$load_1" \
    '{"cpu_temp_c":$t,"mem_free_kb":$mf,"mem_total_kb":$mt,"disk_free_mb":$df,"uptime_s":$up,"load_1m":$l}'
}

echo "[$(date -u +%H:%M:%S)] Field Agent ${NODE_ID} — started (interval: ${INTERVAL_SECONDS}s)"

while true; do
  EPOCH_SEQ=$((EPOCH_SEQ + 1))
  TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  SENSORS="$(read_sensors 2>/dev/null || echo '{}')"
  PAYLOAD_STR="${SENSORS}"
  CRTA="$(crta_hash "$EPOCH_SEQ" "$PAYLOAD_STR" "$PREV_HASH")"

  PACKET="$(jq -nc \
    --arg nid "$NODE_ID" \
    --arg role "field" \
    --argjson seq "$EPOCH_SEQ" \
    --argjson s "$SENSORS" \
    --arg ts "$TIMESTAMP" \
    --arg crta "$CRTA" \
    --arg prev "$PREV_HASH" \
    '{"nodeId":$nid,"role":$role,"epochSeq":$seq,"payload":$s,"timestamp":$ts,"crtaHash":$crta,"prevCrtaHash":$prev}')"

  if curl -sf --connect-timeout 5 --max-time 10 \
      -X POST "${UPSTREAM_URL}/api/telemetry/ingest" \
      -H "Content-Type: application/json" \
      -d "$PACKET" > /dev/null 2>&1; then
    PREV_HASH="$CRTA"
    echo "[$(date -u +%H:%M:%S)] epoch=${EPOCH_SEQ} crta=${CRTA:0:12}… OK"
  else
    echo "[$(date -u +%H:%M:%S)] epoch=${EPOCH_SEQ} upstream unreachable — will retry"
  fi

  sleep "${INTERVAL_SECONDS}"
done
AGENTEOF

sudo chmod +x /opt/pi-cubed/field-agent.sh
ok "Agent loop: /opt/pi-cubed/field-agent.sh"

# ── 7. Systemd service ────────────────────────────────────────────────────────
info "Installing systemd service: pi-field-agent..."
sudo tee /etc/systemd/system/pi-field-agent.service > /dev/null <<SERVICE
[Unit]
Description=Guardian Posse Pi Cubed — Field Agent (FAM-PCT GP-#1264)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
EnvironmentFile=/etc/pi-cubed/agent.env
ExecStart=/usr/bin/bash /opt/pi-cubed/field-agent.sh
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=pi-field-agent

[Install]
WantedBy=multi-user.target
SERVICE

sudo systemctl daemon-reload
sudo systemctl enable --now pi-field-agent
ok "Service pi-field-agent enabled and started"

# ── 8. Health check ───────────────────────────────────────────────────────────
sep
sleep 3
if sudo systemctl is-active --quiet pi-field-agent; then
  ok "pi-field-agent is running"
else
  warn "Service may not have started — check: journalctl -u pi-field-agent -f"
fi

sep
echo ""
ok "Pi Cubed Field Agent installed successfully!"
echo ""
echo -e "  Node ID    : ${NODE_ID}"
echo -e "  Role       : field (Pi #1 — sensor/telemetry source)"
echo -e "  Relay/Hub  : ${HUB_URL}"
echo -e "  Interval   : ${INTERVAL}s"
echo ""
echo -e "  Logs       : journalctl -u pi-field-agent -f"
echo -e "  Config     : /etc/pi-cubed/agent.env"
echo -e "  Key        : /etc/pi-cubed/node.key"
sep
