#!/usr/bin/env bash
# Operates the existing Pi1 fleet service; never installs or re-enrolls it.
set -u
set -o pipefail

pi1_validate_identity() {
  node -e '
    let text = "";
    process.stdin.on("data", chunk => { text += chunk; });
    process.stdin.on("end", () => {
      try {
        const x = JSON.parse(text);
        if (x.nodeId !== "pi1-sovereign" || x.role !== "sovereign" ||
            x.keyId !== "pi1-sovereign-ed25519" ||
            x.localEnrollmentConfigured !== true || x.privateKeyPresent !== true)
          throw new Error("Pi1 identity is incomplete or belongs to another role");
        console.log("PI1_LOCAL_IDENTITY=CONFIGURED (operator/hardware binding not established)");
      } catch { process.exitCode = 1; }
    });
  '
}

pi1_identity() {
  /usr/local/sbin/pi-fleet-agent identity-status 2>/dev/null | pi1_validate_identity
}

pi1_is_root() { [[ $EUID -eq 0 ]]; }

pi1_main() {
  local mode="${1:---check}" active enabled command evidence_ok=true
  if [[ $# -gt 1 ]]; then echo "Use one option only." >&2; return 2; fi
  case "$mode" in
    --help)
      echo "Usage: sudo bash start-pi1.sh [--check|--start|--enable-boot]"
      echo "--check: read-only local checks (default); --start: start existing service."
      echo "--enable-boot: start and enable existing service at boot."
      echo "No installation, enrollment, address, firewall, scanning or approval changes."
      return 0 ;;
    --check|--start|--enable-boot) ;;
    *) echo "Unknown option; no changes made." >&2; return 2 ;;
  esac
  [[ "$(uname -s)" == Linux ]] || { echo "Native Pi Linux required." >&2; return 1; }
  case "$(uname -m)" in
    aarch64|arm64) ;;
    *) echo "Native ARM64 Pi required; no changes made." >&2; return 1 ;;
  esac
  for command in systemctl node timeout curl; do
    command -v "$command" >/dev/null || { echo "Missing $command; no changes made." >&2; return 1; }
  done
  [[ -z "${PI_FLEET_CONFIG:-}" && -z "${PI_FLEET_ROOT:-}" ]] ||
    { echo "Caller configuration overrides require review; no changes made." >&2; return 1; }
  [[ "$(systemctl show pi-fleet-agent.service -p LoadState --value)" == loaded ]] ||
    { echo "Existing pi-fleet-agent.service not installed; no changes made." >&2; return 1; }
  # Refuse a competing or customized startup stack rather than operating it blindly.
  [[ "$(systemctl show pi-fleet-agent.service -p FragmentPath --value)" == /etc/systemd/system/pi-fleet-agent.service ]] ||
    { echo "Service requires review of its nonstandard unit path." >&2; return 1; }
  [[ "$(systemctl show pi-fleet-agent.service -p ExecStart --value)" == *"path=/usr/local/sbin/pi-fleet-agent ; argv[]=/usr/local/sbin/pi-fleet-agent run ;"* ]] ||
    { echo "Service requires review of its nonstandard executable." >&2; return 1; }
  [[ -z "$(systemctl show pi-fleet-agent.service -p Environment --value)" &&
     -z "$(systemctl show pi-fleet-agent.service -p EnvironmentFiles --value)" &&
     -z "$(systemctl show pi-fleet-agent.service -p DropInPaths --value)" ]] ||
    { echo "Service overrides require review; no changes made." >&2; return 1; }
  pi1_identity || { echo "Pi1 identity unavailable/incomplete; no changes made. Run with sudo on Pi1." >&2; return 1; }
  if [[ "$mode" != --check ]]; then
    pi1_is_root || { echo "Starting/enabling requires sudo; no changes made." >&2; return 1; }
    timeout 30 systemctl start pi-fleet-agent.service ||
      { echo "Start failed/timed out; service state requires inspection." >&2; return 1; }
    if [[ "$mode" == --enable-boot ]]; then
      timeout 30 systemctl enable pi-fleet-agent.service ||
        { echo "Boot enable failed; service may already be running." >&2; return 1; }
    fi
  fi
  active="$(systemctl is-active pi-fleet-agent.service 2>/dev/null)" || active=inactive
  enabled="$(systemctl is-enabled pi-fleet-agent.service 2>/dev/null)" || enabled=disabled
  printf 'PI1_SERVICE=%s\nPI1_BOOT=%s\n' "$active" "$enabled"
  # Only the installed agent's loopback evidence endpoint; no LAN scanning.
  if ! curl --silent --fail --noproxy '*' --max-time 3 --max-filesize 65536 \
      http://127.0.0.1:8765/api/status 2>/dev/null | node -e '
        let text = "";
        process.stdin.on("data", c => { text += c; });
        process.stdin.on("end", () => {
          try {
            const x = JSON.parse(text);
            if (x.nodeId !== "pi1-sovereign" || x.role !== "sovereign") throw new Error();
            console.log("HUB_REPORTED_ACCEPTANCE=" + (x.reportedAcceptanceFresh === true ? "RECENT" : "STALE_OR_MISSING"));
            console.log("HUB_TRANSPORT=" + (x.transportSecurity === "authenticated_tls" ? "TLS" : "UNVERIFIED_HTTP"));
            console.log("QUEUED_RECEIPTS=" + (Number.isSafeInteger(x.spool?.receipts) && x.spool.receipts >= 0 ? x.spool.receipts : "UNKNOWN"));
          } catch { process.exitCode = 1; }
        });
      '; then
    echo "PI1_LOCAL_EVIDENCE=UNAVAILABLE"
    evidence_ok=false
  fi
  echo "NUCLEUS_RESTORATION=UNMEASURED_BY_THIS_CHECK"
  echo "PCM_GOVERNANCE=UNVERIFIED_BY_THIS_CHECK"
  echo "READINESS=NOT_QUALIFIED (service/transport status is not hardware acceptance)"
  [[ "$active" == active && "$evidence_ok" == true ]]
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  pi1_main "$@"
  exit $?
fi
