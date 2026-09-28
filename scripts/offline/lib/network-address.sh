#!/usr/bin/env bash
# Shared Guardian Posse LAN address selection.
# Service processes still bind to 0.0.0.0; this helper selects the address or
# stable hostname that peer devices should use on an ordinary DHCP LAN.

gp_network_is_usable_ipv4() {
  case "${1:-}" in
    ""|127.*|169.254.*|0.*) return 1 ;;
  esac
  printf '%s\n' "$1" | awk -F. '
    NF != 4 { exit 1 }
    { for (i=1; i<=4; i++) if ($i !~ /^[0-9]+$/ || $i < 0 || $i > 255) exit 1 }
  '
}

gp_network_default_interface() {
  if command -v ip >/dev/null 2>&1; then
    ip -4 route show default 2>/dev/null |
      awk '{ for (i=1; i<=NF; i++) if ($i == "dev") { print $(i+1); exit } }'
    return
  fi
  if command -v route >/dev/null 2>&1; then
    route -n get default 2>/dev/null | awk '/interface:/{print $2; exit}'
  fi
}

gp_network_interface_ipv4() {
  local iface="${1:-}"
  [ -n "$iface" ] || return 1
  if command -v ip >/dev/null 2>&1; then
    ip -o -4 addr show dev "$iface" scope global 2>/dev/null |
      awk '{split($4,a,"/"); print a[1]; exit}'
    return
  fi
  if command -v ipconfig >/dev/null 2>&1; then
    ipconfig getifaddr "$iface" 2>/dev/null || true
    return
  fi
  ifconfig "$iface" 2>/dev/null |
    awk '/inet /{for(i=1;i<=NF;i++) if($i=="inet"){print $(i+1); exit}}'
}

gp_network_all_ipv4() {
  if command -v ip >/dev/null 2>&1; then
    ip -o -4 addr show scope global 2>/dev/null |
      awk '{split($4,a,"/"); print $2, a[1]}'
    return
  fi
  ifconfig 2>/dev/null | awk '
    /^[A-Za-z0-9]/ { iface=$1; sub(/:$/, "", iface) }
    /inet / {
      for(i=1;i<=NF;i++) if($i=="inet") {
        if ($(i+1) !~ /^127\./ && $(i+1) !~ /^169\.254\./) print iface, $(i+1)
      }
    }'
}

gp_network_has_local_ipv4() {
  local candidate="${1:-}"
  gp_network_is_usable_ipv4 "$candidate" || return 1
  gp_network_all_ipv4 |
    awk -v target="$candidate" '$2 == target { found=1 } END { exit !found }'
}

gp_network_ipv4_in_cidr() {
  local ip="${1:-}" cidr="${2:-}"
  [ -n "$ip" ] && [ -n "$cidr" ] || return 1
  awk -v ip="$ip" -v cidr="$cidr" '
    function ipnum(s, a) { split(s,a,"."); return (((a[1]*256)+a[2])*256+a[3])*256+a[4] }
    BEGIN {
      split(cidr,c,"/"); bits=(c[2]=="" ? 24 : c[2]+0)
      if (bits < 0 || bits > 32) exit 1
      block=2^(32-bits)
      exit (int(ipnum(ip)/block) == int(ipnum(c[1])/block) ? 0 : 1)
    }'
}

gp_network_select_ipv4() {
  local explicit_ip="${GP_ADVERTISE_IP:-}"
  local iface="${GP_NETWORK_INTERFACE:-}"
  local subnet="${GP_NETWORK_SUBNET:-}"
  local ip=""

  if [ -n "$explicit_ip" ]; then
    gp_network_is_usable_ipv4 "$explicit_ip" || {
      echo "Invalid advertised IPv4 address: $explicit_ip" >&2
      return 1
    }
    printf '%s\n' "$explicit_ip"
    return
  fi

  if [ -n "$iface" ]; then
    ip="$(gp_network_interface_ipv4 "$iface")"
    gp_network_is_usable_ipv4 "$ip" || {
      echo "No usable DHCP/LAN IPv4 address found on interface $iface" >&2
      return 1
    }
    if [ -n "$subnet" ] && ! gp_network_ipv4_in_cidr "$ip" "$subnet"; then
      echo "Interface $iface address $ip is outside requested subnet $subnet" >&2
      return 1
    fi
    printf '%s\n' "$ip"
    return
  fi

  if [ -n "$subnet" ]; then
    while read -r _iface candidate; do
      if gp_network_is_usable_ipv4 "$candidate" &&
         gp_network_ipv4_in_cidr "$candidate" "$subnet"; then
        printf '%s\n' "$candidate"
        return
      fi
    done < <(gp_network_all_ipv4)
    echo "No local IPv4 address found in requested subnet $subnet" >&2
    return 1
  fi

  iface="$(gp_network_default_interface)"
  ip="$(gp_network_interface_ipv4 "$iface")"
  if gp_network_is_usable_ipv4 "$ip"; then
    printf '%s\n' "$ip"
    return
  fi

  while read -r _iface candidate; do
    if gp_network_is_usable_ipv4 "$candidate"; then
      printf '%s\n' "$candidate"
      return
    fi
  done < <(gp_network_all_ipv4)
  return 1
}

gp_network_advertised_host() {
  if [ -n "${GP_ADVERTISE_HOST:-}" ]; then
    printf '%s\n' "$GP_ADVERTISE_HOST"
  else
    gp_network_select_ipv4
  fi
}
