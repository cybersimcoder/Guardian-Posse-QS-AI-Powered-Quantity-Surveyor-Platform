#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=install-pi-fleet-agent.sh
source "$script_dir/install-pi-fleet-agent.sh"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
config="$tmp/agent.json"
fake_agent="$tmp/fake-agent"
data_root="$tmp/data"

assert_eq() {
  [[ "$1" == "$2" ]] || {
    echo "expected [$2], got [$1]" >&2
    exit 1
  }
}

# The opt-in path is available only for an already-enrolled canonical Pi1.
optin_config="$tmp/optin-agent.json"
optin_agent="$tmp/optin-agent"
optin_data="$tmp/optin-data"
optin_prefix="$tmp/optin-prefix"
optin_state="$tmp/optin-state"
optin_addon="$tmp/optin-addon-installer"
cat >"$optin_config" <<'JSON'
{"apiBaseUrl":"https://hub.example","nodeId":"pi1-sovereign","role":"sovereign","label":"Sovereign Pi","keyId":"pi1-sovereign-ed25519","enrolled":true,"operatorMetadata":{"keep":true}}
JSON
cat >"$optin_agent" <<'AGENT'
#!/usr/bin/env bash
set -eu
case "$1" in
  identity-status)
    printf '%s\n' '{"nodeId":"pi1-sovereign","role":"sovereign","keyId":"pi1-sovereign-ed25519","localEnrollmentConfigured":true,"privateKeyPresent":true,"publicKeyFingerprintSha256":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}'
    ;;
  set-host-diagnostics)
    [[ "${2:-}" == on ]] || exit 2
    node - "$PI_FLEET_CONFIG" <<'NODE'
const fs = require("fs");
const file = process.argv[2];
const current = JSON.parse(fs.readFileSync(file, "utf8"));
fs.writeFileSync(file, JSON.stringify({ ...current, includeHostDiagnostics: true }) + "\n", { mode: 0o600 });
NODE
    ;;
  *) exit 2 ;;
esac
AGENT
chmod +x "$optin_agent"
require_existing_sovereign_enrollment "$optin_config" "$optin_agent" "$optin_data"
cat >"$optin_addon" <<'ADDON'
#!/usr/bin/env bash
set -eu
[[ "$1" == install ]]
mkdir -p "$PI_HOME_PASSIVE_PREFIX/current"
cat >"$PI_HOME_PASSIVE_PREFIX/current/pi-home-passive-collector.mjs" <<'COLLECTOR'
#!/usr/bin/env bash
[[ "$1" == --once && -n "$PI_HOME_PASSIVE_OUTPUT" ]]
mkdir -p "$(dirname "$PI_HOME_PASSIVE_OUTPUT")"
printf '%s\n' '{"schemaVersion":1,"source":"local_host_diagnostics"}' >"$PI_HOME_PASSIVE_OUTPUT"
COLLECTOR
chmod +x "$PI_HOME_PASSIVE_PREFIX/current/pi-home-passive-collector.mjs"
ADDON
chmod +x "$optin_addon"
before_identity="$(node -e 'const c=require(process.argv[1]); delete c.includeHostDiagnostics; process.stdout.write(JSON.stringify(c))' "$optin_config")"
activation_output="$(activate_passive_host_diagnostics "$optin_addon" "$optin_config" \
  "$optin_agent" "$optin_data" "$optin_prefix" "$optin_state" 2>&1)"
[[ "$activation_output" == *"running fleet agent reads the updated protected config"* ]] ||
  { echo "opt-in activation did not report safe running-agent config behavior" >&2; exit 1; }
node - "$optin_config" "$before_identity" <<'NODE'
const fs = require("fs");
const config = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const before = JSON.parse(process.argv[3]);
if (config.includeHostDiagnostics !== true) throw new Error("diagnostics opt-in was not enabled");
delete config.includeHostDiagnostics;
if (JSON.stringify(config) !== JSON.stringify(before)) throw new Error("opt-in changed fleet identity/configuration");
NODE
[[ -f "$optin_state/measurements.json" ]] || { echo "collector was not run to create a fresh report" >&2; exit 1; }

