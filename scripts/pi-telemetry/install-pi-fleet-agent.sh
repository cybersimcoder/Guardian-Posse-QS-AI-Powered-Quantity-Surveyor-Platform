#!/usr/bin/env bash
set -euo pipefail

# Resolve existing identity before the installer creates or changes anything.
# This function is also intentionally sourceable for the non-root focused test.
resolve_identity() {
  local config_file="$1" role_was_set="$2" requested_role="$3"
  local node_id_was_set="$4" requested_node_id="$5" requested_api="$6"
  node - "$config_file" "$role_was_set" "$requested_role" \
    "$node_id_was_set" "$requested_node_id" "$requested_api" <<'NODE'
const fs = require("fs");
const [configFile, roleWasSet, requestedRole, nodeIdWasSet, requestedNodeId, requestedApi] =
  process.argv.slice(2);
const canonical = {
  sovereign: { nodeId: "pi1-sovereign", role: "sovereign" },
  pentest: { nodeId: "pi2-pentesting", role: "pentest" },
};
const validNodeId = value => typeof value === "string" &&
  /^[A-Za-z0-9._:-]{2,128}$/.test(value);
let current;
try {
  const stat = fs.lstatSync(configFile);
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error("agent configuration is not a regular file");
  }
  current = JSON.parse(fs.readFileSync(configFile, "utf8"));
  if (!current || Array.isArray(current) || typeof current !== "object" ||
      typeof current.apiBaseUrl !== "string" || !current.apiBaseUrl ||
      !validNodeId(current.nodeId) ||
      !["sovereign", "pentest"].includes(current.role) ||
      typeof current.label !== "string" || !current.label) {
    throw new Error("invalid agent configuration");
  }
} catch (error) {
  if (error.code !== "ENOENT") {
    process.stderr.write(`invalid existing agent configuration: ${error.message}\n`);
    process.exit(1);
  }
}

if (current && roleWasSet === "true" && requestedRole !== current.role) {
  process.stderr.write("requested role conflicts with configured identity\n");
  process.exit(1);
}
if (current && requestedApi !== current.apiBaseUrl) {
  process.stderr.write("requested API URL conflicts with configured identity; migrate explicitly outside this installer\n");
  process.exit(1);
}
if (current && nodeIdWasSet === "true" && requestedNodeId !== current.nodeId) {
  process.stderr.write("requested node id conflicts with configured identity\n");
  process.exit(1);
}
const role = current ? current.role :
  (roleWasSet === "true" ? requestedRole : "sovereign");
const nodeId = current ? current.nodeId :
  (nodeIdWasSet === "true" ? requestedNodeId : canonical[role]?.nodeId);
if (!canonical[role]) {
  process.stderr.write("role must be sovereign or pentest\n");
  process.exit(2);
}
if (!validNodeId(nodeId)) {
  process.stderr.write("invalid node id\n");
  process.exit(2);
}
process.stdout.write(`${role}\n${nodeId}\n`);
NODE
}

