#!/usr/bin/env bash
set -euo pipefail

source_dir="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
bundle="$tmp/bundle"
prefix="$tmp/usr-local"
unit_dir="$tmp/systemd"
state_root="$tmp/state"
mock_systemctl="$tmp/systemctl"
fleet_agent="$tmp/pi-fleet-agent"
mock_install="$tmp/install"
real_install="$(command -v install)"
expected_owner="$(id -u)"
install_calls="$tmp/install-calls"
calls="$tmp/systemctl-calls"

mkdir -p "$bundle" "$unit_dir"
cp "$source_dir/install-pi-home-passive.sh" "$bundle/"
cp "$source_dir/pi-home-passive-collector.mjs" "$bundle/"
cp "$source_dir/pi-home-passive-sample.service" "$bundle/"
cp "$source_dir/pi-home-passive-sample.timer" "$bundle/"
cat >"$unit_dir/pi-fleet-agent.service" <<'UNIT'
[Unit]
Description=Existing signed Pi fleet agent fixture
UNIT
cat >"$tmp/agent.json" <<'JSON'
{"nodeId":"pi1-sovereign","enrolled":true,"operatorMetadata":{"keep":true}}
JSON
cat >"$tmp/private-key.pem" <<'KEY'
existing key fixture; installer must not open or modify it
KEY
cat >"$fleet_agent" <<'AGENT'
#!/usr/bin/env bash
case "$1" in
  identity-status)
    printf '%s\n' '{"nodeId":"pi1-sovereign","role":"sovereign","keyId":"pi1-sovereign-ed25519","localEnrollmentConfigured":true,"privateKeyPresent":true,"publicKeyFingerprintSha256":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}'
    ;;
  set-host-diagnostics)
    [[ "${2:-}" == off ]] || exit 2
    [[ "${PI_HOME_PASSIVE_FAIL_AGENT_OFF:-false}" != true ]] || exit 1
    printf '%s\n' "$2" >>"$PI_HOME_PASSIVE_TEST_AGENT_CALLS"
    ;;
  *) exit 2 ;;
esac
AGENT
cat >"$mock_systemctl" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$PI_HOME_PASSIVE_TEST_CALLS"
if [[ "${PI_HOME_PASSIVE_FAIL_DISABLE:-false}" == true &&
      "$*" == "disable --now pi-home-passive-sample.timer" ]]; then
  exit 1
fi
if [[ -n "${PI_HOME_PASSIVE_FAIL_RELOAD_ONCE_FILE:-}" &&
      "$*" == "daemon-reload" && ! -e "$PI_HOME_PASSIVE_FAIL_RELOAD_ONCE_FILE" ]]; then
  : >"$PI_HOME_PASSIVE_FAIL_RELOAD_ONCE_FILE"
  exit 1
fi
if [[ "${PI_HOME_PASSIVE_FAIL_ENABLE:-false}" == true && "$*" == "enable --now pi-home-passive-sample.timer" ]]; then
  exit 1
fi
exit 0
MOCK
cat >"$mock_install" <<'INSTALL_MOCK'
#!/usr/bin/env bash
args=()
owner_seen=false
group_seen=false
while (($#)); do
  case "$1" in
    -o)
      [[ "${2:-}" == root ]] || exit 90
      owner_seen=true
      shift 2
      ;;
    -g)
      [[ "${2:-}" == root ]] || exit 91
      group_seen=true
      shift 2
      ;;
    *)
      args+=("$1")
      shift
      ;;
  esac
done
[[ "$owner_seen" == true && "$group_seen" == true ]] || exit 92
printf '%s\n' "root-owner root-group" >>"$PI_HOME_PASSIVE_TEST_INSTALL_CALLS"
exec "$PI_HOME_PASSIVE_REAL_INSTALL" "${args[@]}"
INSTALL_MOCK
chmod +x "$mock_systemctl"
chmod +x "$fleet_agent"
chmod +x "$mock_install"
export PI_HOME_PASSIVE_TESTING=1
export PI_HOME_PASSIVE_TEST_ROOT_OWNER=1
export PI_HOME_PASSIVE_TEST_OS=Linux
export PI_HOME_PASSIVE_TEST_MODEL="Raspberry Pi 5 Model B Rev 1.0"
export PI_HOME_PASSIVE_TEST_ARCH="aarch64"
# An 8 GB Pi and nominal 64 GB card expose less usable/reported capacity.
export PI_HOME_PASSIVE_TEST_RAM_BYTES=7800000000
export PI_HOME_PASSIVE_TEST_STORAGE_BYTES=63500000000
export PI_HOME_PASSIVE_PREFIX="$prefix"
export PI_HOME_PASSIVE_UNIT_DIR="$unit_dir"
export PI_HOME_PASSIVE_STATE_ROOT="$state_root"
export PI_HOME_PASSIVE_SYSTEMCTL="$mock_systemctl"
export PI_HOME_PASSIVE_AGENT="$fleet_agent"
export PI_HOME_PASSIVE_INSTALL_COMMAND="$mock_install"
export PI_HOME_PASSIVE_REAL_INSTALL="$real_install"
export PI_HOME_PASSIVE_TEST_INSTALL_CALLS="$install_calls"
export PI_HOME_PASSIVE_TEST_CALLS="$calls"
export PI_HOME_PASSIVE_TEST_AGENT_CALLS="$tmp/agent-calls"