cat >"$optin_config" <<'JSON'
{"apiBaseUrl":"https://hub.example","nodeId":"pi1-sovereign","role":"sovereign","label":"Sovereign Pi","enrolled":false}
JSON
if require_existing_sovereign_enrollment "$optin_config" "$optin_agent" "$optin_data" >/dev/null 2>&1; then
  echo "pending enrollment was accepted for diagnostics opt-in" >&2
  exit 1
fi
[[ "$(node -e 'process.stdout.write(String(require(process.argv[1]).includeHostDiagnostics))' "$optin_config")" == "undefined" ]] ||
  { echo "pending enrollment mutated diagnostics configuration" >&2; exit 1; }

# Collector/installer failure must leave diagnostics disabled and never expose
# any enrollment material in operator-facing output.
cat >"$optin_config" <<'JSON'
{"apiBaseUrl":"https://hub.example","nodeId":"pi1-sovereign","role":"sovereign","label":"Sovereign Pi","keyId":"pi1-sovereign-ed25519","enrolled":true}
JSON
cat >"$optin_addon" <<'ADDON'
#!/usr/bin/env bash
exit 1
ADDON
chmod +x "$optin_addon"
if failure_output="$(activate_passive_host_diagnostics "$optin_addon" "$optin_config" \
  "$optin_agent" "$optin_data" "$optin_prefix" "$optin_state" 2>&1)"; then
  echo "failed collector installer gates were accepted" >&2
  exit 1
fi
[[ "$failure_output" != *"ticket"* && "$failure_output" != *"private key"* ]] ||
  { echo "opt-in failure output exposed secret-related material" >&2; exit 1; }
[[ "$(node -e 'process.stdout.write(String(require(process.argv[1]).includeHostDiagnostics))' "$optin_config")" == "undefined" ]] ||
  { echo "failed opt-in enabled diagnostics" >&2; exit 1; }

cat >"$optin_addon" <<'ADDON'
#!/usr/bin/env bash
set -eu
mkdir -p "$PI_HOME_PASSIVE_PREFIX/current"
printf '#!/bin/sh\nexit 1\n' >"$PI_HOME_PASSIVE_PREFIX/current/pi-home-passive-collector.mjs"
chmod +x "$PI_HOME_PASSIVE_PREFIX/current/pi-home-passive-collector.mjs"
ADDON
chmod +x "$optin_addon"
if activate_passive_host_diagnostics "$optin_addon" "$optin_config" \
  "$optin_agent" "$optin_data" "$optin_prefix" "$optin_state" >/dev/null 2>&1; then
  echo "collector execution failure was accepted for diagnostics opt-in" >&2
  exit 1
fi
[[ "$(node -e 'process.stdout.write(String(require(process.argv[1]).includeHostDiagnostics))' "$optin_config")" == "undefined" ]] ||
  { echo "collector failure enabled signed diagnostics" >&2; exit 1; }

chown() {
  [[ "$1" == "root:root" ]] || return 1
  printf '%s\n' "$2" >>"$tmp/chown-calls"
  [[ "${AVAHI_CHOWN_FAIL:-false}" != "true" ]]
}

systemctl() {
  printf '%s\n' "$*" >>"$tmp/systemctl-calls"
  if [[ "${PI_TEST_SYSTEMCTL_FAILURE:-}" == "$*" ]]; then return 1; fi
  if [[ "$*" == "is-active --quiet pi-fleet-agent.service" ]]; then
    [[ "${PI_TEST_SERVICE_ACTIVE:-false}" == "true" ]]
    return
  fi
  [[ "${AVAHI_SYSTEMCTL_FAIL:-false}" != "true" ]]
}

if resolve_identity "$config" false "" false "" https://hub.example >/dev/null 2>&1; then
  echo "new installation inferred a Pi1 role" >&2
  exit 1
fi
result="$(resolve_identity "$config" true sovereign false "" https://hub.example)"
assert_eq "$result" $'sovereign\npi1-sovereign'
result="$(resolve_identity "$config" true pentest false "" https://hub.example)"
assert_eq "$result" $'pentest\npi2-pentesting'

cat >"$config" <<'JSON'
{"apiBaseUrl":"https://hub.example","nodeId":"pi2-custom","role":"pentest","label":"Pentesting Pi","keyId":"pi2-custom-ed25519","enrolled":true,"operatorMetadata":{"keep":true}}
JSON
result="$(resolve_identity "$config" false "" false "" https://hub.example)"
assert_eq "$result" $'pentest\npi2-custom'
result="$(resolve_identity "$config" true pentest true pi2-custom https://hub.example)"
assert_eq "$result" $'pentest\npi2-custom'