enroll_transaction() {
  local config_file="$1" agent_file="$2" data_root="$3" api="$4" role="$5" node_id="$6"
  local staged_config backup="" ticket identity_status enrollment_result
  if [[ -f "$config_file" ]] && node - "$config_file" "$node_id" <<'NODE'
const fs = require("fs");
try {
  const c = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  process.exit(c.nodeId === process.argv[3] && c.enrolled === true &&
    c.keyId === `${c.nodeId}-ed25519` ? 0 : 1);
} catch { process.exit(1); }
NODE
  then
    identity_status="$(PI_FLEET_CONFIG="$config_file" PI_FLEET_ROOT="$data_root" "$agent_file" identity-status 2>/dev/null)" || {
      echo "existing enrollment is marked active but local key material cannot be verified; refusing changes" >&2
      return 1
    }
    if ! node - "$identity_status" "$node_id" <<'NODE'
const data = JSON.parse(process.argv[2]);
process.exit(data.nodeId === process.argv[3] &&
  data.keyId === `${data.nodeId}-ed25519` &&
  data.localEnrollmentConfigured === true &&
  typeof data.publicKeyFingerprintSha256 === "string" ? 0 : 1);
NODE
    then
      echo "existing enrollment key does not match configured identity; refusing changes" >&2
      return 1
    fi
    return 0
  fi

  staged_config="$(mktemp "${config_file}.XXXXXX")" || return 1
  if [[ -f "$config_file" ]]; then
    node - "$config_file" "$staged_config" "$api" "$role" "$node_id" <<'NODE' || { rm -f "$staged_config"; return 1; }
const fs = require("fs");
const [source, target, apiUrl, role, nodeId] = process.argv.slice(2);
const current = JSON.parse(fs.readFileSync(source, "utf8"));
fs.writeFileSync(target, JSON.stringify({ ...current, apiBaseUrl: apiUrl, nodeId, role }) + "\n", { mode: 0o600 });
NODE
  else
    node - "$staged_config" "$api" "$role" "$node_id" <<'NODE' || { rm -f "$staged_config"; return 1; }
const fs=require("fs"); const [target,apiUrl,role,nodeId]=process.argv.slice(2);
const label=role==="sovereign"?"Sovereign Pi":"Pentesting Pi";
fs.writeFileSync(target,JSON.stringify({apiBaseUrl:apiUrl,nodeId,role,label})+"\n",{mode:0o600});
NODE
  fi
  chmod 600 "$staged_config"
  if [[ -f "$config_file" ]]; then backup="$(mktemp "${config_file}.backup.XXXXXX")"; cp -p "$config_file" "$backup"; fi
  mv -f "$staged_config" "$config_file"
  echo "Paste the one-time ticket at the hidden prompt (expires in 30 minutes), or press Enter to finish offline and enroll later."
  read -r -s -p "Enrollment ticket: " ticket || true; echo
  if [[ -z "$ticket" ]]; then
    unset ticket
    if ! PI_FLEET_CONFIG="$config_file" PI_FLEET_ROOT="$data_root" "$agent_file" prepare-identity >/dev/null; then
      if [[ -n "$backup" ]]; then mv -f "$backup" "$config_file"; else rm -f "$config_file"; fi
      echo "could not prepare local Pi identity; previous agent configuration was restored" >&2
      return 1
    fi
    rm -f "$backup"
    echo "Enrollment pending: local key prepared; no enrollment ticket was supplied."
    return 0
  fi
  # Invoke pi-fleet-agent enroll --ticket-stdin without placing the ticket in argv.
  if ! enrollment_result="$(printf '%s' "$ticket" | PI_FLEET_CONFIG="$config_file" PI_FLEET_ROOT="$data_root" "$agent_file" enroll --ticket-stdin --allow-offline 2>/dev/null)"; then
    unset ticket
    if [[ -n "$backup" ]]; then mv -f "$backup" "$config_file"; else rm -f "$config_file"; fi
    echo "enrollment failed; previous agent configuration and service were preserved" >&2
    return 1
  fi
  unset ticket
  if node - "$enrollment_result" <<'NODE'
try {
  const result = JSON.parse(process.argv[2]);
  process.exit(result.enrollment === "pending" && result.reason === "api_unreachable" ? 0 : 1);
} catch { process.exit(1); }
NODE
  then
    rm -f "$backup"
    echo "Enrollment pending: API could not be reached; local key and identity are preserved for retry."
    return 0
  fi
  rm -f "$backup"
}

read_agent_status() {
  PI_FLEET_CONFIG=/etc/pi-fleet/agent.json PI_FLEET_ROOT=/var/lib/pi-fleet \
    /usr/local/sbin/pi-fleet-agent identity-status 2>/dev/null
}

