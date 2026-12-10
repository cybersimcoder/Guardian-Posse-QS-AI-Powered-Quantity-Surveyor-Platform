#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CHECK="$SCRIPT_DIR/check-hub-port-collisions.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin" "$TMP/no-probe"

cat > "$TMP/bin/ss" <<'SS'
#!/bin/sh
case "${GP_TEST_SS_MODE:-clear}:$*" in
  conflict:*"sport = :8080"*)
    printf 'LISTEN 0 128 127.0.0.1:8080 0.0.0.0:* users:(("foreign service",pid=1234,fd=5))\n'
    ;;
  occupied-first:*"sport = :18800"*|exhausted:*)
    printf 'LISTEN 0 128 127.0.0.1:18800 0.0.0.0:* users:(("foreign",pid=1234,fd=5))\n'
    ;;
  hang:*) exec sleep 30 ;;
  fail:*) exit 2 ;;
esac
exit 0
SS
chmod +x "$TMP/bin/ss"

pass() { printf '  PASS  %s\n' "$*"; }
fail() { printf '  FAIL  %s\n' "$*" >&2; exit 1; }

if [ -f "$SCRIPT_DIR/../jacob/packaging-inputs.cjs" ]; then
  UNIFIED_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
    -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/bin:$PATH" \
    bash "$CHECK" --env-file "$TMP/no-env")"
  grep -q '"service":"guardian-qs","port":5173' <<<"$UNIFIED_OUT" ||
    fail "unified Hub must retain its frontend"
  ! grep -q '"service":"autospec"\|"service":"forward-plan-engine"' <<<"$UNIFIED_OUT" ||
    fail "unified Hub must not reserve dormant sibling listeners"
  pass "unified source reserves one frontend, API and Nucleus listeners"
fi

# Preserve the historical non-unified contract and all probe failure cases
# independently of the current checkout's single-frontend descriptor.
mkdir -p "$TMP/legacy/scripts/offline/lib"
cp "$CHECK" "$TMP/legacy/scripts/offline/check-hub-port-collisions.sh"
cp "$SCRIPT_DIR/lib/hub-port-config.sh" "$TMP/legacy/scripts/offline/lib/"
CHECK="$TMP/legacy/scripts/offline/check-hub-port-collisions.sh"

# Defaults must match start.sh, including the corrected Guardian QS port.
DEFAULT_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/bin:$PATH" \
  bash "$CHECK" --env-file "$TMP/no-env")"
grep -q '"service":"guardian-qs","port":5173' <<<"$DEFAULT_OUT" ||
  fail "default Guardian QS port must be 5173"
grep -q '"service":"autospec","port":5184' <<<"$DEFAULT_OUT" ||
  fail "default full Hub must include sibling listeners"
! grep -q '"service":"bfs-recruiter-guide-reference"' <<<"$DEFAULT_OUT" ||
  fail "the deleted reference must not remain in the active Hub"
if FPE_COLLISION_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  GUARDIAN_PORT=5174 CORE_ONLY=0 PATH="$TMP/bin:$PATH" \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "custom Guardian QS port must not overlap Forward Plan Engine"
fi
grep -q 'selected Hub services share port 5174' <<<"$FPE_COLLISION_OUT" ||
  fail "FPE/configured Guardian QS collision must be explicit"
env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  GUARDIAN_PORT=5175 CORE_ONLY=0 PATH="$TMP/bin:$PATH" \
  bash "$CHECK" --env-file "$TMP/no-env" >"$TMP/retired-port.out" ||
  fail "the deleted guide must no longer reserve port 5175"
pass "happy default full-Hub preflight"

SELECTED="$(env PATH="$TMP/bin:$PATH" GP_TEST_SS_MODE=conflict bash "$CHECK" \
  --env-file "$TMP/no-env" --local-config-only --select-api-port)"
[[ "$SELECTED" == 18800 ]] || fail "fresh selection must leave occupied nginx/8080 alone"
SELECTED="$(env PATH="$TMP/bin:$PATH" GP_TEST_SS_MODE=occupied-first bash "$CHECK" \
  --env-file "$TMP/no-env" --local-config-only --select-api-port)"
