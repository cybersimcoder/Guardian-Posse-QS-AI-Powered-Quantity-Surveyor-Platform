#!/usr/bin/env bash
# Root udev hook for metadata-only HAK5 device-attach receipts.
set -euo pipefail

load_literal_config() {
  python3 - "$1" <<'PY'
import ipaddress
import pathlib
import re
import sys
from urllib.parse import urlsplit

def fail():
    raise SystemExit(1)

try:
    path = pathlib.Path(sys.argv[1])
    raw = path.read_bytes()
    if len(raw) > 8192 or not raw.endswith(b"\n") or raw.count(b"\n") != 2:
        fail()
    lines = raw.decode("ascii").splitlines()
    config = {}
    for line in lines:
        key, separator, value = line.partition("=")
        if not separator or key not in {"GP_API_BASE", "PENTEST_API_KEY"} or key in config:
            fail()
        config[key] = value
    if set(config) != {"GP_API_BASE", "PENTEST_API_KEY"}:
        fail()

    base = config["GP_API_BASE"]
    if len(base) > 2048:
        fail()
    if not re.fullmatch(r"[A-Za-z0-9:/._~\-\[\]]+", base):
        fail()
    parsed = urlsplit(base)
    host = parsed.hostname
    if (not host or parsed.netloc.endswith(":")
            or parsed.username is not None or parsed.password is not None
            or parsed.query or parsed.fragment):
        fail()
    _ = parsed.port
    api_path = parsed.path.rstrip("/")
    if not api_path.endswith("/api") or "//" in api_path:
        fail()
    if any(part in {".", ".."} for part in api_path.split("/")):
        fail()
    try:
        address = ipaddress.ip_address(host)
        is_loopback = address.is_loopback
    except ValueError:
        is_loopback = host.lower() == "localhost"
        if not re.fullmatch(r"(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*", host):
            fail()
    if parsed.scheme == "http" and not is_loopback:
        fail()
    if parsed.scheme not in {"http", "https"}:
        fail()

    api_key = config["PENTEST_API_KEY"]
    if not re.fullmatch(r"[A-Za-z0-9._~+/=-]{1,512}", api_key):
        fail()
    print(base.rstrip("/") + "\t" + api_key, end="")
except Exception:
    raise SystemExit(1)
PY
}

if [[ "${1:-}" == "--check-config" ]]; then
  [[ "$#" -eq 2 ]] || exit 2
  load_literal_config "$2" >/dev/null || {
    echo "gp-hak5-attach: invalid literal API config or insecure Hub URL." >&2
    exit 1
  }
  exit 0
fi

DEVICE_TYPE="${1:-unknown}"
KERNEL_DEV="${2:-}"
[[ "$KERNEL_DEV" =~ ^[A-Za-z0-9._:-]+$ ]] || {
  logger -p user.warning -t gp-hak5 "Device receipt skipped: invalid kernel device name"
  exit 1
}

CONFIG="$(load_literal_config /etc/spiderclaw/pentest-pi.env)" || {
  logger -p user.warning -t gp-hak5 "Device receipt skipped: invalid literal API config or insecure Hub URL"
  exit 1
}
[[ "$CONFIG" == *$'\t'* ]] || {
  logger -p user.warning -t gp-hak5 "Device receipt skipped: invalid literal API config"
  exit 1
}
GP_API_BASE="${CONFIG%%$'\t'*}"
PENTEST_KEY="${CONFIG#*$'\t'}"

USB_PATH="/sys/bus/usb/devices/${KERNEL_DEV}"
VID_PID="$(cat "$USB_PATH/idVendor" 2>/dev/null || echo "0000")"
PID="$(cat "$USB_PATH/idProduct" 2>/dev/null || echo "0000")"
SERIAL="$(cat "$USB_PATH/serial" 2>/dev/null || echo "")"

PAYLOAD="$(python3 - "$DEVICE_TYPE" "$VID_PID" "$PID" "$SERIAL" <<'PY'
import json, sys
print(json.dumps({
    "deviceType": sys.argv[1], "usbVid": sys.argv[2],
    "usbPid": sys.argv[3], "serialNumber": sys.argv[4],
}, separators=(",", ":")))
PY
)" || {
  logger -p user.warning -t gp-hak5 "Device receipt skipped: payload encoding failed"
  exit 1
}

HTTP_STATUS="$(curl --silent --show-error --max-time 10 --output /dev/null \
  --write-out '%{http_code}' --request POST "${GP_API_BASE}/pentest-pi/hkat" \
  --header "Content-Type: application/json" \
  --header "Authorization: Bearer ${PENTEST_KEY}" \
  --data "$PAYLOAD" 2>/dev/null)" || HTTP_STATUS="000"

if [[ "$HTTP_STATUS" =~ ^2[0-9][0-9]$ ]]; then
  logger -t gp-hak5 "Device receipt accepted: ${DEVICE_TYPE} (${VID_PID}:${PID})"
else
  logger -p user.warning -t gp-hak5 "Device receipt failed with HTTP ${HTTP_STATUS}"
fi