print_install_identity() {
  local status="$1"
  node - "$status" <<'NODE'
try {
  const s = JSON.parse(process.argv[2]);
  const value = v => typeof v === "string" && v ? v : "not available";
  process.stdout.write(`Pi identity: ${value(s.label)} (${value(s.role)} / ${value(s.nodeId)})\n`);
  process.stdout.write(`Enrollment/key: ${s.localEnrollmentConfigured === true ? "enrolled" : "pending"}; SHA-256 fingerprint ${value(s.publicKeyFingerprintSha256)}\n`);
  const ack = s.lastAcceptedHeartbeat;
  if (ack && s.freshSignedHeartbeatAccepted === true) {
    process.stdout.write(`Locally cached API heartbeat: accepted and verified; fresh as of ${value(ack.verifiedAt)}\n`);
  } else if (ack) {
    process.stdout.write(`API heartbeat: accepted and verified, but stale (${value(ack.verifiedAt)}); waiting for a fresh signed heartbeat\n`);
  } else {
    process.stdout.write("API heartbeat: no locally cached accepted heartbeat; check Hub for authoritative status\n");
  }
  process.stdout.write("This status does not detect the peer Pi or prove physical location.\n");
} catch {
  process.stderr.write("ERROR: could not read the local Pi fleet identity status\n");
  process.exitCode = 1;
}
NODE
}

announce_pi_bonjour() {
  local role="$1"
  local services_dir="${PI_FLEET_AVAHI_SERVICES_DIR:-/etc/avahi/services}"
  local avahi_daemon="${PI_FLEET_AVAHI_DAEMON:-avahi-daemon}"
  local service_file="$services_dir/gp-pi.service"
  local temporary=""

  if [[ "$role" != "sovereign" && "$role" != "pentest" ]]; then
    echo "WARNING: Bonjour advertisement skipped: invalid Pi role." >&2
    return 0
  fi
  if [[ "$(uname -s 2>/dev/null || true)" != "Linux" ]]; then
    return 0
  fi
  if ! command -v "$avahi_daemon" >/dev/null 2>&1; then
    echo "WARNING: avahi-daemon is unavailable; Pi Bonjour advertisement was not installed." >&2
    return 0
  fi

  if [[ -L "$services_dir" ]] ||
     ! mkdir -p "$services_dir" ||
     ! chmod 755 "$services_dir" ||
     ! chown root:root "$services_dir"; then
    echo "WARNING: could not prepare root-owned Avahi service directory; Pi Bonjour advertisement was skipped." >&2
    return 0
  fi
  temporary="$(mktemp "$services_dir/.gp-pi.service.XXXXXX")" || {
    echo "WARNING: could not create Avahi service file; Pi Bonjour advertisement was skipped." >&2
    return 0
  }
  if ! cat >"$temporary" <<XML
<?xml version="1.0" standalone="no"?>
<!DOCTYPE service-group SYSTEM "avahi-service.dtd">
<service-group>
  <name replace-wildcards="yes">Guardian Posse %h (${role}) Pi</name>
  <service>
    <type>_gp-pi._tcp</type>
    <port>22</port>
    <txt-record>version=1</txt-record>
    <txt-record>role=${role}</txt-record>
  </service>
</service-group>
XML
  then
    rm -f "$temporary" || true
    echo "WARNING: could not write Avahi service file; Pi Bonjour advertisement was skipped." >&2
    return 0
  fi
  if ! chmod 644 "$temporary" || ! chown root:root "$temporary" ||
     ! mv -f "$temporary" "$service_file"; then
    rm -f "$temporary" || true
    echo "WARNING: could not install root-owned Avahi service file; Pi Bonjour advertisement was skipped." >&2
    return 0
  fi

  if ! command -v systemctl >/dev/null 2>&1 ||
     ! systemctl enable --now avahi-daemon.service; then
    echo "WARNING: Bonjour service file is installed, but avahi-daemon could not be enabled and started (system may be offline or systemd unavailable)." >&2
    return 0
  fi
  echo "Pi Bonjour discovery hint installed; it is spoofable and does not prove identity or SSH readiness."
}