if resolve_identity "$config" true sovereign false "" https://hub.example >/dev/null 2>&1; then
  echo "conflicting role was accepted" >&2
  exit 1
fi
if resolve_identity "$config" false "" true pi1-sovereign https://hub.example >/dev/null 2>&1; then
  echo "conflicting node id was accepted" >&2
  exit 1
fi
if resolve_identity "$config" false "" false "" https://other.example >/dev/null 2>&1; then
  echo "conflicting API URL was accepted" >&2
  exit 1
fi

# A verified enrolled reinstall must keep every byte and must not call enroll.
cat >"$fake_agent" <<'AGENT'
#!/usr/bin/env bash
set -eu
case "$1" in
  identity-status)
    printf '%s\n' '{"nodeId":"pi2-custom","keyId":"pi2-custom-ed25519","localEnrollmentConfigured":true,"publicKeyFingerprintSha256":"fingerprint"}'
    ;;
  prepare-identity) echo prepared >>"$PI_FLEET_ROOT/prepared" ;;
  enroll) echo called >>"$PI_FLEET_ROOT/enroll-calls"; exit 90 ;;
  *) exit 2 ;;
esac
AGENT
chmod +x "$fake_agent"
mkdir -p "$data_root"
before="$(cat "$config")"
enroll_transaction "$config" "$fake_agent" "$data_root" https://hub.example pentest pi2-custom </dev/null
assert_eq "$(cat "$config")" "$before"
[[ ! -e "$data_root/enroll-calls" ]] || { echo "enrolled reinstall redundantly enrolled" >&2; exit 1; }

# Pressing Enter or reaching EOF permits an offline install without enrollment.
cat >"$config" <<'JSON'
{"apiBaseUrl":"https://hub.example","nodeId":"pi2-custom","role":"pentest","label":"Pentesting Pi"}
JSON
cat >"$fake_agent" <<'AGENT'
#!/usr/bin/env bash
set -eu
case "$1" in
  prepare-identity) echo prepared >>"$PI_FLEET_ROOT/prepared" ;;
  *) exit 2 ;;
esac
AGENT
chmod +x "$fake_agent"
enroll_transaction "$config" "$fake_agent" "$data_root" https://hub.example pentest pi2-custom </dev/null
[[ -e "$data_root/prepared" ]] || { echo "offline identity was not prepared" >&2; exit 1; }
node - "$config" <<'NODE'
const c = require("fs").readFileSync(process.argv[2], "utf8");
if (JSON.parse(c).enrolled === true) throw new Error("offline install falsely claimed enrollment");
NODE

# A bounded network failure preserves the local config and reports enrollment pending.
cat >"$fake_agent" <<'AGENT'
#!/usr/bin/env bash
set -eu
case "$1" in
  enroll) cat >/dev/null; printf '%s\n' '{"enrollment":"pending","reason":"api_unreachable"}' ;;
  *) exit 2 ;;
esac
AGENT
chmod +x "$fake_agent"
pending_output="$(printf 'ticket-for-test\n' | enroll_transaction "$config" "$fake_agent" "$data_root" https://hub.example pentest pi2-custom 2>&1)"
[[ "$pending_output" == *"Enrollment pending"* ]] || { echo "offline API status was not reported pending" >&2; exit 1; }
node - "$config" <<'NODE'
const c = JSON.parse(require("fs").readFileSync(process.argv[2], "utf8"));
if (c.enrolled === true) throw new Error("offline API falsely claimed enrollment");
NODE

