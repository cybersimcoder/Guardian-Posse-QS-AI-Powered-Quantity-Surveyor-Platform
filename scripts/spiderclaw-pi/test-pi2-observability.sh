#!/usr/bin/env bash
# Offline Pi2 watcher/enrollment safety fixtures. No Pi, network target,
# packet-capture executable, privileged installer, or deployment is used.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WATCHER="$SCRIPT_DIR/gp-pcap-watcher.sh"
INSTALLER="$SCRIPT_DIR/install-pentest-pi.sh"
AGENT="$SCRIPT_DIR/pi2-field-agent.sh"
STANDALONE="$SCRIPT_DIR/sovereignpi-standalone.sh"
HAK5="$SCRIPT_DIR/gp-hak5-attach.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
STUB="$TMP/bin"
mkdir -p "$STUB" "$TMP/captures" "$TMP/logs"

cat > "$STUB/inotifywait" <<'INOTIFY'
#!/usr/bin/env bash
cat "$TEST_EVENTS"
INOTIFY
cat > "$STUB/curl" <<'CURL'
#!/usr/bin/env bash
set -euo pipefail
body=""
url=""
request="GET"
while (($#)); do
  case "$1" in
    --data) body="$2"; shift 2 ;;
    --header) [[ "$2" == "Content-Type: application/json" || "$2" == "Authorization: Bearer fixture-secret" ]] || exit 2; shift 2 ;;
    --output|--write-out|--max-time) shift 2 ;;
    --max-filesize) shift 2 ;;
    --request) request="$2"; shift 2 ;;
    *) url="$1"; shift ;;
  esac
done
if [[ "$url" == "https://hub.example/api/pentest-pi/campaigns/approved-fixture-campaign" ]]; then
  [[ "$request" == GET ]]
  status="${TEST_CAMPAIGN_STATUS:-approved}"
  approved="${TEST_CAMPAIGN_APPROVED:-true}"
  mode="${TEST_CAMPAIGN_MODE:-passive}"
  campaign_id="${TEST_CAMPAIGN_ID:-approved-fixture-campaign}"
  printf '{"campaign":{"campaign_id":"%s","mode":"%s","status":"%s","authorization_confirmed":true,"operator_approved":%s,"window_start":"2020-01-01T00:00:00.000Z","window_end":"2099-01-01T00:00:00.000Z"}}' "$campaign_id" "$mode" "$status" "$approved"
elif [[ "$url" == "https://hub.example/api/pentest-pi/pcap/archive" ]]; then
  [[ "$request" == POST && -n "$body" ]]
  printf '%s\n' "$body" >> "$TEST_PAYLOADS"
  printf '201'
else
  exit 3
fi
CURL
chmod +x "$STUB/inotifywait" "$STUB/curl"

PASS=0
FAIL=0
assert() {
  local label="$1"
  shift
  if "$@"; then
    printf '  PASS  %s\n' "$label"
    PASS=$((PASS + 1))
  else
    printf '  FAIL  %s\n' "$label" >&2
    FAIL=$((FAIL + 1))
  fi
}

bash -n "$WATCHER"
bash -n "$INSTALLER"
bash -n "$AGENT"
bash -n "$STANDALONE"
bash -n "$HAK5"
assert "capture tools are never started automatically by the watcher service" \
  bash -c '! grep -Eq "ExecStart=.*(tcpdump|tshark|kismet)" "$1"' _ "$INSTALLER"

for url in "https://hub.example/api" "http://127.0.0.1:8080/api" \
  "http://localhost:8080/api" "http://[::1]:8080/api"; do
  assert "enrollment permits secure/loopback Hub URL: $url" \
    bash "$AGENT" --check-hub-url "$url"