fail() { echo "$*" >&2; exit 1; }
assert_eq() { [[ "$1" == "$2" ]] || fail "expected [$2], got [$1]"; }
run_install() { bash "$bundle/install-pi-home-passive.sh" "$@"; }

fleet_unit_before="$(cat "$unit_dir/pi-fleet-agent.service")"
agent_before="$(cat "$tmp/agent.json")"
key_before="$(cat "$tmp/private-key.pem")"
fleet_agent_before="$(cat "$fleet_agent")"

run_install install
first="$(readlink "$prefix/current")"
[[ -d "$first" && -f "$first/pi-home-passive-collector.mjs" ]] || fail "initial managed version missing"
[[ -f "$unit_dir/pi-home-passive-sample.timer" && -f "$unit_dir/pi-home-passive-sample.service" ]] ||
  fail "owned systemd timer/service missing"
passive_service="$(cat "$unit_dir/pi-home-passive-sample.service")"
passive_timer="$(cat "$unit_dir/pi-home-passive-sample.timer")"
[[ "$passive_service" == *"ExecStart=$prefix/current/pi-home-passive-collector.mjs --once"* &&
   "$passive_service" == *"NoNewPrivileges=true"* &&
   "$passive_timer" == *"OnBootSec=90s"* &&
   "$passive_timer" == *"OnUnitActiveSec=300s"* &&
   "$passive_timer" == *"Persistent=true"* ]] ||
  fail "systemd service/timer did not meet the expected persistent passive schedule"
for unit_file in "$unit_dir/pi-home-passive-sample.service" "$unit_dir/pi-home-passive-sample.timer"; do
  [[ "$(tail -c 1 "$unit_file" | od -An -t x1 | tr -d ' \n')" == "0a" ]] ||
    fail "systemd unit lacks a trailing newline: $unit_file"
done
[[ "$(stat -c '%a' "$state_root")" == 700 ]] || fail "state directory is not private"
[[ "$(stat -c '%a' "$prefix")" == 755 &&
   "$(stat -c '%a' "$prefix/versions")" == 755 &&
   "$(stat -c '%a' "$first")" == 755 &&
   "$(stat -c '%a' "$first/pi-home-passive-collector.mjs")" == 755 &&
   "$(stat -c '%a' "$unit_dir/pi-home-passive-sample.service")" == 644 &&
   "$(stat -c '%u' "$first")" == "$expected_owner" ]] ||
  fail "collector files or directories do not have expected root-safe modes"

# Never accept a matching but group/world-writable unit as managed.
chmod 666 "$unit_dir/pi-home-passive-sample.service"
if run_install update >/dev/null 2>&1; then
  fail "installer accepted a group/world-writable systemd service"
fi
assert_eq "$(stat -c '%a' "$unit_dir/pi-home-passive-sample.service")" 666
chmod 644 "$unit_dir/pi-home-passive-sample.service"

before_calls="$(wc -l <"$calls")"
run_install update
assert_eq "$(readlink "$prefix/current")" "$first"
[[ ! -e "$prefix/previous" ]] || fail "same-version update unnecessarily rotated rollback pointer"
[[ "$(wc -l <"$calls")" -gt "$before_calls" ]] || fail "idempotent update did not ensure timer persistence"

# A separate source revision creates an immutable newer version and retains rollback.
printf '\n// installer fixture revision\n' >>"$bundle/pi-home-passive-collector.mjs"
run_install update
second="$(readlink "$prefix/current")"
[[ "$second" != "$first" ]] || fail "changed add-on source did not create a new version"
assert_eq "$(readlink "$prefix/previous")" "$first"

run_install rollback
assert_eq "$(readlink "$prefix/current")" "$first"
assert_eq "$(readlink "$prefix/previous")" "$second"

# A failed activation during a newer update restores both version pointers.
printf '\n// failing installer fixture revision\n' >>"$bundle/pi-home-passive-collector.mjs"
PI_HOME_PASSIVE_FAIL_ENABLE=true
export PI_HOME_PASSIVE_FAIL_ENABLE
if run_install update >/dev/null 2>&1; then fail "activation failure was reported as successful"; fi
unset PI_HOME_PASSIVE_FAIL_ENABLE
assert_eq "$(readlink "$prefix/current")" "$first"
assert_eq "$(readlink "$prefix/previous")" "$second"

