#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib/network-address.sh"
PASS=0
fail(){ echo "FAIL: $*" >&2; exit 1; }
ok(){ PASS=$((PASS+1)); echo "PASS: $*"; }

gp_network_is_usable_ipv4 192.168.50.4 && ok "DHCP private address accepted" || fail "private address rejected"
gp_network_is_usable_ipv4 10.22.3.8 && ok "arbitrary private range accepted" || fail "10/8 address rejected"
! gp_network_is_usable_ipv4 127.0.0.1 && ok "loopback rejected" || fail "loopback accepted"
! gp_network_is_usable_ipv4 169.254.2.3 && ok "link-local rejected" || fail "link-local accepted"
gp_network_ipv4_in_cidr 192.168.40.17 192.168.40.0/24 && ok "subnet member selected" || fail "subnet match failed"
! gp_network_ipv4_in_cidr 192.168.41.17 192.168.40.0/24 && ok "other subnet rejected" || fail "subnet mismatch accepted"

GP_ADVERTISE_IP=172.20.9.12
[ "$(gp_network_select_ipv4)" = "172.20.9.12" ] && ok "explicit advertised IP wins" || fail "explicit IP ignored"
unset GP_ADVERTISE_IP
GP_ADVERTISE_HOST=guardian-hub.local
[ "$(gp_network_advertised_host)" = "guardian-hub.local" ] && ok "stable hostname wins" || fail "hostname override ignored"
unset GP_ADVERTISE_HOST

gp_network_all_ipv4() { printf '%s\n' 'en7 10.0.0.1' 'en0 192.168.68.12'; }
gp_network_has_local_ipv4 10.0.0.1 && ok "active local IPv4 found" || fail "active IPv4 not found"
! gp_network_has_local_ipv4 10.0.0.3 && ok "saved-only IPv4 not treated as active" || fail "absent IPv4 treated as active"

echo "PASS: $PASS network-address tests"