done
for url in "http://hub.example/api" "http://192.168.1.12:8080/api" \
  "https://user:password@hub.example/api" "https://hub.example/api?token=x" \
  "https://hub.example:99999/api" "https://hub.example" \
  "https://hub.example/api/../private"; do
  if bash "$AGENT" --check-hub-url "$url" >/dev/null 2>&1; then
    printf '  FAIL  enrollment rejects unsafe Hub URL: %s\n' "$url" >&2
    FAIL=$((FAIL + 1))
  else
    printf '  PASS  enrollment rejects unsafe Hub URL: %s\n' "$url"
    PASS=$((PASS + 1))
  fi
done
assert "Pi2 enrollment URL includes the single configured /api prefix" \
  bash -c 'source <(sed -n "/^pi2_endpoint()/,/^}/p" "$1"); test "$(pi2_endpoint "$2" enroll)" = "${2%/}/telemetry/pi2/enroll"' \
  _ "$AGENT" "https://hub.example/api"
assert "Pi2 ingest URL shares the exact same API-base contract" \
  bash -c 'source <(sed -n "/^pi2_endpoint()/,/^}/p" "$1"); test "$(pi2_endpoint "$2" ingest)" = "${2%/}/telemetry/ingest"' \
  _ "$AGENT" "https://hub.example/api/"
if bash -c 'source <(sed -n "/^validate_pi2_hub_url()/,/^}/p" "$1"); validate_pi2_hub_url "$2"' \
  _ "$STANDALONE" "http://10.1.1.3:8080/api" >/dev/null 2>&1; then
  printf '  FAIL  standalone launcher rejects cleartext remote Hub URLs\n' >&2
  FAIL=$((FAIL + 1))
else
  printf '  PASS  standalone launcher rejects cleartext remote Hub URLs\n'
  PASS=$((PASS + 1))
fi
assert "standalone launcher allows explicit loopback HTTP" \
  bash -c 'source <(sed -n "/^validate_pi2_hub_url()/,/^}/p" "$1"); validate_pi2_hub_url "$2"' \
  _ "$STANDALONE" "http://127.0.0.1:8080/api"

write_hak5_config() {
  printf 'GP_API_BASE=%s\nPENTEST_API_KEY=%s\n' "$1" "$2" > "$TMP/hak5.env"
}
write_hak5_config "https://hub.example/api" "literal-fixture-key"
assert "HAK5 accepts a literal HTTPS API config" \
  bash "$HAK5" --check-config "$TMP/hak5.env"
write_hak5_config "http://127.0.0.1:8080/api" "literal-fixture-key"
assert "HAK5 permits explicit loopback HTTP" \
  bash "$HAK5" --check-config "$TMP/hak5.env"
write_hak5_config "http://hub.example/api" "literal-fixture-key"
if bash "$HAK5" --check-config "$TMP/hak5.env" >/dev/null 2>&1; then
  printf '  FAIL  HAK5 rejects cleartext remote API configs\n' >&2
  FAIL=$((FAIL + 1))
else
  printf '  PASS  HAK5 rejects cleartext remote API configs\n'
  PASS=$((PASS + 1))
fi
write_hak5_config "https://hub.example/api" "\$(touch $TMP/injected)"
if bash "$HAK5" --check-config "$TMP/hak5.env" >/dev/null 2>&1; then
  printf '  FAIL  HAK5 rejects shell-injection API key values\n' >&2
  FAIL=$((FAIL + 1))
else
  printf '  PASS  HAK5 rejects shell-injection API key values\n'
  PASS=$((PASS + 1))
fi
assert "malicious API key is treated as literal data, never executed" test ! -e "$TMP/injected"
write_hak5_config "https://hub.example/api\$(touch $TMP/url-injected)" "literal-fixture-key"
if bash "$HAK5" --check-config "$TMP/hak5.env" >/dev/null 2>&1; then
  printf '  FAIL  HAK5 rejects shell-injection API URL values\n' >&2
  FAIL=$((FAIL + 1))
else
  printf '  PASS  HAK5 rejects shell-injection API URL values\n'
  PASS=$((PASS + 1))
