#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }
assert_contains() { grep -Fq -- "$2" "$1" || fail "expected '$2' in $1"; }
stat_mode() {
  if [[ "$(uname -s)" == Darwin ]]; then stat -f '%Lp' "$1"; else stat -c '%a' "$1"; fi
}
stat_owner() {
  if [[ "$(uname -s)" == Darwin ]]; then stat -f '%u' "$1"; else stat -c '%u' "$1"; fi
}

for script in install-c2edge.sh c2edge-daemon.sh pi-push-logs.sh activate-pi-log-push.sh; do
  bash -n "${SCRIPT_DIR}/${script}" || fail "bash syntax check failed: ${script}"
done

# Existing local config is the default source on reruns; a credential is stored
# there, never in launchd's plist. Installer functions run against fixtures.
export HOME="${TMP}/home"
mkdir -p "${HOME}/.config/gp-c2edge" "${HOME}/Library/LaunchAgents" "${TMP}/bin"
chmod 700 "${HOME}/.config/gp-c2edge"
export C2E_TEST_MODE=true
unset GP_HUB_URL GP_API_KEY GP_PI_NODES GP_EDGE_NODE_ID
export GP_C2E_RUNTIME_DIR="${TMP}/runtime"
export GP_C2E_ENV_FILE="${HOME}/.config/gp-c2edge/daemon.env"
cat > "$GP_C2E_ENV_FILE" <<'ENV'
GP_HUB_URL=http://hub.fixture:3000
GP_EDGE_NODE_ID=preserved-edge-identity
GP_API_KEY=fixture-api-secret-never-log
GP_PI_NODES=pi-fixture.local
GP_MODE=c2edge
ENV
chmod 600 "$GP_C2E_ENV_FILE"

cat > "${TMP}/bin/launchctl" <<'LAUNCHCTL'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$LAUNCHCTL_RECORD"
exit 0
LAUNCHCTL
cat > "${TMP}/bin/sleep" <<'SLEEP'
#!/usr/bin/env bash
exit 0
SLEEP
chmod +x "${TMP}/bin/launchctl" "${TMP}/bin/sleep"
export PATH="${TMP}/bin:${PATH}"
export LAUNCHCTL_RECORD="${TMP}/launchctl.calls"

(
  source "${SCRIPT_DIR}/install-c2edge.sh"
  [[ "$EDGE_NODE_ID" == preserved-edge-identity ]] || fail "installer did not preserve node identity"
  [[ "$API_KEY" == fixture-api-secret-never-log ]] || fail "installer did not read existing credential"
  ENV_FILE="${TMP}/fixture.env"
  USER_CONFIG_DIR="${HOME}/.config/gp-c2edge"
  DAEMON_ENV_FILE="$GP_C2E_ENV_FILE"
  printf 'GP_EDGE_NODE_ID=fixture-old\nGP_MODE=custom-existing\n' > "$ENV_FILE"
  configure_env >/dev/null
  assert_contains "$ENV_FILE" 'GP_EDGE_NODE_ID=fixture-old'
  assert_contains "$ENV_FILE" 'GP_MODE=custom-existing'
  ! grep -Fq 'fixture-api-secret-never-log' "$ENV_FILE" || fail "credential was written to .env.offline fixture"
  [[ "$C2E_RUNTIME_DIR" == "${TMP}/runtime" ]] || fail "runtime fixture path was not honored"
  install_daemon >/dev/null
)

PLIST="${HOME}/Library/LaunchAgents/com.guardianposse.c2edge-daemon.plist"
[[ -f "$PLIST" ]] || fail "launch agent plist was not created"
! grep -Fq 'fixture-api-secret-never-log' "$PLIST" || fail "credential found in launchd plist"
assert_contains "$PLIST" 'daemon.env'
assert_contains "$PLIST" '<key>StandardOutPath</key>  <string>/dev/null</string>'
assert_contains "$PLIST" '<key>GP_C2E_LAUNCHD_LOGGING</key> <string>false</string>'
assert_contains "$GP_C2E_ENV_FILE" 'GP_C2E_LOG_FILE='
assert_contains "$PLIST" 'GP_C2E_LAUNCHD_LOGGING'
assert_contains "$LAUNCHCTL_RECORD" 'bootout gui/'
assert_contains "$LAUNCHCTL_RECORD" 'bootstrap gui/'
assert_contains "$LAUNCHCTL_RECORD" 'enable gui/'
[[ "$(stat -c '%a' "$GP_C2E_ENV_FILE" 2>/dev/null || stat -f '%Lp' "$GP_C2E_ENV_FILE")" == 600 ]] ||
  fail "credential config is not owner-only"

