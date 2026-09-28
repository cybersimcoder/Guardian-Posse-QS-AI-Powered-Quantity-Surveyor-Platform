#!/usr/bin/env bash
# Read-only check for the dedicated Hub-to-Pi wired management segment.
# A saved macOS network service can retain an address while its adapter is down.
set -euo pipefail

SERVICE=""
EXPECTED_IP="10.0.0.1"
EXPECTED_MASK="255.255.255.0"
PEER_IP="10.0.0.3"

usage() {
  echo "Usage: bash scripts/offline/check-mac-hub-wired.sh --service 'AX88179A' [--expected-ip 10.0.0.1] [--peer-ip 10.0.0.3]"
}

while (($#)); do
  case "$1" in
    --service|--expected-ip|--peer-ip)
      (($# >= 2)) || { usage >&2; exit 2; }
      case "$1" in
        --service) SERVICE="$2" ;;
        --expected-ip) EXPECTED_IP="$2" ;;
        --peer-ip) PEER_IP="$2" ;;
      esac
      shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done
[[ -n "$SERVICE" ]] || { usage >&2; exit 2; }
[[ "$(uname -s)" == "Darwin" ]] || { echo "This check requires macOS." >&2; exit 2; }
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/network-address.sh"
gp_network_is_usable_ipv4 "$EXPECTED_IP" && gp_network_is_usable_ipv4 "$PEER_IP" ||
  { echo "Expected and peer addresses must be usable IPv4 addresses." >&2; exit 2; }

issues=0
problem() { printf 'WARN: %s\n' "$*"; issues=$((issues + 1)); }
pass() { printf 'OK: %s\n' "$*"; }

if ! config="$(networksetup -getinfo "$SERVICE" 2>&1)"; then
  echo "WARN: Network service '$SERVICE' could not be read: $config"
  exit 1
fi
if [[ "$config" != "Manual Configuration"* ]]; then
  problem "Service '$SERVICE' is not configured manually; its current information is not a saved static IP."
fi
saved_ip="$(printf '%s\n' "$config" | awk -F ': ' '/^IP address:/{print $2; exit}')"
saved_mask="$(printf '%s\n' "$config" | awk -F ': ' '/^Subnet mask:/{print $2; exit}')"
saved_router="$(printf '%s\n' "$config" | awk -F ': ' '/^Router:/{print $2; exit}')"
if [[ "$saved_ip" == "$EXPECTED_IP" && "$saved_mask" == "$EXPECTED_MASK" ]]; then
  pass "Saved service '$SERVICE' has $EXPECTED_IP/$EXPECTED_MASK."
else
  problem "Saved service '$SERVICE' has ${saved_ip:-no address}/${saved_mask:-no mask}, expected $EXPECTED_IP/$EXPECTED_MASK."
fi
if [[ -n "$saved_router" && "$saved_router" != "(null)" ]]; then
  problem "Wired service has router $saved_router; this fleet segment expects no wired gateway."
else
  pass "Wired service has no router."
fi

service_order="$(networksetup -listnetworkserviceorder 2>/dev/null)" || {
  problem "Could not map service '$SERVICE' to a live device."
  service_order=""
}
device="$(printf '%s\n' "$service_order" | awk -v target="$SERVICE" '
  /^\([0-9]+\) / {
    name=$0; sub(/^\([0-9]+\) /,"",name); sub(/^\*/,"",name)
  }
  name == target && /Device: / {
    sub(/^.*Device: /,""); sub(/[),].*$/,""); print; exit
  }')"
if [[ -z "$device" ]]; then
  problem "Service '$SERVICE' has no mapped interface in the network service order."
else
  printf 'Interface: %s\n' "$device"
  if ! live="$(ifconfig "$device" 2>/dev/null)"; then
    problem "Interface $device cannot be inspected."
  else
    if printf '%s\n' "$live" | grep -Eq '^[[:space:]]*status: active[[:space:]]*$'; then
      pass "Interface $device reports an active link."
    else
      problem "Interface $device does not report an active link."
    fi
    if printf '%s\n' "$live" | awk -v target="$EXPECTED_IP" '$1=="inet" && $2==target {found=1} END{exit !found}'; then
      pass "Interface $device has live address $EXPECTED_IP."
    else
      problem "Saved address $EXPECTED_IP is not active on interface $device."
    fi
  fi
  peer_route="$(route -n get "$PEER_IP" 2>/dev/null || true)"
  peer_iface="$(printf '%s\n' "$peer_route" | awk '$1=="interface:" {print $2; exit}')"
  if [[ "$peer_iface" == "$device" ]]; then
    pass "Route to peer $PEER_IP uses $device."
  else
    problem "Route to peer $PEER_IP uses ${peer_iface:-no interface}, not $device."
  fi
  default_route="$(route -n get default 2>/dev/null || true)"
  default_iface="$(printf '%s\n' "$default_route" | awk '$1=="interface:" {print $2; exit}')"
  if [[ -z "$default_iface" ]]; then
    problem "No default route was found; verify Wi-Fi internet routing separately."
  elif [[ "$default_iface" == "$device" ]]; then
    problem "Default route uses wired $device; this fleet segment should leave Wi-Fi as the internet route."
  else
    pass "Default route uses $default_iface, not the dedicated wired interface."
  fi
fi

echo "This checks local configuration, link and routing only; it does not prove peer reachability, Hub HTTP health, or survival after reboot."
if ((issues > 0)); then
  printf 'RESULT: NOT READY (%d issue(s))\n' "$issues"
  exit 1
fi
echo "RESULT: LOCAL WIRED CHECK PASSED"