[[ "$SELECTED" == 18801 ]] || fail "fresh selection must skip an occupied dedicated API port"
printf 'NUCLEUS_ENCODER_PORT=18800\nCORE_ONLY=1\n' > "$TMP/reserved.env"
SELECTED="$(env PATH="$TMP/bin:$PATH" GP_TEST_SS_MODE=clear bash "$CHECK" \
  --env-file "$TMP/reserved.env" --local-config-only --select-api-port)"
[[ "$SELECTED" == 18801 ]] || fail "fresh selection must skip another configured Hub service"
for mode in fail exhausted; do
  if env PATH="$TMP/bin:$PATH" GP_TEST_SS_MODE="$mode" bash "$CHECK" \
    --env-file "$TMP/no-env" --local-config-only --select-api-port > "$TMP/select.out" 2>&1; then
    fail "selection must reject $mode probe state"
  fi
done
pass "fresh dedicated API selection skips nginx, occupied/reserved ports and fails closed"

# Local config is read as port data only; caller-selected port variables retain
# start.sh precedence, and no credential value is emitted.
cat > "$TMP/env.offline" <<'ENV'
export PORT="9001" # quoted dotenv comment
export NUCLEUS_ENCODER_PORT=9002
NUCLEUS_DECODER_PORT='9003' # another comment
GUARDIAN_PORT=9004
CORE_ONLY=1
SESSION_SECRET=never-print-this
ENV
OVERRIDE_OUT="$(env -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT PATH="$TMP/bin:$PATH" PORT=9010 \
  bash "$CHECK" --env-file "$TMP/env.offline")"
grep -q '"service":"api","port":9010' <<<"$OVERRIDE_OUT" ||
  fail "caller API override must win over local config"
grep -q '"service":"guardian-qs","port":9004' <<<"$OVERRIDE_OUT" ||
  fail "local Guardian QS override must be honored"
grep -q '"service":"nucleus-encoder","port":9002' <<<"$OVERRIDE_OUT" ||
  fail "local Nucleus encoder override must be honored"
! grep -q 'never-print-this' <<<"$OVERRIDE_OUT" ||
  fail "local secret was printed"
! grep -q '"service":"autospec"' <<<"$OVERRIDE_OUT" ||
  fail "CORE_ONLY should skip sibling listeners"
! grep -q '"service":"bfs-recruiter-guide-reference"' <<<"$OVERRIDE_OUT" ||
  fail "CORE_ONLY should also skip the BFS frontend"
EMPTY_OVERRIDE_OUT="$(env -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT PATH="$TMP/bin:$PATH" PORT= \
  bash "$CHECK" --env-file "$TMP/env.offline")"
grep -q '"service":"api","port":9001' <<<"$EMPTY_OVERRIDE_OUT" ||
  fail "empty caller value should defer to local config"
LOCAL_ONLY_OUT="$(env PATH="$TMP/bin:$PATH" PORT=9010 \
  bash "$CHECK" --env-file "$TMP/env.offline" --local-config-only)"
grep -q '"service":"api","port":9001' <<<"$LOCAL_ONLY_OUT" ||
  fail "installer-style local-only mode must ignore caller PORT"
CLI_PORT_OUT="$(env PATH="$TMP/bin:$PATH" PORT=9010 \
  bash "$CHECK" --env-file "$TMP/env.offline" --local-config-only --api-port 9011)"
grep -q '"service":"api","port":9011' <<<"$CLI_PORT_OUT" ||
  fail "explicit installer --port must override local config and caller PORT"
pass "explicit local-config/caller overrides without secret output"

# CORE_ONLY empty is an actual local assignment and clears an inherited value.
printf 'CORE_ONLY=\n' > "$TMP/core-only-empty.env"
CORE_EMPTY_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT PATH="$TMP/bin:$PATH" CORE_ONLY=1 \
  bash "$CHECK" --env-file "$TMP/core-only-empty.env")"
grep -q '"service":"autospec"' <<<"$CORE_EMPTY_OUT" ||
  fail "empty local CORE_ONLY must clear inherited CORE_ONLY=1"

# Expressions affecting reserved keys are rejected without being executed.
printf 'PORT=$(touch %s)\n' "$TMP/untrusted-was-executed" > "$TMP/unsafe.env"
if UNSAFE_OUT="$(env -u PORT PATH="$TMP/bin:$PATH" \
  bash "$CHECK" --env-file "$TMP/unsafe.env" 2>&1)"; then
  fail "reserved shell expressions must be rejected"
