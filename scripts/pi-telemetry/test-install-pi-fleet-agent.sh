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

result="$(resolve_identity "$config" false "" false "" https://hub.example)"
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

printf '{broken json\n' >"$config"
if resolve_identity "$config" false "" false "" https://hub.example >/dev/null 2>&1; then
  echo "corrupt configuration was accepted" >&2
  exit 1
fi

echo "install-pi-fleet-agent identity tests passed"