fi
assert "malicious API URL is treated as literal data, never executed" test ! -e "$TMP/url-injected"
assert "udev helper never sources the API environment file" \
  bash -c '! grep -Fq ". /etc/spiderclaw/pentest-pi.env" "$1"' _ "$HAK5"
INJECTED_KEY="\$(touch $TMP/installer-injected)"
assert "installer rejects shell syntax in API-key values" \
  bash -c 'source <(sed -n "/^valid_pentest_api_key()/,/^}/p" "$1"); ! valid_pentest_api_key "$2"' \
  _ "$INSTALLER" "$INJECTED_KEY"
bash -c 'source <(sed -n "/^write_pentest_api_key()/,/^}/p" "$1"); write_pentest_api_key "$2" "$3"' \
  _ "$INSTALLER" "$TMP/literal.env" "$INJECTED_KEY"
assert "atomic environment writer stores malicious-looking input literally" \
  grep -Fx "PENTEST_API_KEY=$INJECTED_KEY" "$TMP/literal.env"
assert "installer environment writer never executes API-key data" test ! -e "$TMP/installer-injected"

printf 'fixture pcap bytes\n' > "$TMP/captures/fixture.pcap"
printf 'fixture.pcap\n' > "$TMP/events"
export PATH="$STUB:$PATH"
export GP_PCAP_WATCH_DIR="$TMP/captures"
export GP_PCAP_LOG_DIR="$TMP/logs"
export GP_API_BASE="https://hub.example/api"
export PENTEST_API_KEY="fixture-secret"
export TEST_EVENTS="$TMP/events"
export TEST_PAYLOADS="$TMP/payloads"

run_watcher() {
  env "$@" bash "$WATCHER"
}

run_watcher GP_PCAP_RECEIPTS_ENABLED=0 >"$TMP/disabled.out" 2>&1
assert "metadata receipts are disabled by default" test ! -e "$TEST_PAYLOADS"

run_watcher GP_PCAP_RECEIPTS_ENABLED=1 GP_ENGAGEMENT_ID= \
  >"$TMP/no-campaign.out" 2>&1
assert "missing campaign scope prevents metadata submission" test ! -e "$TEST_PAYLOADS"
assert "missing campaign scope is surfaced in bounded local logs" \
  grep -q 'scope_missing' "$TMP/logs/rpca-cr.log"

run_watcher GP_PCAP_RECEIPTS_ENABLED=1 GP_ENGAGEMENT_ID=approved-fixture-campaign \
  >"$TMP/accepted.out" 2>&1
assert "explicit scope and opt-in permit metadata-only archive receipt" test -s "$TEST_PAYLOADS"
assert "receipt payload has the explicit campaign and source hash/size" \
  python3 - "$TEST_PAYLOADS" "$TMP/captures/fixture.pcap" <<'PY'
import hashlib, json, pathlib, sys
line = pathlib.Path(sys.argv[1]).read_text().splitlines()[-1]
body = json.loads(line)
source = pathlib.Path(sys.argv[2]).read_bytes()
assert body["engagementId"] == "approved-fixture-campaign"
assert body["fileHash"] == hashlib.sha256(source).hexdigest()
assert body["fileSizeBytes"] == len(source)
assert body["archiveMethod"] == "local"
assert "bytes" not in body
PY
assert "watcher checks for a current, operator-approved passive campaign before receipt" \
  grep -q 'operator_approved' "$WATCHER"
assert "Pi2 agent systemd logs are rate-limited" \
  grep -q 'LogRateLimitBurst=50' "$AGENT"
assert "standalone Pi2 path applies the same HTTPS/loopback transport policy" \
  grep -q 'validate_pi2_hub_url "$HUB_URL"' "$STANDALONE"
assert "archive receipt acceptance is logged without leaking API credentials" \
  bash -c 'grep -q receipt_accepted "$1" && ! grep -q fixture-secret "$1"' _ "$TMP/logs/rpca-cr.log"