fi
[[ ! -e "$TMP/untrusted-was-executed" ]] ||
  fail "port parser executed an env-file expression"
grep -q 'unsupported or invalid reserved port/profile syntax' <<<"$UNSAFE_OUT" ||
  fail "unsupported reserved syntax should produce explicit failure"
pass "reserved dotenv syntax is strict and non-executing"

# A foreign listener causes a hard failure; output is limited to sanitized
# process name and PID, not argv or environment.
CONFLICT_OUT=""
if CONFLICT_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/bin:$PATH" GP_TEST_SS_MODE=conflict \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "occupied foreign listener must fail closed"
fi
grep -q '"pid":"1234","name":"foreign_service"' <<<"$CONFLICT_OUT" ||
  fail "conflict should identify only sanitized PID/name"
! grep -q 'fd=5\|sport =\|users:' <<<"$CONFLICT_OUT" ||
  fail "probe details/arguments leaked"
grep -q 'stop only the verified owning Hub unit' <<<"$CONFLICT_OUT" ||
  fail "conflict remediation must not suggest killing an unverified PID"
pass "foreign-listener collision fails closed with sanitized diagnostics"

# Both platform probes are deadline-bounded and timeout is an unknown state.
if HANG_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/bin:$PATH" GP_TEST_SS_MODE=hang \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "hung ss probe must fail closed"
fi
grep -q 'listener probe failed' <<<"$HANG_OUT" ||
  fail "ss timeout must report unknown probe state"
pass "Linux listener probe timeout fails closed"

mkdir -p "$TMP/mac-bin"
cat > "$TMP/mac-bin/uname" <<'UNAME'
#!/bin/sh
echo Darwin
UNAME
cat > "$TMP/mac-bin/lsof" <<'LSOF'
#!/bin/sh
case "${GP_TEST_LSOF_MODE:-none}:$*" in
  none:*) exit 1 ;;
  empty-zero:*) exit 0 ;;
  status1-data:*) printf 'unparsed output\n'; exit 1 ;;
  status2:*) exit 2 ;;
  hang:*) exec sleep 30 ;;
  parsed:*)
    printf 'COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME\n'
    printf 'node 4321 me 12u IPv4 1234 0t0 TCP *:8080 (LISTEN)\n'
    ;;
  multiple:*)
    printf 'COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME\n'
    printf 'node 4321 me 12u IPv4 1234 0t0 TCP *:18080 (LISTEN)\n'
    printf 'node 4321 me 13u IPv6 1235 0t0 TCP *:18080 (LISTEN)\n'
    printf 'other@name 9876 me 14u IPv4 1236 0t0 TCP *:18080 (LISTEN)\n'
    ;;
esac
exit 0
LSOF
chmod +x "$TMP/mac-bin/uname" "$TMP/mac-bin/lsof"
ln -s "$(command -v dirname)" "$TMP/mac-bin/dirname"

MAC_EMPTY_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin:$PATH" GP_TEST_LSOF_MODE=none \
  bash "$CHECK" --env-file "$TMP/no-env")"
grep -q '"service":"api","port":8080,"status":"clear"' <<<"$MAC_EMPTY_OUT" ||
  fail "lsof status 1 with empty output is the only no-match case"
if MAC_LISTENER_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin:$PATH" GP_TEST_LSOF_MODE=parsed \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "parsed lsof listener must be treated as occupied"
fi
grep -q '"pid":"4321","name":"node"' <<<"$MAC_LISTENER_OUT" ||
  fail "lsof listener should expose only sanitized PID/name"
printf 'PORT=18080\n' > "$TMP/field-api-port.env"
if MAC_MULTIPLE_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin:$PATH" GP_TEST_LSOF_MODE=multiple \
  bash "$CHECK" --env-file "$TMP/field-api-port.env" --local-config-only 2>&1)"; then
  fail "multiple macOS listeners must remain a hard conflict"