install_main() {
[[ $EUID -eq 0 ]] || { echo "run as root" >&2; return 1; }
local API="" ROLE="" NODE_ID="" ROLE_SET=false NODE_ID_SET=false
while (($#)); do
  case "$1" in
    --api-url)
      (($# >= 2)) || { echo "--api-url requires a value" >&2; return 2; }
      API="$2"; shift 2 ;;
    --role)
      (($# >= 2)) || { echo "--role requires a value" >&2; return 2; }
      ROLE="$2"; ROLE_SET=true; shift 2 ;;
    --node-id)
      (($# >= 2)) || { echo "--node-id requires a value" >&2; return 2; }
      NODE_ID="$2"; NODE_ID_SET=true; shift 2 ;;
    *) echo "unknown option: $1" >&2; return 2 ;;
  esac
done
[[ -n "$API" ]] || { echo "--api-url is required" >&2; return 2; }
  local config_file=/etc/pi-fleet/agent.json resolved
  local agent_file=/usr/local/sbin/pi-fleet-agent
  node - "$API" <<'NODE' || return 2
try {
  const url = new URL(process.argv[2]);
  const octets = url.hostname.split(".").map(Number);
  const ipv4 = octets.length === 4 && octets.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
  const local = url.hostname === "localhost" || (ipv4 &&
    (octets[0] === 127 || octets[0] === 10 ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)));
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) throw new Error();
} catch {
  process.stderr.write("invalid API URL: HTTPS is required except for explicit private/loopback Hub URLs\n");
  process.exit(1);
}
NODE
  resolved="$(resolve_identity "$config_file" "$ROLE_SET" "$ROLE" "$NODE_ID_SET" "$NODE_ID" "$API")" || return $?
ROLE="${resolved%%$'\n'*}"
NODE_ID="${resolved#*$'\n'}"

install -d -o root -g root -m 700 /etc/pi-fleet /var/lib/pi-fleet /var/lib/pi-fleet/spool
install -o root -g root -m 755 "$(dirname "$0")/pi-fleet-agent.mjs" /usr/local/sbin/pi-fleet-agent

  enroll_transaction "$config_file" "$agent_file" /var/lib/pi-fleet "$API" "$ROLE" "$NODE_ID"
  announce_pi_bonjour "$ROLE"

  cat >/etc/systemd/system/pi-fleet-agent.service.tmp <<'UNIT'
[Unit]
Description=Guardian Posse signed Pi fleet telemetry
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
ExecStart=/usr/local/sbin/pi-fleet-agent run
User=root
Restart=always
RestartSec=10
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/pi-fleet /etc/pi-fleet
[Install]
WantedBy=multi-user.target
UNIT
  chmod 644 /etc/systemd/system/pi-fleet-agent.service.tmp

  mv -f /etc/systemd/system/pi-fleet-agent.service.tmp /etc/systemd/system/pi-fleet-agent.service
systemctl daemon-reload
_pi_status="$(read_agent_status)" || return 1
_pi_enrolled="$(node - "$_pi_status" <<'NODE'
try { process.stdout.write(JSON.parse(process.argv[2]).localEnrollmentConfigured === true ? "yes" : "no"); }
catch { process.exit(1); }
NODE
)"
if [[ "$_pi_enrolled" == "yes" ]]; then
  _pi_service_already_running=false
  if systemctl is-active --quiet pi-fleet-agent.service; then
    _pi_service_already_running=true
    # An in-flight signed receipt must not be killed between Hub acceptance
    # and the Pi's chain-state commit: the immutable spool would then replay
    # a receipt already accepted by the Hub.
    systemctl enable pi-fleet-agent.service
    echo "Pi fleet service was already running; not interrupting its signed receipt chain."
    echo "The updated executable takes effect after a deliberate service restart."
  else
    systemctl enable --now pi-fleet-agent.service
  fi
  # The first heartbeat is attempted immediately by the service. Wait only a
  # bounded interval so an offline API never blocks or fails installation.
  if [[ "$_pi_service_already_running" == false ]]; then
    for _attempt in $(seq 1 16); do
      _pi_status="$(read_agent_status)" || break
      _pi_fresh="$(node - "$_pi_status" <<'NODE'
try { process.stdout.write(JSON.parse(process.argv[2]).freshSignedHeartbeatAccepted === true ? "yes" : "no"); }
catch { process.exit(1); }
NODE
)"
      [[ "$_pi_fresh" == "yes" ]] && break
      sleep 1
    done
  fi
else
  echo "Pi fleet service is installed but not started: signed enrollment is pending."
fi
print_install_identity "$_pi_status"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  install_main "$@"
fi