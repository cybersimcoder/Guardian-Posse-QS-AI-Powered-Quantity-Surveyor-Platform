#!/usr/bin/env bash
# Fixture-only verification of Packet Squirrel PCAP staging and Hub ACK gating.
# No USB hardware, capture command, or active network test is used.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT="$ROOT/scripts/offline/loot-sync.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

MOUNTS="$TMP/mounts"
SQUIRREL="$MOUNTS/squirrel"
STUB="$TMP/bin"
LOOT="$TMP/loot"
PCAP="$TMP/hub-pcap"
CALLS="$TMP/calls"
mkdir -p "$SQUIRREL/loot" "$SQUIRREL/captures/first" "$SQUIRREL/captures/second" "$STUB" "$TMP/home"

# Harmless fixture bytes; they are not captured from a network.
printf '\324\303\262\241fixture-one\n' > "$SQUIRREL/captures/first/session.pcap"
printf '\324\303\262\241fixture-two\n' > "$SQUIRREL/captures/second/session.pcap"
ln -s "$TMP/outside.pcap" "$SQUIRREL/captures/ignored-link.pcap"
printf 'not capture data' > "$TMP/outside.pcap"
touch "$CALLS"

cat > "$STUB/curl" <<'CURL_STUB'
#!/usr/bin/env bash
set -euo pipefail
response=""
url=""
data_file=""
method="GET"
sha=""
size=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -o) response="$2"; shift 2 ;;
    -w) shift 2 ;;
    --max-time) shift 2 ;;
    -X) method="$2"; shift 2 ;;
    -d) shift 2 ;;
    -H)
      case "$2" in
        X-PCAP-SHA256:*) sha="${2#X-PCAP-SHA256: }" ;;
        X-PCAP-Size:*) size="${2#X-PCAP-Size: }" ;;
      esac
      shift 2
      ;;
    --data-binary) data_file="${2#@}"; shift 2 ;;
    -s|-sS) shift ;;
    *) url="$1"; shift ;;
  esac
done

if [[ "$url" == *"/pcap/upload?"* ]]; then
  printf 'url %s\n' "$url" >> "$TEST_CALLS"
  filename="${url##*filename=}"
  printf 'upload %s\n' "$filename" >> "$TEST_CALLS"
  if [[ "${CURL_MODE:-good}" == interrupted ]]; then
    printf '{"error":"interrupted"}' > "$response"
    printf '503'
    exit 0
  fi
  actual_sha="$(sha256sum "$data_file" | awk '{print $1}')"
  actual_size="$(stat -c '%s' "$data_file")"
  if [[ "${CURL_MODE:-good}" == mismatch ]]; then actual_sha="$(printf '0%.0s' {1..64})"; fi
  printf '{"ok":true,"filename":"%s","sizeBytes":%s,"sha256":"%s","duplicate":false}' \
    "$filename" "$actual_size" "$actual_sha" > "$response"
  [[ -n "$sha" && "$size" == "$actual_size" ]] || {
    printf '422'
    exit 0
  }
  printf '200'
elif [[ "$url" == *"/loot/ingest" ]]; then
  printf 'url %s\n' "$url" >> "$TEST_CALLS"
  printf 'receipt\n' >> "$TEST_CALLS"
  printf '{"ok":true,"artifact":{"id":"fixture-loot"}}' > "$response"
  printf '200'
else
  printf '{"error":"unexpected route"}' > "$response"
  printf '404'
fi
CURL_STUB
chmod +x "$STUB/curl"

run_sync() {
  local mode="${1:-good}"
  local hub_url="${2:-http://fixture-hub}"
  CURL_MODE="$mode" TEST_CALLS="$CALLS" PATH="$STUB:$PATH" \
    HOME="$TMP/home" USER="fixture" KOJIE_API_KEY="fixture-only-key" \
    bash "$SCRIPT" \
      --device squirrel \
      --mount-base "$MOUNTS" \
      --loot-dir "$LOOT" \
      --pcap-dir "$PCAP" \
      --hub-url "$hub_url" 2>&1
}