fi
node - "$MAC_MULTIPLE_OUT" <<'NODE'
const assert = require("node:assert/strict");
const rows = process.argv[2].trim().split("\n").map(line => JSON.parse(line));
const services = rows.filter(row => "service" in row);
assert.equal(services.length, 14, "exactly one valid JSON record per selected service");
assert.equal(new Set(services.map(row => row.service)).size, services.length);
assert.equal(services[0].service, "api");
assert.equal(services[0].port, 18080, "preserve the field API port");
for (const row of services) {
  assert.equal(row.status, "occupied");
  assert.ok(Number.isInteger(row.port));
  assert.deepEqual(row.listeners, [
    { pid: "4321", name: "node" },
    { pid: "4321", name: "node" },
    { pid: "9876", name: "other_name" },
  ]);
}
assert.equal(rows.length, services.length + 1, "one final fail-closed summary, no duplicated printf records");
assert.equal(rows[services.length].ok, false);
NODE
pass "macOS listener arrays are valid JSON with one record per service and preserved API port"
if MAC_STATUS2_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin:$PATH" GP_TEST_LSOF_MODE=status2 \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "lsof status 2 with empty output must fail closed"
fi
grep -q 'listener probe failed' <<<"$MAC_STATUS2_OUT" ||
  fail "lsof status 2 must remain unknown"
if MAC_STATUS1_DATA_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin:$PATH" GP_TEST_LSOF_MODE=status1-data \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "lsof status 1 with output must fail closed"
fi
grep -q 'listener probe failed' <<<"$MAC_STATUS1_DATA_OUT" ||
  fail "lsof status 1 with output must remain unknown"
if MAC_EMPTY_ZERO_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin:$PATH" GP_TEST_LSOF_MODE=empty-zero \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "lsof status 0 with no parseable output must fail closed"
fi
grep -q 'unparsed data' <<<"$MAC_EMPTY_ZERO_OUT" ||
  fail "lsof status 0 with empty output must remain unknown"
if MAC_HANG_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin:$PATH" GP_TEST_LSOF_MODE=hang \
  bash "$CHECK" --env-file "$TMP/no-env" 2>&1)"; then
  fail "hung lsof probe must fail closed"
fi
grep -q 'listener probe failed' <<<"$MAC_HANG_OUT" ||
  fail "lsof timeout must report unknown probe state"
pass "macOS lsof exit-status and timeout handling"

if NO_PERL_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/mac-bin" "$BASH" "$CHECK" \
  --env-file "$TMP/no-env" 2>&1)"; then
  fail "missing bounded probe timer must fail closed"
fi
grep -q 'bounded probe timer unavailable' <<<"$NO_PERL_OUT" ||
  fail "missing Perl timer must produce an explicit error"
pass "listener probing refuses to run without a timeout dependency"

# Build a minimal PATH where platform basics exist but the listener probe does
# not, proving unknown state aborts rather than treating the port as clear.
for tool in awk dirname; do
  ln -s "$(command -v "$tool")" "$TMP/no-probe/$tool"
done
cat > "$TMP/no-probe/uname" <<'UNAME'
#!/bin/sh
echo Linux
UNAME
chmod +x "$TMP/no-probe/uname"
if PROBE_OUT="$(env -u PORT -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
  -u GUARDIAN_PORT -u CORE_ONLY PATH="$TMP/no-probe" "$BASH" "$CHECK" \
  --env-file "$TMP/no-env" 2>&1)"; then
  fail "missing listener probe must fail closed"
fi
grep -q 'listener probe unavailable' <<<"$PROBE_OUT" ||
  fail "missing probe must produce an explicit error"
pass "unknown listener state fails closed"

START_GUARD_LINE="$(grep -n 'bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh"' \
  "$SCRIPT_DIR/start.sh" | head -1 | cut -d: -f1)"
START_MUTATION_LINE="$(grep -n 'provision-governed-nucleus-runtime.sh' \
  "$SCRIPT_DIR/start.sh" | tail -1 | cut -d: -f1)"
[[ "$START_GUARD_LINE" =~ ^[0-9]+$ && "$START_MUTATION_LINE" =~ ^[0-9]+$ &&
   "$START_GUARD_LINE" -lt "$START_MUTATION_LINE" ]] ||
  fail "start.sh must collision-check before the first provisioning mutation"
INSTALL_GUARD_LINE="$(grep -n 'bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh"' \
  "$SCRIPT_DIR/install-mac-hub.sh" | head -1 | cut -d: -f1)"
