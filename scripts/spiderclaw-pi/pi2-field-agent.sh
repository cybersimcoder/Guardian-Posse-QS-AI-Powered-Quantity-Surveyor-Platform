#!/usr/bin/env bash
# Install the lightweight PI2 local telemetry agent. It only contacts the PI1 URL
# supplied by the operator and never configures switches, routers, or firewalls.
# It generates an Ed25519 key locally, consumes an operator-issued one-time
# enrollment token, and then sends only signed receipts.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

fail() {
  echo "SovereignPi PI2 installer: $*" >&2
  exit 1
}

check_hub_url() {
  python3 - "$1" <<'PY'
import ipaddress, re, sys
from urllib.parse import urlsplit
try:
    raw = sys.argv[1]
    if not re.fullmatch(r"[A-Za-z0-9:/._~\-\[\]]+", raw) or len(raw) > 2048:
        raise ValueError("unsafe URL characters")
    u = urlsplit(raw)
    if not u.hostname or u.username is not None or u.password is not None:
        raise ValueError("invalid authority")
    if u.netloc.endswith(":"):
        raise ValueError("empty port")
    _ = u.port
    if u.query or u.fragment:
        raise ValueError("query and fragment are not allowed")
    api_path = u.path.rstrip("/")
    if not api_path.endswith("/api") or "//" in api_path:
        raise ValueError("Hub URL must include the API base path ending in /api")
    if any(part in {".", ".."} for part in api_path.split("/")):
        raise ValueError("invalid API base path")
    if u.scheme == "https":
        raise SystemExit(0)
    if u.scheme != "http":
        raise ValueError("unsupported scheme")
    host = u.hostname.lower()
    try:
        is_loopback = ipaddress.ip_address(host).is_loopback
    except ValueError:
        is_loopback = host == "localhost"
        if not re.fullmatch(r"(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*", host):
            raise ValueError("invalid DNS hostname")
    if not is_loopback:
        raise ValueError("cleartext HTTP is limited to loopback")
except Exception:
    raise SystemExit(1)
PY
}

pi2_endpoint() {
  local base="${1%/}"
  case "$2" in
    enroll) printf '%s/telemetry/pi2/enroll' "$base" ;;
    ingest) printf '%s/telemetry/ingest' "$base" ;;
    *) return 2 ;;
  esac
}

require_supported_pi_host() {
  case "$(uname -m)" in
    aarch64|arm64) ;;
    *) fail "unsupported architecture '$(uname -m)'. PI2 supports 64-bit ARM Raspberry Pi hosts only." ;;
  esac
  for command in curl openssl python3 systemctl getent groupadd; do
    command -v "$command" >/dev/null 2>&1 || fail "required command '$command' is unavailable."
  done
}

HUB_URL=""
ENROLLMENT_TOKEN=""
NODE_ID_OVERRIDE=""
CHECK_HUB_URL_ONLY=false
while [ "$#" -gt 0 ]; do
  case "$1" in
    --hub-url) HUB_URL="${2:-}"; shift 2 ;;
    --enrollment-token) ENROLLMENT_TOKEN="${2:-}"; shift 2 ;;
    --node-id) NODE_ID_OVERRIDE="${2:-}"; shift 2 ;;
    --check-hub-url) HUB_URL="${2:-}"; CHECK_HUB_URL_ONLY=true; shift 2 ;;
    *) echo "Usage: sudo bash pi2-field-agent.sh --hub-url https://PI1.example/api --enrollment-token TOKEN [--node-id ID]" >&2; exit 2 ;;
  esac
done

if [ "$CHECK_HUB_URL_ONLY" = true ]; then
  check_hub_url "$HUB_URL" || {
    echo "Hub URL must use HTTPS; HTTP is allowed only for an explicit loopback host." >&2
    exit 2
  }
  exit 0
