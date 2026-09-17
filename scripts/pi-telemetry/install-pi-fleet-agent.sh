#!/usr/bin/env bash
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "run as root" >&2; exit 1; }
API="" ROLE="sovereign" NODE_ID=""
while (($#)); do case "$1" in
  --api-url) API="$2"; shift 2 ;; --role) ROLE="$2"; shift 2 ;;
  --node-id) NODE_ID="$2"; shift 2 ;; *) echo "unknown option: $1" >&2; exit 2 ;; esac; done
[[ "$ROLE" == sovereign || "$ROLE" == pentest ]] || { echo "role must be sovereign or pentest" >&2; exit 2; }
[[ -n "$API" ]] || { echo "--api-url is required" >&2; exit 2; }
[[ -n "$NODE_ID" ]] || { [[ "$ROLE" == sovereign ]] && NODE_ID=pi1-sovereign || NODE_ID=pi2-pentesting; }
[[ "$NODE_ID" =~ ^[A-Za-z0-9._:-]{2,128}$ ]] || { echo "invalid node id" >&2; exit 2; }
install -d -o root -g root -m 700 /etc/pi-fleet /var/lib/pi-fleet /var/lib/pi-fleet/spool
install -o root -g root -m 755 "$(dirname "$0")/pi-fleet-agent.mjs" /usr/local/sbin/pi-fleet-agent
node - "$API" "$ROLE" "$NODE_ID" <<'NODE'
const fs=require("fs"); const [apiUrl,role,nodeId]=process.argv.slice(2);
const label=role==="sovereign"?"Sovereign Pi":"Pentesting Pi";
fs.writeFileSync("/etc/pi-fleet/agent.json",JSON.stringify({apiBaseUrl:apiUrl,nodeId,role,label})+"\n",{mode:0o600});
NODE
chmod 600 /etc/pi-fleet/agent.json
cat >/etc/systemd/system/pi-fleet-agent.service <<'UNIT'
[Unit]
Description=Guardian Posse signed Pi fleet telemetry
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
ExecStart=/usr/local/sbin/pi-fleet-agent run
User=root
Restart=always
RestartSec=10
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/pi-fleet /etc/pi-fleet
[Install]
WantedBy=multi-user.target
UNIT
chmod 644 /etc/systemd/system/pi-fleet-agent.service
echo "Paste the one-time ticket at the hidden prompt (expires in 30 minutes)."
read -r -s -p "Enrollment ticket: " ticket; echo
printf '%s' "$ticket" | /usr/local/sbin/pi-fleet-agent enroll --ticket-stdin
unset ticket
systemctl daemon-reload
systemctl enable --now pi-fleet-agent.service