# Refuse unsafe prior Mac secret config without fixing/changing it first.
UNSAFE_HOME="${TMP}/unsafe-home"
mkdir -p "${UNSAFE_HOME}/.config/gp-c2edge"
chmod 700 "${UNSAFE_HOME}/.config/gp-c2edge"
printf 'GP_API_KEY=unsafe-fixture-secret\n' > "${UNSAFE_HOME}/.config/gp-c2edge/daemon.env"
chmod 644 "${UNSAFE_HOME}/.config/gp-c2edge/daemon.env"
if HOME="$UNSAFE_HOME" C2E_TEST_MODE=true bash -c 'source "$1"' _ "${SCRIPT_DIR}/install-c2edge.sh" >/dev/null 2>&1; then
  fail "installer accepted group/world-readable secret config"
fi
[[ "$(stat -c '%a' "${UNSAFE_HOME}/.config/gp-c2edge/daemon.env" 2>/dev/null || stat -f '%Lp' "${UNSAFE_HOME}/.config/gp-c2edge/daemon.env")" == 644 ]] ||
  fail "installer changed unsafe config permissions before rejecting it"
mv "${UNSAFE_HOME}/.config/gp-c2edge/daemon.env" "${UNSAFE_HOME}/target.env"
ln -s "${UNSAFE_HOME}/target.env" "${UNSAFE_HOME}/.config/gp-c2edge/daemon.env"
if HOME="$UNSAFE_HOME" C2E_TEST_MODE=true bash -c 'source "$1"' _ "${SCRIPT_DIR}/install-c2edge.sh" >/dev/null 2>&1; then
  fail "installer accepted symlinked secret config"
fi
OWNER_HOME="${TMP}/owner-home"
OWNER_BIN="${TMP}/owner-bin"
mkdir -p "${OWNER_HOME}/.config/gp-c2edge" "$OWNER_BIN"
chmod 700 "${OWNER_HOME}/.config/gp-c2edge"
printf 'GP_API_KEY=owner-fixture-secret\n' > "${OWNER_HOME}/.config/gp-c2edge/daemon.env"
chmod 600 "${OWNER_HOME}/.config/gp-c2edge/daemon.env"
cat > "${OWNER_BIN}/stat" <<'STAT'
#!/usr/bin/env bash
if [[ "$2" == '%u' && "$3" == *'/daemon.env' ]]; then
  echo 424242
  exit 0
fi
if [[ "$2" == '%a' && "$3" == *'/daemon.env' ]]; then
  echo queried-mode >> "$OWNER_STAT_RECORD"
fi
exec /usr/bin/stat "$@"
STAT
chmod +x "${OWNER_BIN}/stat"
export OWNER_STAT_RECORD="${TMP}/owner-stat.calls"
if HOME="$OWNER_HOME" C2E_TEST_MODE=true PATH="${OWNER_BIN}:${PATH}" \
  bash -c 'source "$1"' _ "${SCRIPT_DIR}/install-c2edge.sh" >/dev/null 2>&1; then
  fail "installer accepted secret config owned by another uid"
fi
[[ "$(stat -c '%a' "${OWNER_HOME}/.config/gp-c2edge/daemon.env")" == 600 ]] ||
  fail "installer changed permissions on wrong-owner config before refusal"
[[ ! -f "$OWNER_STAT_RECORD" ]] ||
  fail "installer inspected or altered secret mode before verifying its owner"

# A configured-but-missing or symlinked daemon env path is a hard startup error.
if GP_C2E_ENV_FILE="${TMP}/missing-daemon.env" bash "${SCRIPT_DIR}/c2edge-daemon.sh" >"${TMP}/daemon-missing.out" 2>&1; then
  fail "daemon silently accepted missing configured env file"
fi
assert_contains "${TMP}/daemon-missing.out" 'refusing to start with defaults'
if [[ "$EUID" -ne 0 ]]; then
  printf 'GP_API_KEY=fixture-api-secret-never-log\n' > "${TMP}/daemon-unreadable.env"
  chmod 000 "${TMP}/daemon-unreadable.env"
  if GP_C2E_ENV_FILE="${TMP}/daemon-unreadable.env" bash "${SCRIPT_DIR}/c2edge-daemon.sh" >"${TMP}/daemon-unreadable.out" 2>&1; then
    fail "daemon silently accepted unreadable configured env file"
  fi
  assert_contains "${TMP}/daemon-unreadable.out" 'refusing to start with defaults'
  chmod 600 "${TMP}/daemon-unreadable.env"