fi

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
require_supported_pi_host
check_hub_url "$HUB_URL" || {
  echo "--hub-url must use HTTPS; HTTP is allowed only for an explicit loopback host." >&2
  exit 2
}
INSTALL_DIR="/opt/sovereignpi-pi2"
install -d -m 0755 "$INSTALL_DIR"
CONFIG_FILE="/etc/sovereignpi-pi2.env"
EXISTING_NODE_ID=""
EXISTING_HUB_URL=""
if [ -f "$CONFIG_FILE" ]; then
  [ -z "$EXISTING_NODE_ID" ] && \
  EXISTING_NODE_ID="$(sed -n 's/^NODE_ID=//p' "$CONFIG_FILE" | head -n 1)"
  EXISTING_HUB_URL="$(sed -n 's/^HUB_URL=//p' "$CONFIG_FILE" | head -n 1)"
fi
if [ -n "$NODE_ID_OVERRIDE" ] && [ -n "$EXISTING_NODE_ID" ] && [ "$NODE_ID_OVERRIDE" != "$EXISTING_NODE_ID" ]; then
  fail "configured node ID '$EXISTING_NODE_ID' does not match requested '$NODE_ID_OVERRIDE'; refusing to rename this Pi."
fi
NODE_ID="${EXISTING_NODE_ID:-${NODE_ID_OVERRIDE:-pi2-pentesting}}"
[[ "$NODE_ID" =~ ^[A-Za-z0-9._:-]{2,128}$ ]] || fail "invalid node ID; refusing to replace the configured Pi identity."
if [ -n "$EXISTING_HUB_URL" ] && [ "${EXISTING_HUB_URL%/}" != "${HUB_URL%/}" ]; then
  fail "configured Hub URL '$EXISTING_HUB_URL' does not match requested '$HUB_URL'; refusing an implicit migration."
fi
KEY_DIR="/etc/sovereignpi-pi2"
PRIVATE_KEY="$KEY_DIR/ed25519-private.pem"
PUBLIC_KEY="$KEY_DIR/ed25519-public.pem"
KEY_ID="${NODE_ID}-ed25519"
PI2_SERVICE_GROUP="sovereignpi-pi2"
getent group "$PI2_SERVICE_GROUP" >/dev/null 2>&1 || \
  groupadd --system "$PI2_SERVICE_GROUP" || fail "could not create the PI2 service group."
install -d -o root -g "$PI2_SERVICE_GROUP" -m 0710 "$KEY_DIR" /var/lib/sovereignpi-pi2
if [ ! -f "$PRIVATE_KEY" ]; then
  [ ! -e "$PUBLIC_KEY" ] || fail "public key exists without its private key; refusing to replace enrollment identity."
  openssl genpkey -algorithm Ed25519 -out "$PRIVATE_KEY"
  openssl pkey -in "$PRIVATE_KEY" -pubout -out "$PUBLIC_KEY"
  chmod 0600 "$PRIVATE_KEY"
fi
[ -f "$PUBLIC_KEY" ] || openssl pkey -in "$PRIVATE_KEY" -pubout -out "$PUBLIC_KEY"

DERIVED_PUBLIC_KEY="$(mktemp)"
trap 'rm -f "$DERIVED_PUBLIC_KEY"' EXIT
openssl pkey -in "$PRIVATE_KEY" -pubout -out "$DERIVED_PUBLIC_KEY" || fail "private key is invalid."
cmp -s "$DERIVED_PUBLIC_KEY" "$PUBLIC_KEY" || fail "private and public key do not match; refusing to change enrollment identity."
rm -f "$DERIVED_PUBLIC_KEY"
trap - EXIT
PUBLIC_KEY_FINGERPRINT="$(openssl pkey -pubin -in "$PUBLIC_KEY" -outform DER | sha256sum | awk '{print $1}')"
[ -n "$PUBLIC_KEY_FINGERPRINT" ] || fail "could not fingerprint the existing signing key."

ALREADY_ENROLLED=false
if [ -f /var/lib/sovereignpi-pi2/enrollment.json ]; then
  if python3 - "$NODE_ID" "$KEY_ID" "$PUBLIC_KEY_FINGERPRINT" /var/lib/sovereignpi-pi2/enrollment.json <<'PY'
