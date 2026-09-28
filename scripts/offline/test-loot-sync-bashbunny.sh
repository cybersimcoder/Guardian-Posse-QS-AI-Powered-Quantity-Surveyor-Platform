#!/usr/bin/env bash
# Synthetic-mount integration tests for safe Bash Bunny local loot staging.
# No Hak5 hardware or network activity is used.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT="$ROOT/scripts/offline/loot-sync.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

MOUNTS="$TMP/mounts"
BUNNY="$MOUNTS/pi/BASHBUNNY"
SOURCE="$BUNNY/loot"
LOOT="$TMP/local-loot"
STUB="$TMP/bin"
CALLS="$TMP/calls"
HOME_FIXTURE="$TMP/home"
mkdir -p "$SOURCE/first" "$SOURCE/second" "$STUB" "$HOME_FIXTURE"

# Opaque, harmless fixture bytes; both different files intentionally share a basename.
printf '\000Bunny fixture one\377\n' > "$SOURCE/first/shared.bin"
printf '\001Bunny fixture two\376\n' > "$SOURCE/second/shared.bin"
printf 'external bytes must not be copied\n' > "$TMP/outside.bin"
ln -s "$TMP/outside.bin" "$SOURCE/external-link.bin"

cat > "$STUB/mountpoint" <<'MOUNTPOINT_STUB'
#!/usr/bin/env bash
[[ "${FIXTURE_MOUNTED:-0}" == 1 ]]
MOUNTPOINT_STUB
chmod +x "$STUB/mountpoint"

cat > "$STUB/curl" <<'CURL_STUB'
#!/usr/bin/env bash
set -euo pipefail
response=""
url=""
payload=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -o) response="$2"; shift 2 ;;
    -w) shift 2 ;;
    -s|-sS) shift ;;
    --max-time) shift 2 ;;
    -X|-H) shift 2 ;;
    -d) payload="$2"; shift 2 ;;
    *) url="$1"; shift ;;
  esac
done
printf 'request %s\n' "$url" >> "$TEST_CALLS"
printf 'payload %s\n' "$payload" >> "$TEST_CALLS"
printf '{"ok":true,"artifact":{"id":"fixture-loot"}}' > "$response"
printf '200'
CURL_STUB
chmod +x "$STUB/curl"
: > "$CALLS"

run_sync() {
  local mounted="${1:-1}" hub="${2:-http://127.0.0.1}" offline="${3:-}" loot="${4:-$LOOT}"
  local -a extra=()
  [[ "$offline" == offline ]] && extra+=(--offline-only)
  FIXTURE_MOUNTED="$mounted" TEST_CALLS="$CALLS" PATH="$STUB:$PATH" \
    HOME="$HOME_FIXTURE" USER="fixture" KOJIE_API_KEY="fixture-only-key" \
    GP_LOOT_SYNC_ENV_FILE="$HOME_FIXTURE/no-config" \
    bash "$SCRIPT" --device bashbunny --mount-base "$MOUNTS" --loot-dir "$loot" \
      --hub-url "$hub" "${extra[@]}" 2>&1
}

failures=0
assert() {
  local condition="$1" message="$2"
  if eval "$condition"; then printf '  OK  %s\n' "$message"
  else printf ' FAIL %s\n' "$message" >&2; failures=$((failures+1))
  fi
}

# An ordinary directory that merely resembles a mount is not a successful live sync.
if output="$(run_sync 0)"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -ne 0 ]]' "a live Bash Bunny sync fails when the device is not mounted"
assert '[[ ! -d "$LOOT" ]]' "an unmounted device creates no local staging directory"
assert '[[ ! -s "$CALLS" ]]' "an unmounted device makes no Hub request"

# Any symlink is rejected before files are copied; the source data remains intact.
if output="$(run_sync 1)"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -ne 0 ]]' "a symlink in Bunny loot fails visibly"
assert 'grep -Fq "symlink rejected" <<< "$output"' "failure identifies the rejected symlink"
assert '[[ -f "$SOURCE/first/shared.bin" && -f "$SOURCE/second/shared.bin" && -L "$SOURCE/external-link.bin" ]]' \
  "source files and symlink remain untouched on failure"
assert '[[ "$(find "$LOOT" -type f 2>/dev/null | wc -l | tr -d " ")" -eq 0 ]]' \
  "preflight rejection stages no partial files"
assert '[[ ! -s "$CALLS" ]]' "symlink rejection makes no Hub request"

# Without opt-in, even a hosted URL remains a local-only success.
rm "$SOURCE/external-link.bin"
: > "$CALLS"
HOSTED_LOCAL_ONLY="$TMP/hosted-local-only-loot"
if output="$(run_sync 1 "https://hosted.example" "" "$HOSTED_LOCAL_ONLY")"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -eq 0 ]]' "hosted URL without notification opt-in succeeds as a local-only sync"
assert 'grep -Fq "remote metadata was skipped" <<< "$output"' "hosted local-only status is explicit"
assert '[[ ! -s "$CALLS" ]]' "hosted local-only sync makes no shared-key request"
assert '[[ "$(find "$HOSTED_LOCAL_ONLY" -type f -name shared.bin | wc -l | tr -d " ")" -eq 2 ]]' \
  "hosted local-only sync retains verified files"