INSTALL_MUTATION_LINE="$(grep -n 'step "1. Homebrew"' \
  "$SCRIPT_DIR/install-mac-hub.sh" | head -1 | cut -d: -f1)"
[[ "$INSTALL_GUARD_LINE" =~ ^[0-9]+$ && "$INSTALL_MUTATION_LINE" =~ ^[0-9]+$ &&
   "$INSTALL_GUARD_LINE" -lt "$INSTALL_MUTATION_LINE" ]] ||
  fail "install-mac-hub.sh must collision-check before installation work"
pass "startup and installer preflights precede their mutation paths"
grep -qF 'HUB_PORT="${PORT_OVERRIDE:-${STORED_HUB_PORT:-${_SELECTED_API_PORT:-18800}}}"' \
  "$SCRIPT_DIR/install-mac-hub.sh" ||
  fail "installer health/config URLs must follow explicit --port then stored .env port"

if START_FLAG_OUT="$(bash "$SCRIPT_DIR/start.sh" --port 8080 2>&1)"; then
  fail "unsupported start.sh --port must be rejected"
fi
grep -q 'unsupported start.sh argument' <<<"$START_FLAG_OUT" ||
  fail "unknown startup flags need explicit error"
pass "unsupported start flags fail before startup work"

# Execute the real environment-resolution block only, with a synthetic root
# and a stub collision gate. Never execute the rest of the host startup script.
grep -Fxq 'export GQS_PORT="$GUARDIAN_PORT"' "$SCRIPT_DIR/start.sh" ||
  fail "startup must export the selected UI port to the API health probe"
START_PORT_BLOCK="$(awk '
  /^_CALLER_PORT=/ { capture=1 }
  # The real lifecycle handshake is tested separately with real Bash children.
  # This fixture executes only environment/port resolution, not host lifecycle.
  /^# Startup and operator stop\/uninstall/ { lifecycle=1 }
  /^echo "Loading environment/ { lifecycle=0 }
  lifecycle { next }
  capture { print }
  /^export GQS_PORT=/ { exit }
' "$SCRIPT_DIR/start.sh")"
[[ "$START_PORT_BLOCK" == *'_CALLER_PORT='* ]] ||
  fail "startup environment-resolution block was not found"
mkdir -p "$TMP/startup-root/scripts/offline/lib"
printf '#!/bin/bash\nexit 0\n' \
  > "$TMP/startup-root/scripts/offline/check-hub-port-collisions.sh"
# This fixture isolates port resolution. Source completeness is exercised by
# test-hub-platform-sources.mjs against the real helper and current-app fixtures.
printf 'gp_hub_require_platform_sources() { return 0; }\n' \
  > "$TMP/startup-root/scripts/offline/lib/hub-platform-sources.sh"
printf '\n' > "$TMP/startup-default.env"
printf 'GUARDIAN_PORT=9004\nGQS_PORT=5175\n' > "$TMP/startup-custom.env"
check_startup_probe_port() {
  local expected="$1" env_file="$2"
  shift 2
  env -u PORT -u GUARDIAN_PORT -u GQS_PORT \
    -u NUCLEUS_ENCODER_PORT -u NUCLEUS_DECODER_PORT \
    REPO_ROOT="$TMP/startup-root" OFFLINE_ENV_FILE="$env_file" \
    EXPECTED_GQS="$expected" "$@" bash -eu -c "$START_PORT_BLOCK
bash -eu -c '[[ \"\$GQS_PORT\" == \"\$EXPECTED_GQS\" ]]'
" > /dev/null ||
    fail "API child must inherit the actually selected Guardian QS port"
}
check_startup_probe_port 5173 "$TMP/startup-default.env"
check_startup_probe_port 5173 "$TMP/startup-default.env" GQS_PORT=5175
check_startup_probe_port 9004 "$TMP/startup-custom.env"
check_startup_probe_port 9010 "$TMP/startup-custom.env" GUARDIAN_PORT=9010
check_startup_probe_port 9004 "$TMP/startup-custom.env" GUARDIAN_PORT=
pass "API probe inherits default, local, and caller-selected UI ports despite stale probe overrides"

echo "PASS: focused Hub listener collision checks"