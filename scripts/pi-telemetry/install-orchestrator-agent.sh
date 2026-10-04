#!/usr/bin/env bash
# Minimal installer; bootstrap token is used once and never written to disk.
set -euo pipefail
: "${HUB_URL:?set HUB_URL}" "${PI_ENROLLMENT_TOKEN:?set PI_ENROLLMENT_TOKEN}"
NODE_ID="${NODE_ID:-$(cat /etc/machine-id)}"; ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
command -v node >/dev/null || { echo "approved Node runtime required for command approval validation" >&2; exit 1; }
[[ -f "$ROOT/pi-command-approval-guard.mjs" && ! -L "$ROOT/pi-command-approval-guard.mjs" ]] || {
  echo "trusted command approval guard is missing" >&2; exit 1;
}
resp="$(curl -fsS -H "x-pi-bootstrap-token: $PI_ENROLLMENT_TOKEN" -H 'content-type: application/json' \
  -d "$(jq -nc --arg node "$NODE_ID" --arg host "$(hostname)" '{nodeId:$node,hostname:$host}')" \
  "${HUB_URL%/}/api/pi/v1/enroll")"
cred="$(jq -er .credential <<<"$resp")"
sudo install -d -m 700 /etc/guardian-posse /var/lib/guardian-posse/orchestrator/outbox
sudo install -m 755 "$ROOT/gp-orchestrator-agent.sh" /usr/local/sbin/gp-orchestrator-agent
sudo install -m 755 "$ROOT/pi-command-approval-guard.mjs" /usr/local/sbin/pi-command-approval-guard.mjs
printf 'HUB_URL=%q\nNODE_ID=%q\nNODE_CREDENTIAL=%q\nPOLL_SECONDS=15\n' "$HUB_URL" "$NODE_ID" "$cred" |
  sudo tee /etc/guardian-posse/orchestrator.env >/dev/null
sudo chmod 600 /etc/guardian-posse/orchestrator.env
sudo tee /etc/systemd/system/gp-orchestrator-agent.service >/dev/null <<'EOF'
[Unit]
Description=Guardian Posse governed Pi orchestrator
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
ExecStart=/usr/local/sbin/gp-orchestrator-agent
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/guardian-posse/orchestrator
PrivateTmp=true
[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now gp-orchestrator-agent
echo "Enrolled $NODE_ID; outbound governed polling is active."