assert_eq "$(cat "$unit_dir/pi-fleet-agent.service")" "$fleet_unit_before"
assert_eq "$(cat "$tmp/agent.json")" "$agent_before"
assert_eq "$(cat "$tmp/private-key.pem")" "$key_before"
assert_eq "$(cat "$fleet_agent")" "$fleet_agent_before"
[[ "$(cat "$calls")" == *"enable --now pi-home-passive-sample.timer"* ]] || fail "timer was not enabled"
[[ -s "$install_calls" && "$(cat "$install_calls")" == *"root-owner root-group"* ]] ||
  fail "installer did not request the valid separate root owner/group flags"
[[ -L "$prefix/current" && -L "$prefix/previous" ]] || fail "managed version pointers were lost"

# A conflicting pre-existing add-on unit is never overwritten.
printf 'operator-owned unit\n' >"$unit_dir/pi-home-passive-sample.timer"
if run_install update >/dev/null 2>&1; then fail "installer replaced an unrelated timer unit"; fi
assert_eq "$(cat "$unit_dir/pi-home-passive-sample.timer")" "operator-owned unit"
printf '%s\n' "$passive_timer" >"$unit_dir/pi-home-passive-sample.timer"

# An unenrolled or different node is rejected before service or filesystem changes.
cat >"$tmp/un-enrolled-agent" <<'AGENT'
#!/usr/bin/env bash
printf '%s\n' '{"nodeId":"pi2-pentesting","role":"pentest","localEnrollmentConfigured":true,"privateKeyPresent":true,"publicKeyFingerprintSha256":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}'
AGENT
chmod +x "$tmp/un-enrolled-agent"
current_before="$(readlink "$prefix/current")"
if PI_HOME_PASSIVE_AGENT="$tmp/un-enrolled-agent" run_install update >/dev/null 2>&1; then
  fail "installer accepted a non-Sovereign fleet identity"
fi
assert_eq "$(readlink "$prefix/current")" "$current_before"

# A matching node label with a mismatched signing key is not the enrolled Pi1.
cat >"$tmp/mismatched-key-agent" <<'AGENT'
#!/usr/bin/env bash
printf '%s\n' '{"nodeId":"pi1-sovereign","role":"sovereign","keyId":"other-node-ed25519","localEnrollmentConfigured":true,"privateKeyPresent":true,"publicKeyFingerprintSha256":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}'
AGENT
chmod +x "$tmp/mismatched-key-agent"
if PI_HOME_PASSIVE_AGENT="$tmp/mismatched-key-agent" run_install update >/dev/null 2>&1; then
  fail "installer accepted a Sovereign Pi1 label bound to another key"
fi
assert_eq "$(readlink "$prefix/current")" "$current_before"

# Existing unmanaged target directories are rejected without chmod or writes.
unmanaged="$tmp/unmanaged-prefix"
unmanaged_state="$tmp/unmanaged-state"
mkdir -m 755 "$unmanaged"
printf 'operator data\n' >"$unmanaged/operator-file"
unmanaged_mode="$(stat -c '%a' "$unmanaged")"
if PI_HOME_PASSIVE_PREFIX="$unmanaged" \
  PI_HOME_PASSIVE_STATE_ROOT="$unmanaged_state" \
  run_install install >/dev/null 2>&1; then
  fail "installer modified an unmanaged directory"
fi
assert_eq "$(stat -c '%a' "$unmanaged")" "$unmanaged_mode"
assert_eq "$(cat "$unmanaged/operator-file")" "operator data"
[[ ! -e "$unmanaged_state" ]] || fail "unmanaged-path rejection created state directory"

# All pilot hardware requirements fail closed before creating add-on paths.
gate="$tmp/hardware-gates"
mkdir -p "$gate/units"
for condition in model architecture memory storage; do
  gate_prefix="$gate/$condition/prefix"
  gate_state="$gate/$condition/state"
  mkdir -p "$gate/$condition"
  fail_args=()
  case "$condition" in
    model) fail_args+=(PI_HOME_PASSIVE_TEST_MODEL="Raspberry Pi 4 Model B") ;;
    architecture) fail_args+=(PI_HOME_PASSIVE_TEST_ARCH="armv7l") ;;
    memory) fail_args+=(PI_HOME_PASSIVE_TEST_RAM_BYTES=4294967296) ;;
    storage) fail_args+=(PI_HOME_PASSIVE_TEST_STORAGE_BYTES=32000000000) ;;
  esac
  if env "${fail_args[@]}" \
    PI_HOME_PASSIVE_PREFIX="$gate_prefix" \
    PI_HOME_PASSIVE_UNIT_DIR="$gate/units" \
    PI_HOME_PASSIVE_STATE_ROOT="$gate_state" \
    bash "$bundle/install-pi-home-passive.sh" install >/dev/null 2>&1; then
    fail "hardware gate accepted invalid $condition fixture"
  fi
  [[ ! -e "$gate_prefix" && ! -e "$gate_state" ]] ||
    fail "hardware validation modified target directories before rejecting $condition"