import json, pathlib, sys
try:
    response = json.loads(pathlib.Path(sys.argv[4]).read_text())
    key = response["key"]
    fingerprint_matches = ("publicKeyFingerprintSha256" not in response
                           or response["publicKeyFingerprintSha256"] == sys.argv[3])
    valid = (key.get("nodeId") == sys.argv[1] and key.get("keyId") == sys.argv[2]
             and key.get("algorithm") == "Ed25519" and key.get("status") == "active")
    raise SystemExit(0 if valid and fingerprint_matches else 1)
except Exception:
    raise SystemExit(1)
PY
  then
    ALREADY_ENROLLED=true
  else
    fail "saved enrollment record does not match this node and signing key; refusing re-enrollment."
  fi
fi

if [ "$ALREADY_ENROLLED" != true ]; then
  [ -n "$ENROLLMENT_TOKEN" ] || { echo "PI2 requires an operator-issued --enrollment-token for first enrollment." >&2; exit 2; }
fi

ENROLL_BODY="$(python3 - "$NODE_ID" "$KEY_ID" "$PUBLIC_KEY" <<'PY'
import json, pathlib, sys
print(json.dumps({"nodeId": sys.argv[1], "keyId": sys.argv[2], "publicKeyPem": pathlib.Path(sys.argv[3]).read_text()}))
PY
)"
if [ "$ALREADY_ENROLLED" != true ]; then
  ENROLL_RESPONSE="$(curl --fail --silent --show-error --max-time 20 \
    -X POST "$(pi2_endpoint "$HUB_URL" enroll)" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $ENROLLMENT_TOKEN" \
    --data "$ENROLL_BODY")" || {
    echo "PI2 enrollment failed; no telemetry service was installed." >&2
    exit 1
  }
  if ! printf '%s' "$ENROLL_RESPONSE" | python3 -c '
import json, sys
try:
  key = json.load(sys.stdin)["key"]
  assert key["nodeId"] == sys.argv[1] and key["keyId"] == sys.argv[2]
  assert key["algorithm"] == "Ed25519" and key["status"] == "active"
except Exception:
  raise SystemExit(1)
' "$NODE_ID" "$KEY_ID"; then
    echo "PI2 enrollment returned a mismatched identity; refusing to install the service." >&2
    exit 1
  fi
  printf '%s' "$ENROLL_RESPONSE" | python3 -c '
import json, sys
response = json.load(sys.stdin)
response["publicKeyFingerprintSha256"] = sys.argv[1]
print(json.dumps(response, separators=(",", ":")))
' "$PUBLIC_KEY_FINGERPRINT" > /var/lib/sovereignpi-pi2/enrollment.json
fi
chown root:"$PI2_SERVICE_GROUP" "$PRIVATE_KEY" /var/lib/sovereignpi-pi2/enrollment.json
chmod 0640 "$PRIVATE_KEY" /var/lib/sovereignpi-pi2/enrollment.json

cat > "$INSTALL_DIR/telemetry-agent.sh" <<'AGENT'
#!/usr/bin/env bash
set -euo pipefail
. /etc/sovereignpi-pi2.env
STATE_FILE="/var/lib/sovereignpi-pi2/epoch"
STATUS_FILE="/var/lib/sovereignpi-pi2/delivery-status.json"
install -d -m 0700 "$(dirname "$STATE_FILE")"
record_failure() {
  python3 - "$1" "$STATUS_FILE" <<'PY'
import json, pathlib, sys, time
pathlib.Path(sys.argv[2]).write_text(json.dumps({
  "status": "delivery_failed", "error": sys.argv[1], "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
}) + "\n")
PY
  echo "SovereignPi PI2 delivery failed: $1" >&2
}
record_success() {
  python3 - "$1" "$STATUS_FILE" <<'PY'
import json, pathlib, sys, time
pathlib.Path(sys.argv[2]).write_text(json.dumps({
  "status": "delivered", "receiptHash": sys.argv[1], "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
}) + "\n")
PY
}
SEQ="$(cat "$STATE_FILE" 2>/dev/null || echo 0)"
PREV_HASH="$(python3 - "$STATUS_FILE" <<'PY'
import json, pathlib, sys
try:
  data = json.loads(pathlib.Path(sys.argv[1]).read_text())
  print(data.get("receiptHash", "GENESIS"))
except Exception:
  print("GENESIS")
