#!/usr/bin/env bash
# Safely publish the nonsecret Mac Hub LAN API origin for guardianposse-grid.
# Usage: publish-hub-lan-config.sh <repo-root> <active-api-port>
set -euo pipefail

REPO_ROOT="${1:-}"
ACTIVE_API_PORT="${2:-}"
if [ -z "$REPO_ROOT" ] || [ -z "$ACTIVE_API_PORT" ]; then
  echo "Usage: $0 <repo-root> <active-api-port>" >&2
  exit 2
fi

HUB_INFO_FILE="$REPO_ROOT/hub-info.env"
PUBLIC_DIR="$REPO_ROOT/artifacts/guardianposse-grid/dist/public"
OUTPUT_FILE="$PUBLIC_DIR/hub-lan.json"
TEMP_FILE="${OUTPUT_FILE}.tmp.$$"

# Always remove stale configuration first. Invalid/missing/stale input must
# never leave a previously published Hub address available to the UI.
rm -f "$OUTPUT_FILE" "$TEMP_FILE"

hub_ip=""
hub_port=""
hub_ip_count=0
hub_port_count=0
if [ -f "$HUB_INFO_FILE" ]; then
  # hub-info.env is installer output, but is never trusted as shell code.
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      HUB_IP=*) hub_ip="${line#HUB_IP=}"; hub_ip_count=$((hub_ip_count + 1)) ;;
      HUB_PORT=*) hub_port="${line#HUB_PORT=}"; hub_port_count=$((hub_port_count + 1)) ;;
    esac
  done < "$HUB_INFO_FILE"
fi

if [[ ! "$ACTIVE_API_PORT" =~ ^[0-9]{1,5}$ ]]; then
  echo "Hub LAN config not published: active API port is invalid." >&2
  exit 1
fi
active_port_number=$((10#$ACTIVE_API_PORT))
if [ "$active_port_number" -lt 1 ] || [ "$active_port_number" -gt 65535 ]; then
  echo "Hub LAN config not published: active API port is outside 1–65535." >&2
  exit 1
fi

ip_valid=false
if [ "$hub_ip_count" -eq 1 ] \
  && [[ "$hub_ip" =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]]; then
  ip_octets=("${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}" "${BASH_REMATCH[4]}")
  ip_valid=true
  for octet in "${ip_octets[@]}"; do
    if (( 10#$octet > 255 )); then ip_valid=false; break; fi
  done
fi

port_valid=false
if [ "$hub_port_count" -eq 1 ] && [[ "$hub_port" =~ ^[0-9]{1,5}$ ]]; then
  hub_port_number=$((10#$hub_port))
  if [ "$hub_port_number" -ge 1 ] && [ "$hub_port_number" -le 65535 ] \
    && [ "$hub_port_number" -eq "$active_port_number" ]; then
    port_valid=true
  fi
fi

if [ "$ip_valid" != true ] || [ "$port_valid" != true ]; then
  echo "Hub LAN config not published: hub-info.env is missing, invalid, or does not match the active API port." >&2
  exit 1
fi

canonical_ip="$(printf '%d.%d.%d.%d' \
  "$((10#${ip_octets[0]}))" "$((10#${ip_octets[1]}))" \
  "$((10#${ip_octets[2]}))" "$((10#${ip_octets[3]}))")"

mkdir -p "$PUBLIC_DIR"
printf '{"apiUrl":"http://%s:%s"}\n' "$canonical_ip" "$active_port_number" > "$TEMP_FILE"
mv "$TEMP_FILE" "$OUTPUT_FILE"
echo "Published Hub LAN API URL ${canonical_ip}:${active_port_number}"