done

# First-install systemd failure leaves neither an active version nor new units.
fresh="$tmp/fresh"
mkdir -p "$fresh/units"
PI_HOME_PASSIVE_PREFIX="$fresh/prefix" \
PI_HOME_PASSIVE_UNIT_DIR="$fresh/units" \
PI_HOME_PASSIVE_STATE_ROOT="$fresh/state" \
PI_HOME_PASSIVE_FAIL_ENABLE=true \
  run_install install >/dev/null 2>&1 && fail "first-install activation failure was ignored"
[[ ! -e "$fresh/prefix/current" ]] || fail "failed first install left an active version"
[[ ! -e "$fresh/units/pi-home-passive-sample.timer" &&
   ! -e "$fresh/units/pi-home-passive-sample.service" ]] ||
  fail "failed first install left newly-created systemd units"

# Uninstall removes only this add-on, keeps its local report, and supports a
# clean reinstall. Any pending timer-stop error must leave the installation intact.
report="$state_root/measurements.json"
PI_HOME_PASSIVE_OUTPUT="$report" node "$bundle/pi-home-passive-collector.mjs" --once >/dev/null
report_before="$(sha256sum "$report" | cut -d' ' -f1)"
agent_enabled_before="$(cat "$tmp/agent.json")"
first_current="$(readlink "$prefix/current")"
printf 'operator-owned content\n' >"$first_current/operator-owned-file"
if run_install uninstall >/dev/null 2>&1; then
  fail "uninstall removed unmanaged content beneath the collector directory"
fi
assert_eq "$(cat "$first_current/operator-owned-file")" "operator-owned content"
rm -f "$first_current/operator-owned-file"

if PI_HOME_PASSIVE_FAIL_DISABLE=true run_install uninstall >/dev/null 2>&1; then
  fail "uninstall ignored failure to stop its timer"
fi
[[ -L "$prefix/current" && -f "$unit_dir/pi-home-passive-sample.timer" ]] ||
  fail "failed timer stop changed the installed add-on"

if PI_HOME_PASSIVE_FAIL_AGENT_OFF=true run_install uninstall >/dev/null 2>&1; then
  fail "uninstall continued after the fleet agent refused to disable diagnostics"
fi
[[ -L "$prefix/current" && -f "$unit_dir/pi-home-passive-sample.timer" ]] ||
  fail "failed telemetry opt-out removed the add-on"

if PI_HOME_PASSIVE_AGENT="$tmp/mismatched-key-agent" run_install uninstall >/dev/null 2>&1; then
  fail "uninstall accepted an identity whose signing key does not match Pi1"
fi
[[ -L "$prefix/current" && -f "$unit_dir/pi-home-passive-sample.timer" ]] ||
  fail "identity mismatch changed the add-on"

if PI_HOME_PASSIVE_FAIL_RELOAD_ONCE_FILE="$tmp/uninstall-reload-failed" \
  run_install uninstall >/dev/null 2>&1; then
  fail "uninstall ignored a systemd reload failure"
fi
[[ -L "$prefix/current" && -f "$unit_dir/pi-home-passive-sample.timer" ]] ||
  fail "systemd reload failure did not restore the installed add-on"

run_install uninstall
[[ ! -e "$prefix" && ! -e "$unit_dir/pi-home-passive-sample.timer" &&
   ! -e "$unit_dir/pi-home-passive-sample.service" ]] ||
  fail "uninstall left executable collector paths or units behind"
assert_eq "$(sha256sum "$report" | cut -d' ' -f1)" "$report_before"
assert_eq "$(cat "$tmp/agent.json")" "$agent_enabled_before"
[[ "$(tail -n 1 "$tmp/agent-calls")" == off ]] ||
  fail "uninstall did not disable signed host-diagnostics reporting"

run_install install
[[ -L "$prefix/current" && -f "$unit_dir/pi-home-passive-sample.timer" ]] ||
  fail "reinstall after uninstall did not restore the add-on"
run_install uninstall
run_install uninstall
[[ -f "$report" ]] || fail "idempotent uninstall removed local diagnostics data"

echo "passive Home Networking installer idempotency, rollback, failure, and coexistence tests passed"