PY
)"
while true; do
  SEQ=$((SEQ + 1))
  printf '%s\n' "$SEQ" > "$STATE_FILE"
  TEMP_RAW="$(cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo 0)"
  TEMP_C="$(awk -v raw="$TEMP_RAW" 'BEGIN { printf "%.1f", raw / 1000 }')"
  MEMORY_KB="$(awk '/MemAvailable/ { print $2 }' /proc/meminfo 2>/dev/null || echo 0)"
  PAYLOAD="$(printf '{"temperatureC":%s,"memoryAvailableKb":%s,"uptimeSeconds":%s}' "$TEMP_C" "$MEMORY_KB" "$(cut -d. -f1 /proc/uptime 2>/dev/null || echo 0)")"
  ISSUED_AT="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
  CANONICAL="$(python3 - "$NODE_ID" "$KEY_ID" "$SEQ" "$ISSUED_AT" "$PAYLOAD" "$PREV_HASH" <<'PY'
import json, sys
print(json.dumps({
  "algorithm": "Ed25519", "epochSeq": int(sys.argv[3]), "formatVersion": 1,
  "issuedAt": sys.argv[4], "keyId": sys.argv[2], "nodeId": sys.argv[1],
  "payload": json.loads(sys.argv[5]), "prevReceiptHash": sys.argv[6],
}, sort_keys=True, separators=(",", ":")))
PY
)"
  SIGNATURE="$(printf '%s' "$CANONICAL" | openssl pkeyutl -sign -rawin -inkey "$PRIVATE_KEY" | base64 -w 0)"
  BODY="$(python3 - "$CANONICAL" "$SIGNATURE" <<'PY'
import json, sys
body = json.loads(sys.argv[1]); body["signature"] = sys.argv[2]
body["role"] = "field"; body["label"] = "SovereignPi PI2 Field Node"
print(json.dumps(body, separators=(",", ":")))
PY
)"
  if RESPONSE="$(curl --fail --silent --show-error --max-time 10 \
    -X POST "$(pi2_endpoint "$HUB_URL" ingest)" \
    -H "Content-Type: application/json" \
    --data "$BODY")"; then
    if NEXT_HASH="$(python3 - "$RESPONSE" <<'PY'
import json, sys
print(json.loads(sys.argv[1])["receipt"]["crtaHash"])
PY
)" && [ -n "$NEXT_HASH" ]; then
      PREV_HASH="$NEXT_HASH"
      record_success "$PREV_HASH"
    else
      record_failure "response_missing_receipt_hash"
    fi
  else
    record_failure "ingest_request_failed"
  fi
  sleep "${SOVEREIGNPI_INTERVAL_SECONDS:-30}"
done
AGENT
chmod 0755 "$INSTALL_DIR/telemetry-agent.sh"

cat > "$CONFIG_FILE" <<EOF
HUB_URL=$HUB_URL
NODE_ID=$NODE_ID
KEY_ID=$KEY_ID
PRIVATE_KEY=$PRIVATE_KEY
SOVEREIGNPI_INTERVAL_SECONDS=30
EOF
chmod 0600 "$CONFIG_FILE"

cat > /etc/systemd/system/sovereignpi-pi2.service <<EOF
[Unit]
Description=SovereignPi PI2 legacy field telemetry agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=$INSTALL_DIR/telemetry-agent.sh
Restart=always
RestartSec=10
Group=$PI2_SERVICE_GROUP
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
LogRateLimitIntervalSec=30s
LogRateLimitBurst=50
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now sovereignpi-pi2.service
DESKTOP_SHORTCUT_OUTCOME="$(bash "$SCRIPT_DIR/install-desktop-shortcut.sh" pi2 \
  "${GP_DESKTOP_APP_URL:-}" "/var/lib/sovereignpi-pi2/desktop-shortcut-outcomes")" || {
    echo "Desktop shortcut: $DESKTOP_SHORTCUT_OUTCOME; installation stopped." >&2
    exit 1
  }
echo "PI2 field agent is installed. Desktop shortcut: $DESKTOP_SHORTCUT_OUTCOME (files only; GUI health not measured). Check status with: systemctl status sovereignpi-pi2"