if run_watcher GP_PCAP_RECEIPTS_ENABLED=1 GP_ENGAGEMENT_ID=approved-fixture-campaign \
  TEST_CAMPAIGN_STATUS=stopped >"$TMP/stopped-campaign.out" 2>&1; then
  printf '  PASS  stopped campaign cannot produce an archive receipt\n'
  PASS=$((PASS + 1))
else
  printf '  FAIL  stopped campaign must not crash the watcher\n' >&2
  FAIL=$((FAIL + 1))
fi
assert "stopped campaign produces no metadata POST" \
  test "$(wc -l < "$TEST_PAYLOADS")" -eq 1
run_watcher GP_PCAP_RECEIPTS_ENABLED=1 GP_ENGAGEMENT_ID=approved-fixture-campaign \
  TEST_CAMPAIGN_APPROVED=false >"$TMP/unapproved-campaign.out" 2>&1
assert "campaign without operator approval is denied" \
  test "$(wc -l < "$TEST_PAYLOADS")" -eq 1
run_watcher GP_PCAP_RECEIPTS_ENABLED=1 GP_ENGAGEMENT_ID=approved-fixture-campaign \
  TEST_CAMPAIGN_ID=some-other-campaign >"$TMP/mismatched-campaign.out" 2>&1
assert "campaign response ID must exactly match configured scope" \
  test "$(wc -l < "$TEST_PAYLOADS")" -eq 1

run_watcher GP_PCAP_RECEIPTS_ENABLED=1 GP_ENGAGEMENT_ID=approved-fixture-campaign \
  GP_API_BASE="http://192.168.1.12/api" >"$TMP/insecure.out" 2>&1
assert "watcher rejects cleartext remote Hub URLs" \
  grep -q receipt_failed "$TMP/logs/rpca-cr.log"
assert "cleartext remote Hub URL is not submitted" \
  test "$(wc -l < "$TEST_PAYLOADS")" -eq 1

if run_watcher GP_PCAP_MAX_FILE_BYTES=4 GP_PCAP_RECEIPTS_ENABLED=1 \
  GP_ENGAGEMENT_ID=approved-fixture-campaign >"$TMP/file-quota.out" 2>&1; then
  printf '  FAIL  oversized PCAP fails closed\n' >&2
  FAIL=$((FAIL + 1))
else
  printf '  PASS  oversized PCAP fails closed\n'
  PASS=$((PASS + 1))
fi
assert "oversized PCAP evidence remains untouched" test -f "$TMP/captures/fixture.pcap"
assert "quota failure is recorded locally" grep -q quota_exceeded "$TMP/logs/rpca-cr.log"

printf 'second fixture\n' > "$TMP/captures/second.pcapng"
if run_watcher GP_PCAP_MAX_RETAINED_BYTES=4 GP_PCAP_RECEIPTS_ENABLED=0 \
  >"$TMP/retained-quota.out" 2>&1; then
  printf '  FAIL  aggregate PCAP retention cap fails closed\n' >&2
  FAIL=$((FAIL + 1))
else
  printf '  PASS  aggregate PCAP retention cap fails closed\n'
  PASS=$((PASS + 1))
fi
assert "aggregate quota failure preserves every capture" \
  bash -c 'test -f "$1" && test -f "$2"' _ "$TMP/captures/fixture.pcap" "$TMP/captures/second.pcapng"

printf '%*s' 1100000 x > "$TMP/logs/rpca-cr.log"
run_watcher GP_PCAP_RECEIPTS_ENABLED=0 >"$TMP/rotation.out" 2>&1
assert "watcher log rotation retains at most one bounded backup" \
  bash -c 'test "$(stat -c %s "$1")" -le 1048576 && test "$(stat -c %s "$2")" -le 1048576' \
  _ "$TMP/logs/rpca-cr.log" "$TMP/logs/rpca-cr.log.1"
assert "capture remains present after log rotation" \
  bash -c 'test -f "$1" && test -f "$2"' _ "$TMP/captures/fixture.pcap" "$TMP/captures/second.pcapng"

printf '\nPi2 observability fixtures: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]