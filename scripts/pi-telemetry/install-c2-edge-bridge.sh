#!/usr/bin/env bash
# Root-installed, outbound-only bridge for existing Pi/RTOS nodes.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HUB_URL="" PROJECT_ID="" NODE_ID="$(cat /etc/machine-id 2>/dev/null || hostname)" API_KEY="" BUILD_SHA256="" INTERVAL=30
CAPABILITIES="ACTIVITY_LEDGER,HEARTBEAT,PI_BINDING_ELIGIBLE"
action="install"
while (($#)); do case "$1" in
  install|update|uninstall|status) action="$1"; shift ;;
  --hub-url) HUB_URL="$2"; shift 2 ;; --project-id) PROJECT_ID="$2"; shift 2 ;; --node-id) NODE_ID="$2"; shift 2 ;;
  --api-key) API_KEY="$2"; shift 2 ;; --software-build-sha256) BUILD_SHA256="$2"; shift 2 ;;
  --heartbeat-seconds) INTERVAL="$2"; shift 2 ;; --capabilities) CAPABILITIES="$2"; shift 2 ;;
  *) echo "unknown argument: $1" >&2; exit 2 ;; esac; done
[[ $action == uninstall ]] && { sudo systemctl disable --now gp-c2-edge-bridge.service 2>/dev/null || true; sudo rm -f /etc/systemd/system/gp-c2-edge-bridge.service /usr/local/sbin/gp-c2-edge-bridge; sudo systemctl daemon-reload; exit 0; }
[[ $action == status ]] && exec sudo /usr/local/sbin/gp-c2-edge-bridge status
[[ -n $HUB_URL && $PROJECT_ID =~ ^[1-9][0-9]*$ && $NODE_ID =~ ^[A-Za-z0-9_.:-]{3,48}$ && $API_KEY && $BUILD_SHA256 =~ ^[A-Fa-f0-9]{64}$ && $INTERVAL =~ ^[0-9]+$ && $INTERVAL -ge 5 && $INTERVAL -le 3600 ]] || { echo "hub URL, project ID, node ID, API key, build SHA-256 and interval (5-3600) required" >&2; exit 2; }
safe_path() { [[ ! -e "$1" && ! -L "$1" ]] || { sudo test ! -L "$1" && sudo test "$2" "$1" || { echo "unsafe existing path: $1" >&2; exit 1; }; sudo chown root:root "$1" && sudo chmod "$3" "$1" || { echo "cannot secure $1" >&2; exit 1; }; }; }
safe_path /etc/guardian-posse -d 700
safe_path /var/lib/guardian-posse/c2-edge-bridge -d 700
safe_path /var/lib/guardian-posse/c2-edge-bridge/identity-ed25519.pem -f 600
safe_path /etc/guardian-posse/c2-edge-bridge.json -f 600
IFS=, read -ra caps <<<"$CAPABILITIES"; caps_json="$(printf '%s\n' "${caps[@]}" | node -e 'let a=[];process.stdin.on("data",d=>a.push(...d.toString().trim().split("\n").filter(Boolean)));process.stdin.on("end",()=>process.stdout.write(JSON.stringify(a)))')"
sudo install -d -o root -g root -m 0700 /etc/guardian-posse /var/lib/guardian-posse/c2-edge-bridge
sudo install -m 755 "$ROOT/c2-edge-bridge-agent.mjs" /usr/local/sbin/gp-c2-edge-bridge
tmp_config="$(mktemp)"; trap 'rm -f "$tmp_config"' EXIT
node -e 'const fs=require("fs");let old={};try{old=JSON.parse(fs.readFileSync("/etc/guardian-posse/c2-edge-bridge.json","utf8"))}catch{};const n={hubUrl:process.argv[1],projectId:+process.argv[2],nodeId:process.argv[3],apiKey:process.argv[4],softwareBuildSha256:process.argv[5].toLowerCase(),heartbeatIntervalSeconds:+process.argv[6],capabilities:JSON.parse(process.argv[7])};if(old.projectId===n.projectId&&old.nodeId===n.nodeId&&old.keyFingerprint)n.keyFingerprint=old.keyFingerprint;fs.writeFileSync(process.argv[8],JSON.stringify(n)+"\n",{mode:0o600})' "$HUB_URL" "$PROJECT_ID" "$NODE_ID" "$API_KEY" "$BUILD_SHA256" "$INTERVAL" "$caps_json" "$tmp_config"
sudo install -m 600 "$tmp_config" /etc/guardian-posse/c2-edge-bridge.json
sudo tee /etc/systemd/system/gp-c2-edge-bridge.service >/dev/null <<'EOF'
[Unit]
Description=Guardian Posse C2 Edge bridge (outbound activity attestations)
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
ExecStart=/usr/local/sbin/gp-c2-edge-bridge run
Restart=always
RestartSec=5
User=root
NoNewPrivileges=true
ProtectSystem=strict
PrivateTmp=true
ReadWritePaths=/var/lib/guardian-posse/c2-edge-bridge
[Install]
WantedBy=multi-user.target
EOF
if [[ $action == install ]]; then
  read -r -s -p "Paste one-time enrollment ticket: " ticket; echo
  [[ ${#ticket} -ge 32 ]] || { echo "ticket required" >&2; exit 2; }
  printf %s "$ticket" | sudo /usr/local/sbin/gp-c2-edge-bridge enroll --ticket-stdin
  unset ticket
fi
sudo systemctl daemon-reload
sudo systemctl enable --now gp-c2-edge-bridge.service
echo "C2 Edge bridge ${action} complete; use '$0 status' for local diagnostics."