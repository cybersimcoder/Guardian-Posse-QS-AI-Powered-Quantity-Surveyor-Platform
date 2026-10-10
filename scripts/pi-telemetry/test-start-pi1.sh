#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/start-pi1.sh"
TRACE=""
LOAD=loaded
ROLE_OK=true
ACTIVE=active
EXEC='{ path=/usr/local/sbin/pi-fleet-agent ; argv[]=/usr/local/sbin/pi-fleet-agent run ; }'
START_OK=true
uname() { if [[ "$1" == -s ]]; then echo Linux; else echo aarch64; fi; }
systemctl() {
  case "$1" in
    show)
      case "$4" in
        LoadState) echo "$LOAD" ;;
        FragmentPath) echo /etc/systemd/system/pi-fleet-agent.service ;;
        ExecStart) echo "$EXEC" ;;
        Environment|EnvironmentFiles|DropInPaths) echo "" ;;
        *) return 1 ;;
      esac ;;
    start) TRACE="${TRACE}start "; [[ "$START_OK" == true ]] ;;
    enable) TRACE="${TRACE}enable " ;;
    is-active) echo "$ACTIVE"; [[ "$ACTIVE" == active ]] ;;
    is-enabled) echo enabled ;;
    *) return 1 ;;
  esac
}
timeout() { shift; "$@"; }
pi1_identity() { [[ "$ROLE_OK" == true ]]; }
pi1_is_root() { return 0; } # Simulates permission; no real systemctl is executed.
curl() { echo '{"nodeId":"pi1-sovereign","role":"sovereign","reportedAcceptanceFresh":true,"transportSecurity":"unauthenticated_http","spool":{"receipts":2}}'; }
fail() { echo "$*" >&2; exit 1; }
pi1_main --check >/dev/null || fail "read-only check failed"
[[ -z "$TRACE" ]] || fail "check mutated service"
PI_FLEET_CONFIG=/tmp/another-config
if pi1_main --start >/dev/null 2>&1; then fail "caller override accepted"; fi
[[ -z "$TRACE" ]] || fail "caller override mutated service"
unset PI_FLEET_CONFIG
pi1_main --start >/dev/null || fail "start failed"
[[ "$TRACE" == "start " ]] || fail "start incorrectly enabled boot"
TRACE=""
pi1_main --enable-boot >/dev/null || fail "boot enable failed"
[[ "$TRACE" == "start enable " ]] || fail "boot enable order incorrect"
TRACE=""
ROLE_OK=false
if pi1_main --enable-boot >/dev/null 2>&1; then fail "wrong identity accepted"; fi
[[ -z "$TRACE" ]] || fail "identity failure mutated service"
ROLE_OK=true
LOAD=not-found
if pi1_main --start >/dev/null 2>&1; then fail "missing service accepted"; fi
[[ -z "$TRACE" ]] || fail "missing service mutated host"
LOAD=loaded
EXEC='{ path=/tmp/competing-agent ; argv[]=/tmp/competing-agent run ; }'
if pi1_main --start >/dev/null 2>&1; then fail "competing service accepted"; fi
[[ -z "$TRACE" ]] || fail "competing service mutated host"
EXEC='{ path=/usr/local/sbin/pi-fleet-agent ; argv[]=/usr/local/sbin/pi-fleet-agent run ; }'
START_OK=false
if pi1_main --enable-boot >/dev/null 2>&1; then fail "failed start accepted"; fi
[[ "$TRACE" == "start " ]] || fail "boot enabled after failed start"
START_OK=true
TRACE=""
ACTIVE=inactive
if pi1_main --check >/dev/null; then fail "inactive service accepted"; fi
[[ -z "$TRACE" ]] || fail "inactive check mutated service"
ACTIVE=active
curl() { return 1; }
if pi1_main --check >/dev/null; then fail "missing local evidence accepted"; fi
pi1_is_root() { return 1; }
if pi1_main --start >/dev/null 2>&1; then fail "non-root start accepted"; fi
[[ -z "$TRACE" ]] || fail "non-root request mutated service"
printf '%s' '{"nodeId":"pi2-pentesting","role":"pentest","keyId":"pi2-pentesting-ed25519","localEnrollmentConfigured":true,"privateKeyPresent":true}' |
  pi1_validate_identity && fail "Pi2 passed real identity validation"
printf '%s' '{"nodeId":"pi1-sovereign","role":"sovereign","keyId":"pi1-sovereign-ed25519","localEnrollmentConfigured":true,"privateKeyPresent":true}' |
  pi1_validate_identity >/dev/null || fail "canonical Pi1 identity failed validation"
echo "Pi1 wrapper tests passed (mocked service; no target-host changes)"
