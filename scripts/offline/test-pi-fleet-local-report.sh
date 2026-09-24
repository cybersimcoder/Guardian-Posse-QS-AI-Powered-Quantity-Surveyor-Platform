#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cat >"$tmp/psql" <<'PSQL'
#!/usr/bin/env bash
case "${MOCK_PSQL_MODE:-}" in
  fail) exit 1 ;;
  rows) printf 'sovereign\tpi1-real\treporting\npentest\tpi2-real\tstale\nunverified\tunknown-key\tenrolled_no_receipt\n' ;;
  injection) printf 'sovereign\tpi1-valid\treporting\npentest\t\033[31munsafe\tstale\n' ;;
esac
PSQL
chmod +x "$tmp/psql"

report() {
  PATH="$tmp:$PATH" GP_PI_FLEET_DB_URL="postgresql://localhost/fleet" \
    MOCK_PSQL_MODE="$1" bash "$root/scripts/offline/pi-fleet-local-report.sh"
}
output="$(report rows)"
[[ "$output" == *"sovereign Pi pi1-real: reporting"* ]]
[[ "$output" == *"pentest Pi pi2-real: stale"* ]]
[[ "$output" == *"Enrolled node unknown-key: role unconfirmed"* ]]
[[ "$output" != *"NOT OBSERVED"* ]]
output="$(report empty)"
[[ "$output" == *"Sovereign Pi: NOT OBSERVED"* ]]
[[ "$output" == *"Pentesting Pi: NOT OBSERVED"* ]]
output="$(report fail)"
[[ "$output" == *"NOT CHECKED"* ]]
[[ "$output" != *"reporting"* ]]
output="$(report injection)"
[[ "$output" == *"invalid node ID omitted"* ]]
[[ "$output" == *"Pentesting Pi: NOT OBSERVED"* ]]
[[ "$(env -u GP_PI_FLEET_DB_URL bash "$root/scripts/offline/pi-fleet-local-report.sh")" == *"NOT CHECKED"* ]]
grep -q 'pi-fleet-local-report.sh' "$root/scripts/offline/install-mac-hub.sh"
echo "offline Mac Hub signed Pi visibility tests passed"