fi
ln -s "$GP_C2E_ENV_FILE" "${TMP}/daemon-env-link"
if GP_C2E_ENV_FILE="${TMP}/daemon-env-link" bash "${SCRIPT_DIR}/c2edge-daemon.sh" >"${TMP}/daemon-link.out" 2>&1; then
  fail "daemon silently accepted symlinked configured env file"
fi
assert_contains "${TMP}/daemon-link.out" 'refusing to start with defaults'

# Exercise heartbeat diagnostics with fixture network responses. This verifies
# the shared-key beacon is not described as signed owner identity.
(
  export GP_C2E_STATE="${TMP}/state" GP_GAP_DIR="${TMP}/gaps"
  export GP_LOG_BUFFER="${TMP}/buffer" GP_KEY_DIR="${TMP}/keys"
  source "${SCRIPT_DIR}/c2edge-daemon.sh"
  curl() {
    case "$*" in
      *'/api/health'*) printf '{"ok":true}' ;;
      *'/heartbeat'*) printf '%s' "${MOCK_HEARTBEAT_RESPONSE:-{\"ok\":true}}" ;;
      *) printf '{"ok":true}' ;;
    esac
  }
  heartbeat_loop
  MOCK_HEARTBEAT_RESPONSE='{"error":"rejected"}'
  heartbeat_loop
)
DAEMON_LOG="${HOME}/Library/Logs/GP-C2Edge/daemon.log"
assert_contains "$DAEMON_LOG" 'Shared-key C2_EDGE heartbeat accepted'
assert_contains "$DAEMON_LOG" 'not signed owner identity'
assert_contains "$DAEMON_LOG" 'shared-key heartbeat was not confirmed'
! grep -Fq 'fixture-api-secret-never-log' "$DAEMON_LOG" || fail "credential found in daemon log"

# Failure responses are deliberately omitted rather than printed; output from
# the Pi sender must not echo arbitrary response text that could contain secrets.
PI_OUTPUT="$(
  export GP_PI_LOG_CACHE="${TMP}/pi/log-push-cursor" GP_PI_RETRY_DIR="${TMP}/pi/retry"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  API_KEY=fixture-api-secret-never-log
  curl() { printf '{"error":"fixture-api-secret-never-log"}'; }
  push_to_edge '[{"src":"fixture"}]' 2>&1 || true
)"
[[ "$PI_OUTPUT" != *fixture-api-secret-never-log* ]] || fail "Pi sender echoed response credentials"

# Runtime dotenv-looking input is parsed as data and shell substitutions fail
# closed; neither the daemon config nor the Pi sender executes command syntax.
INJECTION_MARKER="${TMP}/config-injection-ran"
cat > "${TMP}/pi-injected.env" <<ENV
GP_EDGE_URL=https://edge.fixture:3001
GP_API_KEY=\$(touch "${INJECTION_MARKER}")
GP_PI_NODE_ID=pi-fixture
ENV
chmod 600 "${TMP}/pi-injected.env"
if (
  export GP_PI_LOG_PUSH_CONFIG="${TMP}/pi-injected.env"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  load_env
) >/dev/null 2>&1; then
  fail "Pi sender accepted shell syntax in runtime configuration"
fi
[[ ! -e "$INJECTION_MARKER" ]] || fail "Pi sender executed injected runtime configuration"
chmod 644 "${TMP}/pi-injected.env"
if (
  export GP_PI_LOG_PUSH_CONFIG="${TMP}/pi-injected.env"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  load_env
) >/dev/null 2>&1; then
  fail "Pi sender accepted a group/world-readable runtime config"
fi
[[ "$(stat -c '%a' "${TMP}/pi-injected.env")" == 644 ]] ||
  fail "Pi sender changed the permissions on an unsafe runtime config"
chmod 600 "${TMP}/pi-injected.env"
if (
  source "${SCRIPT_DIR}/install-c2edge.sh"
  load_config_data "${TMP}/pi-injected.env"
) >/dev/null 2>&1; then
  fail "Mac installer accepted shell syntax in runtime configuration"
fi
[[ ! -e "$INJECTION_MARKER" ]] || fail "Mac installer executed injected runtime configuration"
cat > "${TMP}/daemon-injected.env" <<ENV
GP_HUB_URL=https://hub.fixture
GP_EDGE_NODE_ID=edge-fixture
GP_API_KEY=\$(touch "${INJECTION_MARKER}")
GP_PI_NODES=
ENV
chmod 600 "${TMP}/daemon-injected.env"
if GP_C2E_ENV_FILE="${TMP}/daemon-injected.env" bash "${SCRIPT_DIR}/c2edge-daemon.sh" >"${TMP}/daemon-injected.out" 2>&1; then
  fail "Mac daemon accepted shell syntax in runtime configuration"