# An explicit offline-only request rejects hosted targets after safe local retention.
: > "$CALLS"
HOSTED_LOOT="$TMP/hosted-local-loot"
if output="$(run_sync 1 "https://hosted.example" offline "$HOSTED_LOOT")"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -ne 0 ]]' "a hosted Bash Bunny metadata target is rejected"
assert 'grep -Fq "non-private Hub target" <<< "$output"' "hosted-target rejection is explicit"
assert '[[ ! -s "$CALLS" ]]' "hosted target rejection makes no shared-key request"
assert '[[ "$(find "$HOSTED_LOOT" -type f -name shared.bin | wc -l | tr -d " ")" -eq 2 ]]' \
  "verified local files remain available after hosted notification rejection"

# Private target notification requires the explicit offline-only opt-in.
: > "$CALLS"
if output="$(run_sync 1 "http://127.0.0.1" offline)"; then rc=0; else rc=$?; fi
[[ "$rc" -eq 0 ]] || printf '%s\n' "$output" >&2
assert '[[ "$rc" -eq 0 ]]' "regular Bash Bunny loot stages successfully"
assert 'grep -q "sha256=.*size=.*B" <<< "$output"' "the operator sees verified SHA-256 and byte sizes"
DEST="$(find "$LOOT" -type f -path '*/first/shared.bin' -printf '%h\n' | sed 's#/first$##' | head -1)"
assert '[[ -n "$DEST" ]]' "staging uses a unique folder under the configured local loot directory"
assert '[[ -f "$DEST/first/shared.bin" && -f "$DEST/second/shared.bin" ]]' \
  "duplicate basenames remain distinct through their relative paths"
assert 'cmp -s "$SOURCE/first/shared.bin" "$DEST/first/shared.bin" && cmp -s "$SOURCE/second/shared.bin" "$DEST/second/shared.bin"' \
  "both staged files contain the exact source bytes"
assert '[[ "$(sha256sum "$SOURCE/first/shared.bin" | awk "{print \$1}")" == "$(sha256sum "$DEST/first/shared.bin" | awk "{print \$1}")" ]] && [[ "$(stat -c "%s" "$SOURCE/first/shared.bin")" == "$(stat -c "%s" "$DEST/first/shared.bin")" ]]' \
  "first staged file SHA-256 and size match its source"
assert '[[ "$(sha256sum "$SOURCE/second/shared.bin" | awk "{print \$1}")" == "$(sha256sum "$DEST/second/shared.bin" | awk "{print \$1}")" ]] && [[ "$(stat -c "%s" "$SOURCE/second/shared.bin")" == "$(stat -c "%s" "$DEST/second/shared.bin")" ]]' \
  "second staged file SHA-256 and size match its source"
assert '[[ "$(grep -c "^request " "$CALLS")" -eq 1 ]]' "one metadata receipt request follows complete local staging"
assert '! grep -Fq "shared.bin" "$CALLS"' "metadata payload does not leak filenames"
assert '! grep -Fq "Preview" <<< "$output"' "operator output omits filename-preview summaries"

# Explicit opt-in with a private endpoint is required; without it the copy is local-only.
: > "$CALLS"
NO_OPT_IN_LOOT="$TMP/no-opt-in-loot"
if output="$(run_sync 1 "http://127.0.0.1" "" "$NO_OPT_IN_LOOT")"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -eq 0 ]]' "private-Hub local collection succeeds without notification opt-in"
assert 'grep -Fq "remote metadata was skipped" <<< "$output"' "local-only completion clearly reports skipped notification"
assert '[[ ! -s "$CALLS" ]]' "private target without --offline-only makes no request"

# Dry-run must remain non-networking even when the offline opt-in is supplied.
: > "$CALLS"
if output="$(FIXTURE_MOUNTED=1 TEST_CALLS="$CALLS" PATH="$STUB:$PATH" HOME="$HOME_FIXTURE" USER=fixture \
  GP_LOOT_SYNC_ENV_FILE="$HOME_FIXTURE/no-config" bash "$SCRIPT" --device bashbunny \
    --mount-base "$MOUNTS" --loot-dir "$TMP/dry-run-loot" --hub-url http://127.0.0.1 \
    --offline-only --dry-run 2>&1)"; then rc=0; else rc=$?; fi
assert '[[ "$rc" -eq 0 ]]' "dry-run succeeds as a preview"
assert 'grep -Fq "no remote metadata notification" <<< "$output"' "dry-run states that no notification is sent"
assert '[[ ! -s "$CALLS" ]]' "dry-run never invokes curl"

printf '\nBash Bunny fixture: %s failure(s)\n' "$failures"
[[ "$failures" -eq 0 ]]