# Operator-facing status distinguishes local identity from an accepted fresh heartbeat.
summary="$(print_install_identity '{"nodeId":"pi2-custom","role":"pentest","label":"Pentesting Pi","localEnrollmentConfigured":true,"publicKeyFingerprintSha256":"sha256-fingerprint","lastAcceptedHeartbeat":{"verifiedAt":"2026-04-20T10:00:00.000Z"},"freshSignedHeartbeatAccepted":true}')"
[[ "$summary" == *"pi2-custom"* && "$summary" == *"sha256-fingerprint"* && "$summary" == *"acknowledgement reported; fresh"* ]] || {
  echo "install status did not show actual identity and fresh API heartbeat" >&2
  exit 1
}
[[ "$summary" == *"does not detect the peer Pi"* ]] || { echo "install status overclaimed peer discovery" >&2; exit 1; }
[[ "$summary" == *"http://127.0.0.1:8765/"* &&
   "$summary" == *"ssh -L 8765:127.0.0.1:8765"* &&
   "$summary" == *"SpiderClaw Pi1 UI on port 80"* ]] || {
  echo "installer omitted the loopback browser/tunnel guidance or SpiderClaw distinction" >&2
  exit 1
}
grep -Fq 'ExecStart=$agent_file run' "$script_dir/install-pi-fleet-agent.sh" &&
  grep -Fq 'await runAgent();' "$script_dir/pi-fleet-agent.mjs" &&
  grep -Fq 'startLocalEvidenceServer({ host, port })' "$script_dir/pi-fleet-agent.mjs" || {
  echo "local evidence browser is not started solely by the installed agent service" >&2
  exit 1
}

# Failed enrollment of a changed/non-enrolled config must roll back exactly.
cat >"$config" <<'JSON'
{"apiBaseUrl":"https://hub.example","nodeId":"pi2-custom","role":"pentest","label":"keep-label","legacyField":"keep-me"}
JSON
before="$(cat "$config")"
cat >"$fake_agent" <<'AGENT'
#!/usr/bin/env bash
set -eu
case "$1" in
  identity-status) exit 1 ;;
  enroll) cat >/dev/null; exit 42 ;;
  *) exit 2 ;;
esac
AGENT
chmod +x "$fake_agent"
if printf 'one-time-ticket\n' | enroll_transaction "$config" "$fake_agent" "$data_root" https://hub.example pentest pi2-custom 2>/dev/null; then
  echo "failed enrollment reported success" >&2
  exit 1
fi
assert_eq "$(cat "$config")" "$before"

# The installed binary, configuration, and unit are one local transaction.
# Failures after promotion restore each previous file byte-for-byte.
transaction="$tmp/transaction"
mkdir -p "$transaction/bin" "$transaction/etc" "$transaction/systemd"
tx_agent="$transaction/bin/pi-fleet-agent"
tx_config="$transaction/etc/agent.json"
tx_unit="$transaction/systemd/pi-fleet-agent.service"
tx_data="$transaction/data"
tx_staged_agent="$transaction/bin/pi-fleet-agent.stage"
tx_staged_config="$transaction/etc/agent.json.stage"
tx_staged_unit="$transaction/systemd/pi-fleet-agent.service.stage"
cat >"$tx_agent" <<'AGENT'
#!/usr/bin/env bash
echo previous-agent
AGENT
chmod 755 "$tx_agent"
printf '%s\n' '{"nodeId":"old-pi","enrolled":false,"legacy":"preserve"}' >"$tx_config"
printf '%s\n' 'previous-unit' >"$tx_unit"
cat >"$tx_staged_agent" <<'AGENT'
#!/usr/bin/env bash
printf '%s\n' '{"nodeId":"new-pi","keyId":"new-pi-ed25519","localEnrollmentConfigured":true,"publicKeyFingerprintSha256":"fingerprint"}'
AGENT
chmod 755 "$tx_staged_agent"
printf '%s\n' '{"nodeId":"new-pi","enrolled":true,"keyId":"new-pi-ed25519"}' >"$tx_staged_config"
printf '%s\n' 'new-unit' >"$tx_staged_unit"
old_agent="$(cat "$tx_agent")"
old_config="$(cat "$tx_config")"
old_unit="$(cat "$tx_unit")"
PI_TEST_SYSTEMCTL_FAILURE='daemon-reload'
export PI_TEST_SYSTEMCTL_FAILURE
if install_files_transactionally "$tx_staged_agent" "$tx_agent" "$tx_staged_config" "$tx_config" \
  "$tx_staged_unit" "$tx_unit" "$tx_data" >/dev/null 2>&1; then
  echo "daemon-reload failure did not abort installer transaction" >&2
  exit 1
fi
unset PI_TEST_SYSTEMCTL_FAILURE
assert_eq "$(cat "$tx_agent")" "$old_agent"
assert_eq "$(cat "$tx_config")" "$old_config"
assert_eq "$(cat "$tx_unit")" "$old_unit"

