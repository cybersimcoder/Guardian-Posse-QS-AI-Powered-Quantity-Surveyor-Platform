#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CHECK="$SCRIPT_DIR/check-mac-hub-wired.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PASS=0
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { PASS=$((PASS+1)); echo "PASS: $*"; }

cat >"$TMP/uname" <<'MOCK'
#!/bin/sh
echo Darwin
MOCK
cat >"$TMP/networksetup" <<'MOCK'
#!/bin/sh
case "$1" in
  -getinfo)
    [ "$2" != "Missing adapter" ] || exit 1
    if [ "${CHECK_CASE:-}" = wrong_ip ]; then ip=10.0.0.4; else ip=10.0.0.1; fi
    if [ "${CHECK_CASE:-}" = wired_router ]; then router=10.0.0.254; else router='(null)'; fi
    printf 'Manual Configuration\nIP address: %s\nSubnet mask: 255.255.255.0\nRouter: %s\n' "$ip" "$router" ;;
  -listnetworkserviceorder)
    printf '(1) AX88179A\n(Hardware Port: AX88179A, Device: en7)\n(2) Wi-Fi\n(Hardware Port: Wi-Fi, Device: en0)\n' ;;
  *) exit 1 ;;
esac
MOCK
cat >"$TMP/ifconfig" <<'MOCK'
#!/bin/sh
[ "$1" = en7 ] || exit 1
if [ "${CHECK_CASE:-}" = inactive ]; then
  printf 'en7: flags=UP\n\tstatus: inactive\n'
else
  printf 'en7: flags=UP\n\tinet 10.0.0.1 netmask 0xffffff00\n\tstatus: active\n'
fi
MOCK
cat >"$TMP/route" <<'MOCK'
#!/bin/sh
if [ "$3" = default ]; then
  if [ "${CHECK_CASE:-}" = default_wired ]; then printf '  interface: en7\n'
  else printf '  interface: en0\n'; fi
elif [ "${CHECK_CASE:-}" = wrong_route ] || [ "${CHECK_CASE:-}" = inactive ]; then
  printf '  interface: en0\n'
else
  printf '  interface: en7\n'
fi
MOCK
chmod +x "$TMP/uname" "$TMP/networksetup" "$TMP/ifconfig" "$TMP/route"
run() { PATH="$TMP:$PATH" CHECK_CASE="$1" bash "$CHECK" --service "AX88179A"; }

out="$(run ready)" || fail "active service should pass"
[[ "$out" == *"RESULT: LOCAL WIRED CHECK PASSED"* ]] && ok "saved and live IP, link, peer route, and Wi-Fi default pass" ||
  fail "successful result missing"
for scenario in inactive wrong_ip wrong_route wired_router default_wired; do
  if out="$(run "$scenario")"; then
    fail "$scenario must not pass"
  fi
  [[ "$out" == *"RESULT: NOT READY"* ]] && ok "$scenario reported not ready" ||
    fail "$scenario missing not-ready result"
done
if out="$(PATH="$TMP:$PATH" bash "$CHECK" --service 'Missing adapter')"; then
  fail "missing service must not pass"
fi
[[ "$out" == *"could not be read"* ]] && ok "missing service reported" || fail "missing service warning absent"
echo "PASS: $PASS Mac wired check tests"