failures=0
assert() {
  local condition="$1" message="$2"
  if eval "$condition"; then printf '  OK  %s\n' "$message"
  else printf ' FAIL %s\n' "$message" >&2; failures=$((failures+1))
  fi
}

if output="$(run_sync good)"; then rc=0; else rc=$?; fi
[[ "$rc" -eq 0 ]] || printf '%s\n' "$output" >&2
assert '[[ "$rc" -eq 0 ]]' "Packet Squirrel v1 fixture stages and uploads successfully"
assert '[[ "$(grep -c "^upload " "$CALLS")" -eq 2 ]]' "two fixture PCAP files upload"
assert '[[ "$(grep -c "^receipt$" "$CALLS")" -eq 2 ]]' "each successful exact Hub acknowledgement gates one metadata receipt"
assert '[[ "$(find "$PCAP" -maxdepth 1 -type f -name "*.pcap" | wc -l | tr -d " ")" -eq 2 ]]' "Hub-local directory receives both regular PCAP files"
assert '[[ "$(find "$LOOT" -type f -name "*.pcap" | wc -l | tr -d " ")" -eq 2 ]]' "verified staging copies are preserved"
assert '[[ "$(find "$LOOT" -type l | wc -l | tr -d " ")" -eq 0 ]]' "mounted symlinks are never staged"
assert '[[ "$(find "$PCAP" -maxdepth 1 -type f -printf "%f\n" | sort -u | wc -l | tr -d " ")" -eq 2 ]]' "same source basename cannot collide"

assert_hub_prefix() {
  local input="$1" expected_api="$2" prefix_output prefix_rc
  : > "$CALLS"
  if prefix_output="$(run_sync good "$input")"; then prefix_rc=0; else prefix_rc=$?; fi
  assert '[[ "$prefix_rc" -eq 0 ]]' "sync succeeds with HUB_URL=$input"
  assert 'grep -Fq "url '"$expected_api"'/loot/pcap/upload?filename=" "$CALLS"' "normalizes $input for PCAP upload"
  assert 'grep -Fxq "url '"$expected_api"'/loot/ingest" "$CALLS"' "normalizes $input for metadata receipt"
}
assert_hub_prefix "http://fixture-hub" "http://fixture-hub/api"
assert_hub_prefix "http://fixture-hub/api-server" "http://fixture-hub/api-server/api"
assert_hub_prefix "http://fixture-hub/api-server/api" "http://fixture-hub/api-server/api"
assert_hub_prefix "http://fixture-hub/api" "http://fixture-hub/api"

: > "$CALLS"
if output="$(run_sync interrupted)"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -ne 0 ]]' "interrupted Hub upload reports failure"
assert '[[ "$(grep -c "^upload " "$CALLS")" -eq 2 ]]' "interrupted upload retains staged local files for retry"
assert '[[ "$(grep -c "^receipt$" "$CALLS" || true)" -eq 0 ]]' "interrupted upload never issues a success metadata receipt"

: > "$CALLS"
if output="$(run_sync mismatch)"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -ne 0 ]]' "mismatched Hub digest acknowledgement reports failure"
assert '[[ "$(grep -c "^receipt$" "$CALLS" || true)" -eq 0 ]]' "mismatched digest never issues a success metadata receipt"

: > "$CALLS"
mkdir -p "$TMP/real-pcap"
ln -s "$TMP/real-pcap" "$TMP/pcap-symlink"
if CURL_MODE=good TEST_CALLS="$CALLS" PATH="$STUB:$PATH" HOME="$TMP/home" USER="fixture" \
  KOJIE_API_KEY="fixture-only-key" bash "$SCRIPT" \
    --device squirrel --mount-base "$MOUNTS" --loot-dir "$TMP/symlink-test-loot" \
    --pcap-dir "$TMP/pcap-symlink" --hub-url "http://fixture-hub" >/dev/null 2>&1; then
  rc=0
else
  rc=$?
fi
assert '[[ "$rc" -ne 0 ]]' "symlinked local Hub storage is rejected"
assert '[[ ! -s "$CALLS" ]]' "unsafe storage path performs no upload or receipt request"

printf '\nPacket Squirrel fixture: %s failure(s)\n' "$failures"
[[ "$failures" -eq 0 ]]