# Status failure also rolls back and retains server-confirmed enrollment data
# in a separate protected recovery file so a retry cannot consume another key.
cat >"$tx_staged_agent" <<'AGENT'
#!/usr/bin/env bash
exit 1
AGENT
chmod 755 "$tx_staged_agent"
printf '%s\n' '{"nodeId":"new-pi","enrolled":true,"keyId":"new-pi-ed25519"}' >"$tx_staged_config"
printf '%s\n' 'new-unit' >"$tx_staged_unit"
if install_files_transactionally "$tx_staged_agent" "$tx_agent" "$tx_staged_config" "$tx_config" \
  "$tx_staged_unit" "$tx_unit" "$tx_data" >/dev/null 2>&1; then
  echo "agent status failure did not abort installer transaction" >&2
  exit 1
fi
assert_eq "$(cat "$tx_agent")" "$old_agent"
assert_eq "$(cat "$tx_config")" "$old_config"
assert_eq "$(cat "$tx_unit")" "$old_unit"
node - "$tx_config.recovery" <<'NODE'
const fs = require("fs");
const recovery = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (recovery.enrolled !== true || recovery.keyId !== "new-pi-ed25519") {
  throw new Error("confirmed enrollment was not retained for a safe installer retry");
}
NODE
rm -f "$tx_config.recovery"

# Service activation failure has the same rollback guarantee.
cat >"$tx_staged_agent" <<'AGENT'
#!/usr/bin/env bash
printf '%s\n' '{"nodeId":"new-pi","keyId":"new-pi-ed25519","localEnrollmentConfigured":true,"publicKeyFingerprintSha256":"fingerprint"}'
AGENT
chmod 755 "$tx_staged_agent"
printf '%s\n' '{"nodeId":"new-pi","enrolled":true,"keyId":"new-pi-ed25519"}' >"$tx_staged_config"
printf '%s\n' 'new-unit' >"$tx_staged_unit"
PI_TEST_SYSTEMCTL_FAILURE='enable --now pi-fleet-agent.service'
PI_TEST_SERVICE_ACTIVE=false
export PI_TEST_SYSTEMCTL_FAILURE PI_TEST_SERVICE_ACTIVE
if install_files_transactionally "$tx_staged_agent" "$tx_agent" "$tx_staged_config" "$tx_config" \
  "$tx_staged_unit" "$tx_unit" "$tx_data" >/dev/null 2>&1; then
  echo "service activation failure did not abort installer transaction" >&2
  exit 1
fi
unset PI_TEST_SYSTEMCTL_FAILURE PI_TEST_SERVICE_ACTIVE
assert_eq "$(cat "$tx_agent")" "$old_agent"
assert_eq "$(cat "$tx_config")" "$old_config"
assert_eq "$(cat "$tx_unit")" "$old_unit"

# Offline/pending enrollment still starts the installed agent so its
# loopback-only read-only browser is available for inspection.
cat >"$tx_staged_agent" <<'AGENT'
#!/usr/bin/env bash
printf '%s\n' '{"nodeId":"new-pi","role":"pentest","localEnrollmentConfigured":false,"freshSignedHeartbeatAccepted":false}'
AGENT
chmod 755 "$tx_staged_agent"
printf '%s\n' '{"nodeId":"new-pi","enrolled":false}' >"$tx_staged_config"
printf '%s\n' 'new-unit' >"$tx_staged_unit"
: >"$tmp/systemctl-calls"
PI_TEST_SERVICE_ACTIVE=false
export PI_TEST_SERVICE_ACTIVE
pending_install_output="$(install_files_transactionally "$tx_staged_agent" "$tx_agent" "$tx_staged_config" \
  "$tx_config" "$tx_staged_unit" "$tx_unit" "$tx_data" 2>&1)"
unset PI_TEST_SERVICE_ACTIVE
[[ "$pending_install_output" == *"started for the read-only local evidence browser"* ]] &&
  grep -Fxq "enable --now pi-fleet-agent.service" "$tmp/systemctl-calls" || {
  echo "pending/offline installation did not start the agent evidence browser" >&2
  exit 1
}

printf '{broken json\n' >"$config"
if resolve_identity "$config" false "" false "" https://hub.example >/dev/null 2>&1; then
  echo "corrupt configuration was accepted" >&2
  exit 1