fi
[[ ! -e "$INJECTION_MARKER" ]] || fail "Mac daemon executed injected runtime configuration"

# A hostile node ID is JSON-encoded as one value, never interpolated into
# Python source or allowed to create sibling payload fields.
(
  export GP_PI_LOG_CACHE="${TMP}/safe-json/cursor" GP_PI_RETRY_DIR="${TMP}/safe-json/retry"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  EDGE_URL=https://edge.fixture:3001
  API_KEY=fixture-api-key
  NODE_ID='pi";"unexpected":true'
  capture="${TMP}/captured-payload.json"
  curl() {
    while [[ $# -gt 0 ]]; do
      if [[ "$1" == -d ]]; then printf '%s' "$2" > "$capture"; shift 2; else shift; fi
    done
    printf '{"ok":true}'
  }
  push_to_edge '{"events":[{"src":"fixture"}],"cursor":null}' >/dev/null
  python3 - "$capture" "$NODE_ID" <<'PY' || fail "hostile Pi node ID was not safely encoded"
import json, sys
payload = json.load(open(sys.argv[1]))
assert payload["nodeId"] == sys.argv[2]
assert payload.get("unexpected") is None
PY
)
if (
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  EDGE_URL=https://edge.fixture:3001
  API_KEY=fixture-api-key
  NODE_ID='invalid node id'
  validate_config
) >/dev/null 2>&1; then
  fail "Pi sender allowed a hostile node ID through runtime validation"
fi

(
  export GP_PI_LOG_CACHE="${TMP}/pi-state-migration/state/cursor"
  export GP_PI_RETRY_DIR="${TMP}/pi-state-migration/retry"
  mkdir -p "$(dirname "$GP_PI_LOG_CACHE")" "$GP_PI_RETRY_DIR"
  chmod 755 "$(dirname "$GP_PI_LOG_CACHE")" "$GP_PI_RETRY_DIR"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  ensure_private_state || fail "Pi sender failed to migrate owned legacy state directories"
  [[ "$(stat_mode "$(dirname "$GP_PI_LOG_CACHE")")" == 700 ]] ||
    fail "Pi sender did not make the owned cursor directory private"
  [[ "$(stat_mode "$GP_PI_RETRY_DIR")" == 700 ]] ||
    fail "Pi sender did not make the owned retry directory private"
)
mkdir -p "${TMP}/pi-state-target"
ln -s "${TMP}/pi-state-target" "${TMP}/pi-state-symlink"
if (
  export GP_PI_LOG_CACHE="${TMP}/pi-state-symlink/cursor"
  export GP_PI_RETRY_DIR="${TMP}/pi-state-reject/retry"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  ensure_private_state
) >/dev/null 2>&1; then
  fail "Pi sender accepted a symlinked state directory during migration"
fi

# Behavioral cursor test: a 250-line backlog advances in 100-line batches only
# after confirmed send; later records remain eligible rather than being skipped.
(
  export GP_PI_LOG_CACHE="${TMP}/cursor-test/state/cursor"
  export GP_PI_RETRY_DIR="${TMP}/cursor-test/state/retry"
  export GP_PI_LOG_FILE="${TMP}/cursor-test/api-server.log"
  mkdir -p "$(dirname "$GP_PI_LOG_FILE")"
  seq 1 250 > "$GP_PI_LOG_FILE"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  NODE_ID=pi-cursor-test
  EDGE_URL=https://edge.fixture:3001
  API_KEY=fixture-api-key
  curl() { printf '{"ok":true}'; }

  batch="$(collect_gp_service_logs)"
  [[ "$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["cursor"].rsplit(":",1)[-1])' "$batch")" == 100 ]] ||
    fail "first collected log batch did not stop at line 100"
  [[ "$(python3 -c 'import json,sys; print(sum(1 for e in json.loads(sys.argv[1])["events"] if e.get("src") == "gp-log-file"))' "$batch")" == 100 ]] ||
    fail "first log batch did not contain exactly 100 file records"
  push_to_edge "$batch" >/dev/null || fail "first bounded batch was not accepted"
  [[ "$(cat "$GP_PI_LOG_CACHE")" == *:*:100 ]] || fail "accepted batch cursor identity/offset was not persisted"

  batch="$(collect_gp_service_logs)"
  [[ "$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["cursor"].rsplit(":",1)[-1])' "$batch")" == 200 ]] ||
    fail "second collected log batch skipped or exceeded its cursor window"
  push_to_edge "$batch" >/dev/null || fail "second bounded batch was not accepted"
  [[ "$(cat "$GP_PI_LOG_CACHE")" == *:*:200 ]] || fail "second accepted batch cursor was not persisted"

  mv "$GP_PI_LOG_FILE" "${GP_PI_LOG_FILE}.rotated"
  seq 1 250 > "$GP_PI_LOG_FILE"
  batch="$(collect_gp_service_logs)"
  [[ "$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["cursor"].rsplit(":",1)[-1])' "$batch")" == 100 ]] ||
    fail "rotated Pi log did not restart its offset at zero"
  [[ "$(python3 -c 'import json,sys; e=[e for e in json.loads(sys.argv[1])["events"] if e.get("src") == "gp-log-file"]; print(len(e), e[0].get("event"), e[-1].get("event"))' "$batch")" == "100 1 100" ]] ||
    fail "rotated Pi log skipped initial records after inode change"
)

# Retry names are unique even within one second, and a full queue leaves the
# source cursor unchanged so the unsaved batch can be collected again.
(
  export GP_PI_LOG_CACHE="${TMP}/retry-test/state/cursor"
  export GP_PI_RETRY_DIR="${TMP}/retry-test/state/retry"
  source "${SCRIPT_DIR}/pi-push-logs.sh"
  NODE_ID=pi-retry-test
  EDGE_URL=https://edge.fixture:3001
  API_KEY=fixture-api-key
  curl() { printf '{"error":"unreachable"}'; }
  report='{"events":[{"src":"fixture"}],"cursor":"1:2:7"}'
  push_to_edge "$report" >/dev/null 2>&1 || true
  push_to_edge "$report" >/dev/null 2>&1 || true
  retry_count=$(find "$GP_PI_RETRY_DIR" -maxdepth 1 -type f -name 'retry-*.json' | wc -l | tr -d ' ')
  [[ "$retry_count" == 2 ]] || fail "retry files collided within one second"
  [[ "$(cat "$GP_PI_LOG_CACHE")" == "1:2:7" ]] || fail "durably queued batch did not advance cursor"

  rm -f "$GP_PI_LOG_CACHE"
  for i in $(seq 1 18); do printf '{}' > "${GP_PI_RETRY_DIR}/retry-fixture-${i}.json"; done
  push_to_edge '{"events":[{"src":"overflow"}],"cursor":9}' >/dev/null 2>&1 || true
  retry_count=$(find "$GP_PI_RETRY_DIR" -maxdepth 1 -type f -name 'retry-*.json' | wc -l | tr -d ' ')
  [[ "$retry_count" == 20 ]] || fail "retry queue exceeded its file bound"
  [[ ! -e "$GP_PI_LOG_CACHE" ]] || fail "cursor advanced despite full retry queue"
)

# The Mac daemon uses a native macOS-compatible SHA-256 command, bounds its
# operational log to one rotated copy, and refuses to truncate pending evidence.
(
  export GP_C2E_STATE="${TMP}/mac/state" GP_GAP_DIR="${TMP}/mac/gaps"
  export GP_LOG_BUFFER="${TMP}/mac/buffer" GP_KEY_DIR="${TMP}/mac/keys"
  export GP_C2E_LOG_FILE="${TMP}/mac/daemon.log"
  mkdir -p "$GP_C2E_STATE" "$GP_GAP_DIR" "$GP_LOG_BUFFER" "$GP_KEY_DIR" "$(dirname "$GP_C2E_LOG_FILE")"
  chmod 755 "$GP_C2E_STATE" "$GP_GAP_DIR" "$GP_LOG_BUFFER" "$GP_KEY_DIR" "$(dirname "$GP_C2E_LOG_FILE")"
  source "${SCRIPT_DIR}/c2edge-daemon.sh"
  for state_dir in "$GP_C2E_STATE" "$GP_GAP_DIR" "$GP_LOG_BUFFER" "$GP_KEY_DIR" "$(dirname "$GP_C2E_LOG_FILE")"; do
    [[ "$(stat_mode "$state_dir")" == 700 ]] ||
      fail "Mac daemon did not migrate an owned legacy state directory to private mode"
  done
  ln -s "$GP_LOG_BUFFER" "${TMP}/mac/buffer-symlink"
  if (
    export GP_LOG_BUFFER="${TMP}/mac/buffer-symlink"
    source "${SCRIPT_DIR}/c2edge-daemon.sh"
  ) >/dev/null 2>&1; then
    fail "Mac daemon accepted a symlinked state directory during migration"
  fi
  if [[ "$(id -u)" == 0 ]] && nobody_uid="$(id -u nobody 2>/dev/null)" && [[ "$nobody_uid" =~ ^[0-9]+$ ]]; then
    mkdir -p "${TMP}/mac/wrong-owner-buffer"
    chown "$nobody_uid" "${TMP}/mac/wrong-owner-buffer"
    if (
      export GP_LOG_BUFFER="${TMP}/mac/wrong-owner-buffer"
      source "${SCRIPT_DIR}/c2edge-daemon.sh"
    ) >/dev/null 2>&1; then
      fail "Mac daemon changed permissions on a directory owned by another account"
    fi
    [[ "$(stat_owner "${TMP}/mac/wrong-owner-buffer")" == "$nobody_uid" ]] ||
      fail "Mac daemon changed ownership while rejecting an unsafe directory"
  fi
  digest="$(printf x | sha256_stream | awk '{print $NF}')"
  [[ "$digest" == "2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881" ]] ||
    fail "portable Mac SHA-256 helper returned the wrong digest"

  printf 'critical-evidence' > "${GP_GAP_DIR}/pending.jsonl"
  if append_capped_record "${GP_GAP_DIR}/pending.jsonl" next-record 17 "${GP_GAP_DIR}" >/dev/null 2>&1; then
    fail "evidence append ignored the bounded evidence-file limit"
  fi
  [[ "$(cat "${GP_GAP_DIR}/pending.jsonl")" == critical-evidence ]] ||
    fail "bounded evidence rejection altered previously stored bytes"

  dd if=/dev/zero of="$GP_C2E_LOG_FILE" bs=1024 count=5120 2>/dev/null
  log_info "after rotation" >/dev/null
  [[ -f "${GP_C2E_LOG_FILE}.1" && -f "$GP_C2E_LOG_FILE" ]] ||
    fail "Mac daemon did not rotate its operational log"
  [[ "$(wc -c < "${GP_C2E_LOG_FILE}.1" | tr -d ' ')" == 5242880 ]] ||
    fail "Mac daemon rotated a truncated log instead of preserving the prior bytes"

  python3 - "$GP_LOG_BUFFER" <<'PY'
import json, os, sys
directory = sys.argv[1]
for index in range(1, 23):
    value = "x" * (262000 if index <= 20 else 10)
    name = "buffer-%02d.jsonl" % index
    with open(os.path.join(directory, name), "w", encoding="utf-8") as stream:
        stream.write(json.dumps({"record": value}, separators=(",", ":")) + "\n")
PY
  flush_calls=0
  curl() {
    flush_calls=$((flush_calls + 1))
    for arg in "$@"; do
      (( ${#arg} < 4096 )) || fail "Mac daemon passed a large log payload through argv"
    done
    local payload_file=""
    while [[ $# -gt 0 ]]; do
      if [[ "$1" == -d ]]; then payload_file="${2#@}"; shift 2; else shift; fi
    done
    [[ -n "$payload_file" && -f "$payload_file" ]] ||
      fail "Mac daemon did not stream log-flush JSON from a bounded temporary file"
    python3 - "$payload_file" >> "${TMP}/flush-batch-counts" <<'PY'
import json, os, sys
raw = open(sys.argv[1], "rb").read()
payload = json.loads(raw)
print(len(payload["events"]), len(raw))
PY
    printf '{"ok":true}'
  }
  flush_log_buffer >/dev/null
  [[ "$(find "$GP_LOG_BUFFER" -maxdepth 1 -type f -name '*.jsonl' | wc -l | tr -d ' ')" == 2 ]] ||
    fail "successful first log-buffer batch stranded or deleted the wrong files"
  flush_log_buffer >/dev/null
  [[ "$(find "$GP_LOG_BUFFER" -maxdepth 1 -type f -name '*.jsonl' | wc -l | tr -d ' ')" == 0 ]] ||
    fail "older files beyond the 20-file window were stranded"
  [[ "$(awk 'NR == 1 { if ($1 != 20 || $2 < 1048576) exit 1 } NR == 2 { if ($1 != 2) exit 1 } END { if (NR != 2) exit 1 }' "${TMP}/flush-batch-counts"; echo $?)" == 0 ]] ||
    fail "Mac full log-buffer batch was not streamed within its argument and file-size bounds"
  [[ -z "$(find "$GP_C2E_STATE" -maxdepth 1 -type f -name '.flush.*' -print -quit)" ]] ||
    fail "Mac daemon left a temporary flush payload behind"

  for i in $(seq 1 64); do printf 'unflushed\n' > "${GP_LOG_BUFFER}/old-${i}.jsonl"; done
  before_count=$(find "$GP_LOG_BUFFER" -maxdepth 1 -type f -name '*.jsonl' | wc -l | tr -d ' ')
  if ingest_pi_log '{"event":"over-cap"}' >/dev/null 2>&1; then
    fail "Mac log buffer accepted records past its file-count bound"
  fi
  after_count=$(find "$GP_LOG_BUFFER" -maxdepth 1 -type f -name '*.jsonl' | wc -l | tr -d ' ')
  [[ "$before_count" == "$after_count" ]] || fail "full Mac log buffer changed existing records"
)

# The local opt-in checker requires an existing complete config, reports its
# state without showing credentials, and does not install a service by default.
cat > "${TMP}/pi.env" <<'ENV'
GP_EDGE_URL=https://edge.fixture:3001
GP_API_KEY=fixture-api-secret-never-log
GP_PI_NODE_ID=pi-fixture
ENV
chmod 600 "${TMP}/pi.env"
ACTIVATION_OUTPUT="$(bash "${SCRIPT_DIR}/activate-pi-log-push.sh" --config "${TMP}/pi.env")"
[[ "$ACTIVATION_OUTPUT" != *fixture-api-secret-never-log* ]] || fail "activation output exposed credential"
assert_contains <(printf '%s\n' "$ACTIVATION_OUTPUT") 'No service was installed or started'
cat > "${TMP}/pi-http.env" <<'ENV'
GP_EDGE_URL=http://edge.fixture:3001
GP_API_KEY=fixture-api-secret-never-log
GP_PI_NODE_ID=pi-fixture
ENV
chmod 600 "${TMP}/pi-http.env"
if ACTIVATION_OUTPUT="$(bash "${SCRIPT_DIR}/activate-pi-log-push.sh" --config "${TMP}/pi-http.env" 2>&1)"; then
  fail "plain LAN HTTP config was accepted"
fi
assert_contains <(printf '%s\n' "$ACTIVATION_OUTPUT") 'Pending/insecure: plain HTTP'
[[ "$ACTIVATION_OUTPUT" != *fixture-api-secret-never-log* ]] || fail "HTTP rejection exposed credential"
if GP_PI_LOG_PUSH_CONFIG="${TMP}/pi-http.env" bash "${SCRIPT_DIR}/pi-push-logs.sh" >"${TMP}/sender-http.out" 2>&1; then
  fail "Pi sender runtime accepted plain LAN HTTP"
fi
assert_contains "${TMP}/sender-http.out" 'Pending/insecure: plain HTTP'
! grep -Fq 'fixture-api-secret-never-log' "${TMP}/sender-http.out" || fail "Pi sender HTTP rejection exposed credential"
cat > "${TMP}/pi-loopback.env" <<'ENV'
GP_EDGE_URL=http://127.0.0.1:3001
GP_API_KEY=fixture-api-secret-never-log
GP_PI_NODE_ID=pi-fixture
ENV
chmod 600 "${TMP}/pi-loopback.env"
bash "${SCRIPT_DIR}/activate-pi-log-push.sh" --config "${TMP}/pi-loopback.env" >/dev/null
if [[ "$EUID" -ne 0 ]]; then
  if bash "${SCRIPT_DIR}/activate-pi-log-push.sh" --config "${TMP}/pi.env" --enable >"${TMP}/pi-root-required.out" 2>&1; then
    fail "Pi system-service activation did not require root"
  fi
  assert_contains "${TMP}/pi-root-required.out" 'requires root'
fi
cat > "${TMP}/bin/systemctl" <<'SYSTEMCTL'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$SYSTEMCTL_RECORD"
SYSTEMCTL
cat > "${TMP}/bin/chown" <<'CHOWN'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CHOWN_RECORD"
CHOWN
chmod +x "${TMP}/bin/systemctl" "${TMP}/bin/chown"
export SYSTEMCTL_RECORD="${TMP}/systemctl.calls"
export CHOWN_RECORD="${TMP}/chown.calls"
(
  source "${SCRIPT_DIR}/activate-pi-log-push.sh"
  CONFIG_FILE="${TMP}/pi.env"
  validate_source_file "$CONFIG_FILE" "$(id -u)"
  load_config_values "$CONFIG_FILE"
  CUSTODY_DIR="${TMP}/etc/gp-c2edge"
  CONFIG_DEST="${CUSTODY_DIR}/pi-log-push.env"
  STAGED_SCRIPT="${CUSTODY_DIR}/pi-push-logs.sh"
  UNIT_DIR="${TMP}/etc/systemd/system"
  UNIT_FILE="${UNIT_DIR}/gp-pi-log-push.service"
  mkdir -p "$UNIT_DIR"
  install_system_service
  [[ "$GP_API_KEY" == fixture-api-secret-never-log ]] || fail "generated root config lost fixture key"

  # A second run preserves the root-custody config's existing identity/key.
  config_owner() {
    if [[ "$1" == "$CONFIG_DEST" || "$1" == "$STAGED_SCRIPT" || "$1" == "$CUSTODY_DIR" ]]; then echo 0; else stat -c '%u' "$1"; fi
  }
  GP_API_KEY=changed-fixture-key
  GP_PI_NODE_ID=changed-fixture-node
  install_root_config
  [[ "$GP_API_KEY" == fixture-api-secret-never-log ]] || fail "rerun replaced preserved root config key"
  [[ "$GP_PI_NODE_ID" == pi-fixture ]] || fail "rerun replaced preserved Pi identity"
)
UNIT="${TMP}/etc/systemd/system/gp-pi-log-push.service"
CONFIG_COPY="${TMP}/etc/gp-c2edge/pi-log-push.env"
STAGED_COPY="${TMP}/etc/gp-c2edge/pi-push-logs.sh"
[[ -f "$UNIT" && -f "$CONFIG_COPY" && -f "$STAGED_COPY" ]] || fail "opt-in fixture did not render system service, root config, and staged sender"
! grep -Fq 'fixture-api-secret-never-log' "$UNIT" || fail "credential found in generated system service"
assert_contains "$UNIT" 'GP_PI_LOG_PUSH_CONFIG='
assert_contains "$UNIT" "$STAGED_COPY"
! grep -Fq "${SCRIPT_DIR}/pi-push-logs.sh" "$UNIT" || fail "service still references repo sender"
assert_contains "$UNIT" '--watch --interval 60'
assert_contains "$UNIT" 'User=root'
assert_contains "$UNIT" 'WantedBy=multi-user.target'
assert_contains "$UNIT" 'ProtectSystem=strict'
assert_contains "$UNIT" 'StateDirectory=gp-pi-log-push'
[[ "$(stat -c '%a' "$CONFIG_COPY")" == 600 ]] || fail "root config copy is not owner-only"
[[ "$(stat -c '%a' "$STAGED_COPY")" == 600 ]] || fail "staged sender copy is not root-only"
cmp -s "${SCRIPT_DIR}/pi-push-logs.sh" "$STAGED_COPY" || fail "staged sender differs from verified source"
assert_contains "$CHOWN_RECORD" 'root:root'
assert_contains "$SYSTEMCTL_RECORD" 'enable --now gp-pi-log-push.service'

# Refuse a symlinked staged destination rather than following/replacing it.
mv "$STAGED_COPY" "${TMP}/staged-sender-target.sh"
ln -s "${TMP}/staged-sender-target.sh" "$STAGED_COPY"
if (
  source "${SCRIPT_DIR}/activate-pi-log-push.sh"
  CUSTODY_DIR="${TMP}/etc/gp-c2edge"
  STAGED_SCRIPT="${CUSTODY_DIR}/pi-push-logs.sh"
  install_staged_sender
) >/dev/null 2>&1; then
  fail "staging accepted symlinked destination"
fi
[[ -L "$STAGED_COPY" ]] || fail "staging altered the refused symlink destination"
if bash "${SCRIPT_DIR}/activate-pi-log-push.sh" --config "${TMP}/missing.env" >/dev/null 2>&1; then
  fail "activation accepted missing config"
fi

# Explicitly assert honest Pi sender status in daemon and installer messaging.
assert_contains "${SCRIPT_DIR}/c2edge-daemon.sh" 'not installed/configured or verified'
assert_contains "${SCRIPT_DIR}/install-c2edge.sh" 'sender is NOT installed/configured'
assert_contains "${SCRIPT_DIR}/pi-push-logs.sh" 'LOG_BATCH_LIMIT=100'
assert_contains "${SCRIPT_DIR}/pi-push-logs.sh" 'RETRY_MAX_FILES=20'
assert_contains "${SCRIPT_DIR}/pi-push-logs.sh" 'RETRY_MAX_BYTES=1048576'

echo "PASS: c2edge installer, launchd bootstrap, credential handling, heartbeat, and Pi sender fixtures"