fi

# The required Bonjour service is static, role-limited, and contains no identity
# or enrollment material. Ownership and systemd actions are mocked for fixtures.
fixture_bin="$tmp/bin"
fixture_services="$tmp/avahi/services"
mkdir -p "$fixture_bin"
printf '#!/bin/sh\nexit 0\n' >"$fixture_bin/avahi-daemon"
chmod +x "$fixture_bin/avahi-daemon"
export PATH="$fixture_bin:$PATH"
export PI_FLEET_AVAHI_SERVICES_DIR="$fixture_services"
export PI_FLEET_AVAHI_DAEMON=avahi-daemon
announce_output="$(announce_pi_bonjour pentest 2>&1)"
service_xml="$(cat "$fixture_services/gp-pi.service")"
[[ "$service_xml" == *"Guardian Posse %h (pentest) Pi"* &&
   "$service_xml" == *"<type>_gp-pi._tcp</type>"* &&
   "$service_xml" == *"<port>22</port>"* &&
   "$service_xml" == *"<txt-record>version=1</txt-record>"* &&
   "$service_xml" == *"<txt-record>role=pentest</txt-record>"* ]] || {
  echo "Bonjour service XML did not contain the expected role-safe discovery hint" >&2
  exit 1
}
[[ "$service_xml" != *"nodeId"* && "$service_xml" != *"Home"* &&
   "$service_xml" != *"ticket"* && "$service_xml" != *"key"* &&
   "$service_xml" != *"https://"* ]] || {
  echo "Bonjour service XML exposed identity or enrollment data" >&2
  exit 1
}
[[ "$announce_output" == *"spoofable"* ]] &&
  grep -Fxq "enable --now avahi-daemon.service" "$tmp/systemctl-calls" || {
  echo "Bonjour setup omitted its trust boundary or daemon activation" >&2
  exit 1
}
[[ "$(wc -l <"$tmp/chown-calls")" -eq 2 ]] || {
  echo "Bonjour service directory and XML were not both made root-owned" >&2
  exit 1
}

if announce_pi_bonjour 'pentest</name><service>' >/dev/null 2>&1; then
  echo "invalid Bonjour role was accepted" >&2
  exit 1
fi
assert_eq "$(cat "$fixture_services/gp-pi.service")" "$service_xml"

if missing_output="$(PI_FLEET_AVAHI_DAEMON=definitely-not-installed announce_pi_bonjour pentest 2>&1)"; then
  echo "missing required Avahi was accepted" >&2; exit 1
fi
[[ "$missing_output" == *"avahi-daemon is unavailable"* ]] || {
  echo "missing Avahi daemon was not explicitly reported" >&2
  exit 1
}

AVAHI_SYSTEMCTL_FAIL=true
export AVAHI_SYSTEMCTL_FAIL
if offline_output="$(announce_pi_bonjour pentest 2>&1)"; then
  echo "failed Avahi activation was accepted" >&2; exit 1
fi
unset AVAHI_SYSTEMCTL_FAIL
[[ "$offline_output" == *"could not be enabled and started"* ]] || {
  echo "Avahi activation failure was not explicitly reported" >&2
  exit 1
}

AVAHI_CHOWN_FAIL=true
export AVAHI_CHOWN_FAIL
if setup_output="$(announce_pi_bonjour pentest 2>&1)"; then
  echo "failed Avahi ownership setup was accepted" >&2; exit 1
fi
unset AVAHI_CHOWN_FAIL
[[ "$setup_output" == *"could not prepare root-owned Avahi service directory"* ]] || {
  echo "Avahi setup failure was not explicitly reported" >&2
  exit 1
}

if announce_pi_bonjour sovereign >/dev/null 2>&1; then
  echo "conflicting discovery role was replaced" >&2; exit 1
fi
assert_eq "$(cat "$fixture_services/gp-pi.service")" "$service_xml"
mv "$fixture_services/gp-pi.service" "$fixture_services/original"
ln -s "$fixture_services/original" "$fixture_services/gp-pi.service"
if announce_pi_bonjour pentest >/dev/null 2>&1; then
  echo "symlinked discovery service was replaced" >&2; exit 1
fi
assert_eq "$(cat "$fixture_services/original")" "$service_xml"

echo "install-pi-fleet-agent identity tests passed"