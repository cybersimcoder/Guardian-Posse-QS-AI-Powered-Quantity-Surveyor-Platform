#!/usr/bin/env bash
set -euo pipefail

require_native_pi_runtime() {
  node - <<'NODE'
if (process.platform !== "linux" || process.arch !== "arm64" ||
    Number(process.versions.node.split(".")[0]) < 20) {
  process.stderr.write("Pi installation requires Linux ARM64 and an existing Node 20+ runtime; no changes made.\n");
  process.exit(1);
}
NODE
}

validate_api_url() {
  node - "$1" <<'NODE'
try {
  const value = process.argv[2];
  if (value !== value.trim() || /[\\\x00-\x20]/.test(value)) throw new Error();
  const url = new URL(value);
  const decodedPath = decodeURIComponent(url.pathname);
  if (url.username || url.password || url.search || url.hash ||
      /(?:^|\/)api\/?$/i.test(decodedPath) ||
      decodedPath.includes("//") || /%2f|%5c/i.test(url.pathname) ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") throw new Error();
  const octets = url.hostname.split(".").map(Number);
  const ipv4 = octets.length === 4 && octets.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
  const local = url.hostname === "localhost" || (ipv4 &&
    (octets[0] === 127 || octets[0] === 10 ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)));
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) throw new Error();
  if (url.protocol === "http:") {
    process.stderr.write("WARNING: explicit LAN/loopback HTTP does not authenticate the Hub and exposes enrollment material in transit; prefer HTTPS.\n");
  }
} catch {
  process.stderr.write("Invalid API upstream base: use HTTPS (or explicit private/loopback HTTP), without credentials, query, fragment or a terminal /api; TLS verification must remain enabled.\n");
  process.exit(1);
}
NODE
}

prepare_install_directories() {
  local config_dir="$1" data_dir="$2" agent_dir="$3" unit_dir="$4" parent
  node - "$config_dir" "$data_dir" "$agent_dir" "$unit_dir" <<'NODE' || return 1
const fs = require("fs"), path = require("path");
const shared = new Set(["/", "/etc", "/var", "/var/lib", "/usr", "/usr/local",
  "/usr/local/sbin", "/etc/systemd", "/etc/systemd/system", "/tmp", "/run"]);
try {
  const dirs = process.argv.slice(2);
  for (let index = 0; index < dirs.length; index++) {
    const dir = dirs[index];
    if (!path.isAbsolute(dir) || /[\r\n]/.test(dir) ||
        (index < 2 && shared.has(path.resolve(dir)))) throw new Error();
    let current = path.resolve(dir);
    for (;;) {
      try {
        const stat = fs.lstatSync(current);
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error();
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
} catch {
  process.stderr.write("Unsafe Pi fleet directory layout; refusing shared private roots or symlinked ancestors.\n");
  process.exit(1);
}
NODE
  # Never chmod shared /usr/local/sbin or /etc/systemd/system to private mode.
  for parent in "$agent_dir" "$unit_dir"; do
    if [[ -L "$parent" || ( -e "$parent" && ! -d "$parent" ) ]]; then
      echo "unsafe Pi fleet installation parent; no file replacement performed" >&2
      return 1
    fi
    if [[ ! -d "$parent" ]]; then
      install -d -o root -g root -m 755 "$parent" || return 1
    fi
  done
  install -d -o root -g root -m 700 "$config_dir" "$data_dir" "$data_dir/spool" || return 1
}

acquire_install_lock() {
  local lock_dir="${1:-/run/pi-fleet-installer}"
  command -v flock >/dev/null 2>&1 || { echo "flock is required; no installation performed" >&2; return 1; }
  node - "$lock_dir" <<'NODE' || return 1
const fs = require("fs"), path = require("path");
try {
  const dir = process.argv[2];
  if (!path.isAbsolute(dir)) throw new Error();
  try { fs.mkdirSync(dir, { mode: 0o700 }); } catch (e) { if (e.code !== "EEXIST") throw e; }
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o700) throw new Error();
  const lock = path.join(dir, "install.lock");
  try {
    const s = fs.lstatSync(lock);
    if (!s.isFile() || s.isSymbolicLink() || s.uid !== process.getuid() ||
        (s.mode & 0o077) !== 0) throw new Error();
  } catch (e) { if (e.code !== "ENOENT") throw e; }
} catch {
  process.stderr.write("Unsafe Pi fleet installer lock directory or file; no installation performed.\n");
  process.exit(1);
}
NODE
  exec 9>"$lock_dir/install.lock" || return 1
  flock -n 9 || { echo "another Pi fleet installation is in progress; no installation performed" >&2; return 1; }
}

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
    process.stderr.write("invalid existing agent configuration; refusing changes\n");
    process.exit(1);
  }
}

if (!current && roleWasSet !== "true") {
  process.stderr.write("a new Pi installation requires --role sovereign or --role pentest; no role is inferred\n");
  process.exit(2);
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
  PI_FLEET_CONFIG="${PI_FLEET_CONFIG_PATH:-/etc/pi-fleet/agent.json}" \
    PI_FLEET_ROOT="${PI_FLEET_DATA_ROOT:-/var/lib/pi-fleet}" \
    "${PI_FLEET_AGENT_PATH:-/usr/local/sbin/pi-fleet-agent}" identity-status 2>/dev/null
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
    process.stdout.write(`Locally cached Hub acknowledgement reported; fresh as of ${value(ack.verifiedAt)}\n`);
  } else if (ack) {
    process.stdout.write(`Locally cached Hub acknowledgement reported, but stale (${value(ack.verifiedAt)}); waiting for a fresh signed heartbeat\n`);
  } else {
    process.stdout.write("API heartbeat: no locally cached accepted heartbeat; check Hub for authoritative status\n");
  }
  process.stdout.write("This status does not detect the peer Pi or prove physical location.\n");
  process.stdout.write("Cached acknowledgement is not Hub-authoritative evidence; HTTP does not authenticate the Hub.\n");
  process.stdout.write("Read-only local evidence browser: http://127.0.0.1:8765/ (when the installed agent service is running, including pending/offline enrollment).\n");
  process.stdout.write("For remote access, use an SSH tunnel: ssh -L 8765:127.0.0.1:8765 <pi-user>@<pi-address>, then open that link locally.\n");
  process.stdout.write("The browser binds to loopback only; it is not the separate SpiderClaw Pi1 UI on port 80.\n");
} catch {
  process.stderr.write("ERROR: could not read the local Pi fleet identity status\n");
  process.exitCode = 1;
}
NODE
}

require_existing_sovereign_enrollment() {
  local config_file="$1" agent_file="$2" data_root="$3" status
  [[ -f "$config_file" && ! -L "$config_file" && -x "$agent_file" ]] || {
    echo "passive host diagnostics require an existing enrolled Sovereign Pi1; no changes made" >&2
    return 1
  }
  status="$(PI_FLEET_CONFIG="$config_file" PI_FLEET_ROOT="$data_root" \
    "$agent_file" identity-status 2>/dev/null)" || {
    echo "could not verify existing Sovereign Pi1 enrollment; no changes made" >&2
    return 1
  }
  node - "$config_file" "$status" <<'NODE' || {
const fs = require("fs");
try {
  const config = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const status = JSON.parse(process.argv[3]);
  if (config.nodeId !== "pi1-sovereign" || config.role !== "sovereign" ||
      config.enrolled !== true || config.keyId !== "pi1-sovereign-ed25519" ||
      status.nodeId !== "pi1-sovereign" || status.role !== "sovereign" ||
      status.localEnrollmentConfigured !== true || status.privateKeyPresent !== true ||
      status.keyId !== "pi1-sovereign-ed25519" ||
      typeof status.publicKeyFingerprintSha256 !== "string" ||
      !/^[a-f0-9]{64}$/i.test(status.publicKeyFingerprintSha256)) process.exit(1);
} catch { process.exit(1); }
NODE
    echo "passive host diagnostics require a verified, already-enrolled Sovereign Pi1; no changes made" >&2
    return 1
  }
}

activate_passive_host_diagnostics() {
  local addon_installer="$1" config_file="$2" agent_file="$3"
  local data_root="$4" prefix="$5" state_root="$6" collector
  [[ -f "$addon_installer" && ! -L "$addon_installer" ]] || {
    echo "passive diagnostics installer is unavailable; diagnostics remain disabled" >&2
    return 1
  }
  if ! PI_FLEET_CONFIG="$config_file" PI_FLEET_ROOT="$data_root" \
      PI_HOME_PASSIVE_AGENT="$agent_file" PI_HOME_PASSIVE_PREFIX="$prefix" \
      PI_HOME_PASSIVE_STATE_ROOT="$state_root" \
      bash "$addon_installer" install; then
    echo "passive diagnostics installer gates failed; diagnostics remain disabled" >&2
    return 1
  fi
  collector="$prefix/current/pi-home-passive-collector.mjs"
  if ! PI_HOME_PASSIVE_OUTPUT="$state_root/measurements.json" \
      "$collector" --once >/dev/null; then
    echo "passive collector could not produce a fresh report; signed diagnostics remain disabled" >&2
    return 1
  fi
  if ! PI_FLEET_CONFIG="$config_file" PI_FLEET_ROOT="$data_root" \
      "$agent_file" set-host-diagnostics on; then
    echo "fleet agent refused the diagnostics opt-in; signed diagnostics remain disabled" >&2
    return 1
  fi
  echo "Passive host diagnostics opted in; the running fleet agent reads the updated protected config on its next receipt."
}

announce_pi_bonjour() {
  local role="$1"
  local services_dir="${PI_FLEET_AVAHI_SERVICES_DIR:-/etc/avahi/services}"
  local avahi_daemon="${PI_FLEET_AVAHI_DAEMON:-avahi-daemon}"
  local service_file="$services_dir/gp-pi.service"
  local temporary=""

  if [[ "$role" != "sovereign" && "$role" != "pentest" ]]; then
    echo "ERROR: required Bonjour advertisement has an invalid Pi role." >&2
    return 1
  fi
  if [[ "$(uname -s 2>/dev/null || true)" != "Linux" ]]; then
    echo "ERROR: Pi boot discovery requires a supported Linux system." >&2
    return 1
  fi
  if ! command -v "$avahi_daemon" >/dev/null 2>&1; then
    echo "ERROR: avahi-daemon is unavailable; required Pi boot discovery is NOT_READY. Install the approved avahi-daemon package and retry." >&2
    return 1
  fi
  if [[ -L "$service_file" ]] || [[ -e "$service_file" && ! -f "$service_file" ]]; then
    echo "ERROR: unsafe existing Pi discovery service; refusing replacement." >&2
    return 1
  fi
  if [[ -f "$service_file" ]] &&
     ! grep -Fq "<name replace-wildcards=\"yes\">Guardian Posse %h (${role}) Pi</name>" "$service_file"; then
    echo "ERROR: occupied Pi discovery service has a foreign or conflicting role; refusing replacement." >&2
    return 1
  fi

  if [[ -L "$services_dir" ]] ||
     ! mkdir -p "$services_dir" ||
     ! chmod 755 "$services_dir" ||
     ! chown root:root "$services_dir"; then
    echo "ERROR: could not prepare root-owned Avahi service directory; required Pi discovery is NOT_READY." >&2
    return 1
  fi
  temporary="$(mktemp "$services_dir/.gp-pi.service.XXXXXX")" || {
    echo "ERROR: could not create Avahi service file; required Pi discovery is NOT_READY." >&2
    return 1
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
    echo "ERROR: could not write Avahi service file; required Pi discovery is NOT_READY." >&2
    return 1
  fi
  if ! chmod 644 "$temporary" || ! chown root:root "$temporary" ||
     ! mv -f "$temporary" "$service_file"; then
    rm -f "$temporary" || true
    echo "ERROR: could not install root-owned Avahi service file; required Pi discovery is NOT_READY." >&2
    return 1
  fi

  if ! command -v systemctl >/dev/null 2>&1 ||
     ! systemctl enable --now avahi-daemon.service; then
    echo "ERROR: Bonjour service file is installed, but avahi-daemon could not be enabled and started; required Pi discovery is NOT_READY." >&2
    return 1
  fi
  echo "Pi Bonjour discovery hint installed; it is spoofable and does not prove identity or SSH readiness."
}

install_files_transactionally() {
  local staged_agent="$1" agent_file="$2"
  local staged_config="$3" config_file="$4"
  local staged_unit="$5" unit_file="$6"
  local data_root="$7"
  local agent_backup="${agent_file}.pi-fleet-backup.$$"
  local config_backup="${config_file}.pi-fleet-backup.$$"
  local unit_backup="${unit_file}.pi-fleet-backup.$$"
  local recovery_config="${config_file}.recovery"
  local had_agent=false had_config=false had_unit=false status enrolled
  local previous_enrolled=false new_enrollment=false target
  local service_was_active=false service_was_enabled=false

  for target in "$agent_file" "$config_file" "$unit_file"; do
    if [[ -L "$target" || ( -e "$target" && ! -f "$target" ) ]]; then
      echo "refusing to replace a non-regular Pi fleet file: $target" >&2
      return 1
    fi
  done
  systemctl is-active --quiet pi-fleet-agent.service && service_was_active=true || true
  systemctl is-enabled --quiet pi-fleet-agent.service && service_was_enabled=true || true

  [[ -e "$agent_file" ]] && { cp -p "$agent_file" "$agent_backup" || return 1; had_agent=true; }
  [[ -e "$config_file" ]] && { cp -p "$config_file" "$config_backup" || return 1; had_config=true; }
  [[ -e "$unit_file" ]] && { cp -p "$unit_file" "$unit_backup" || return 1; had_unit=true; }
  if [[ "$had_config" == true ]] && node - "$config_backup" <<'NODE'
try { process.exit(JSON.parse(require("fs").readFileSync(process.argv[2], "utf8")).enrolled === true ? 0 : 1); }
catch { process.exit(1); }
NODE
  then previous_enrolled=true; fi
  if node - "$staged_config" <<'NODE'
try { process.exit(JSON.parse(require("fs").readFileSync(process.argv[2], "utf8")).enrolled === true ? 0 : 1); }
catch { process.exit(1); }
NODE
  then
    [[ "$previous_enrolled" == true ]] || new_enrollment=true
  fi

  rollback_install() {
    local rollback_ok=true
    if [[ "$service_was_active" != true ]]; then systemctl stop pi-fleet-agent.service >/dev/null 2>&1 || true; fi
    if [[ "$service_was_enabled" != true ]]; then systemctl disable pi-fleet-agent.service >/dev/null 2>&1 || true; fi
    if [[ "$new_enrollment" == true && -f "$config_file" ]]; then
      local recovery_tmp="${recovery_config}.tmp.$$"
      if cp -p "$config_file" "$recovery_tmp" && chmod 600 "$recovery_tmp" &&
         mv -f "$recovery_tmp" "$recovery_config"; then
        :
      else
        rm -f "$recovery_tmp"
        rollback_ok=false
      fi
    fi
    if [[ "$had_agent" == true ]]; then mv -f "$agent_backup" "$agent_file" || rollback_ok=false; else rm -f "$agent_file" || rollback_ok=false; fi
    if [[ "$had_config" == true ]]; then mv -f "$config_backup" "$config_file" || rollback_ok=false; else rm -f "$config_file" || rollback_ok=false; fi
    if [[ "$had_unit" == true ]]; then mv -f "$unit_backup" "$unit_file" || rollback_ok=false; else rm -f "$unit_file" || rollback_ok=false; fi
    systemctl daemon-reload >/dev/null 2>&1 || true
    [[ "$rollback_ok" == true ]] || echo "ERROR: Pi fleet rollback was incomplete; inspect files before retrying." >&2
  }

  if ! mv -f "$staged_agent" "$agent_file" ||
     ! mv -f "$staged_config" "$config_file" ||
     ! mv -f "$staged_unit" "$unit_file"; then
    rollback_install
    echo "could not atomically stage Pi fleet files; previous files were restored" >&2
    return 1
  fi
  PI_FLEET_CONFIG_PATH="$config_file" PI_FLEET_DATA_ROOT="$data_root" \
    PI_FLEET_AGENT_PATH="$agent_file"
  export PI_FLEET_CONFIG_PATH PI_FLEET_DATA_ROOT PI_FLEET_AGENT_PATH
  if ! systemctl daemon-reload; then
    rollback_install
    echo "systemd daemon-reload failed; previous Pi fleet files were restored" >&2
    return 1
  fi
  status="$(read_agent_status)" || {
    rollback_install
    echo "Pi fleet identity status failed; previous files were restored" >&2
    return 1
  }
  enrolled="$(node - "$status" <<'NODE'
try {
  process.stdout.write(JSON.parse(process.argv[2]).localEnrollmentConfigured === true ? "yes" : "no");
} catch { process.exit(1); }
NODE
)" || {
    rollback_install
    echo "Pi fleet identity status was invalid; previous files were restored" >&2
    return 1
  }

  if [[ "$enrolled" == "yes" ]]; then
    if systemctl is-active --quiet pi-fleet-agent.service; then
      if ! systemctl enable pi-fleet-agent.service; then
        rollback_install
        echo "could not enable the Pi fleet service; previous files were restored" >&2
        return 1
      fi
      echo "Pi fleet service was already running; not interrupting its signed receipt chain."
      echo "The updated executable takes effect after a deliberate service restart."
    elif ! systemctl enable --now pi-fleet-agent.service; then
      rollback_install
      echo "could not activate the Pi fleet service; previous files were restored" >&2
      return 1
    fi
  else
    if systemctl is-active --quiet pi-fleet-agent.service; then
      if ! systemctl enable pi-fleet-agent.service; then
        rollback_install
        echo "could not enable the Pi fleet service; previous files were restored" >&2
        return 1
      fi
      echo "Pi fleet service was already running; local evidence remains available while enrollment is pending."
    elif ! systemctl enable --now pi-fleet-agent.service; then
      rollback_install
      echo "could not start the Pi fleet service for pending local evidence; previous files were restored" >&2
      return 1
    else
      echo "Pi fleet service started for the read-only local evidence browser; signed enrollment is pending."
    fi
  fi

  INSTALL_STATUS="$status"
  rm -f "$agent_backup" "$config_backup" "$unit_backup"
  rm -f "$recovery_config"
  return 0
}

install_main_impl() {
local API="" ROLE="" NODE_ID="" ROLE_SET=false NODE_ID_SET=false
local ENABLE_PASSIVE_HOST_DIAGNOSTICS=false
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
    --enable-passive-host-diagnostics)
      ENABLE_PASSIVE_HOST_DIAGNOSTICS=true; shift ;;
    *) echo "unknown installer option; no changes made" >&2; return 2 ;;
  esac
done
[[ -n "$API" ]] || { echo "--api-url is required" >&2; return 2; }
  local config_file="${PI_FLEET_CONFIG_PATH:-/etc/pi-fleet/agent.json}"
  local agent_file="${PI_FLEET_AGENT_PATH:-/usr/local/sbin/pi-fleet-agent}"
  local data_root="${PI_FLEET_DATA_ROOT:-/var/lib/pi-fleet}"
  local unit_file="${PI_FLEET_UNIT_PATH:-/etc/systemd/system/pi-fleet-agent.service}"
  local config_dir data_dir agent_dir unit_dir config_source recovery_config
  local resolved staged_config staged_agent staged_unit
  config_dir="$(dirname "$config_file")"
  data_dir="$data_root"
  agent_dir="$(dirname "$agent_file")"
  unit_dir="$(dirname "$unit_file")"
  recovery_config="${config_file}.recovery"
  validate_api_url "$API" || return 2
  config_source="$config_file"
  if [[ -f "$recovery_config" && ! -L "$recovery_config" ]] &&
     node - "$config_file" "$recovery_config" <<'NODE'
const fs = require("fs");
try {
  const recovery = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
  let current;
  try { current = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); } catch {}
  process.exit(recovery.enrolled === true && recovery.keyId === `${recovery.nodeId}-ed25519` &&
    current?.enrolled !== true ? 0 : 1);
} catch { process.exit(1); }
NODE
  then
    config_source="$recovery_config"
    echo "Recovering the previously server-confirmed Pi enrollment from protected local state."
  fi
  resolved="$(resolve_identity "$config_source" "$ROLE_SET" "$ROLE" "$NODE_ID_SET" "$NODE_ID" "$API")" || return $?
ROLE="${resolved%%$'\n'*}"
NODE_ID="${resolved#*$'\n'}"

  if [[ "$ENABLE_PASSIVE_HOST_DIAGNOSTICS" == true ]]; then
    [[ "$ROLE" == sovereign && "$NODE_ID" == pi1-sovereign ]] || {
      echo "passive host diagnostics opt-in is restricted to the canonical Sovereign Pi1" >&2
      return 1
    }
    require_existing_sovereign_enrollment "$config_file" "$agent_file" "$data_root" || return 1
  fi

  prepare_install_directories "$config_dir" "$data_dir" "$agent_dir" "$unit_dir" || return 1
  staged_config="$(mktemp "${config_file}.stage.XXXXXX")" || return 1
  staged_agent="${agent_file}.stage.$$"
  staged_unit="${unit_file}.stage.$$"
  if [[ -f "$config_source" ]]; then
    cp -p "$config_source" "$staged_config" || {
      rm -f "$staged_config"; return 1;
    }
  else
    rm -f "$staged_config"
  fi
  # PI_FLEET_AGENT_STAGE_BEGIN
  local agent_source="$(dirname "${BASH_SOURCE[0]}")/pi-fleet-agent.mjs"
  if [[ ! -f "$agent_source" || -L "$agent_source" ]] ||
     ! install -o root -g root -m 755 "$agent_source" "$staged_agent"; then
    rm -f "$staged_config" "$staged_agent"
    echo "Pi fleet payload unavailable or staging failed; existing executable was not replaced" >&2
    return 1
  fi
  # PI_FLEET_AGENT_STAGE_END

  if ! enroll_transaction "$staged_config" "$staged_agent" "$data_root" "$API" "$ROLE" "$NODE_ID"; then
    rm -f "$staged_config" "$staged_agent"
    return 1
  fi

  cat >"$staged_unit" <<UNIT
[Unit]
Description=Guardian Posse signed Pi fleet telemetry
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
ExecStart=$agent_file run
User=root
Restart=always
RestartSec=10
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$data_root $config_dir
[Install]
WantedBy=multi-user.target
UNIT
  chmod 644 "$staged_unit" || {
    rm -f "$staged_config" "$staged_agent" "$staged_unit"; return 1;
  }

  # Required discovery must succeed before replacing/starting the fleet agent.
  # Announcements are hints only; enrollment and signed presence remain separate.
  if ! announce_pi_bonjour "$ROLE"; then
    rm -f "$staged_config" "$staged_agent" "$staged_unit"
    return 1
  fi
  if ! install_files_transactionally "$staged_agent" "$agent_file" \
      "$staged_config" "$config_file" "$staged_unit" "$unit_file" "$data_root"; then
    rm -f "$staged_config" "$staged_agent" "$staged_unit"
    return 1
  fi

  _pi_status="$INSTALL_STATUS"
  _pi_enrolled="$(node - "$_pi_status" <<'NODE'
try { process.stdout.write(JSON.parse(process.argv[2]).localEnrollmentConfigured === true ? "yes" : "no"); }
catch { process.exit(1); }
NODE
)"
  if [[ "$_pi_enrolled" == "yes" ]] && ! systemctl is-active --quiet pi-fleet-agent.service; then
    # Starting the service immediately gives the installer a bounded chance to
    # observe a fresh ACK; network outages leave enrollment and the spool intact.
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
  if [[ "$ENABLE_PASSIVE_HOST_DIAGNOSTICS" == true ]]; then
    [[ "$_pi_enrolled" == "yes" ]] || {
      echo "enrollment is no longer verified; passive host diagnostics remain disabled" >&2
      return 1
    }
    activate_passive_host_diagnostics \
      "$(dirname "${BASH_SOURCE[0]}")/install-pi-home-passive.sh" \
      "$config_file" "$agent_file" "$data_root" \
      "${PI_HOME_PASSIVE_PREFIX:-/usr/local/libexec/pi-home-passive}" \
      "${PI_HOME_PASSIVE_STATE_ROOT:-$data_root/home-network-passive}" || return 1
  fi
  print_install_identity "$_pi_status"
}

install_main() {
  if [[ "${1:-}" == --help && $# -eq 1 ]]; then
    echo "Native Linux ARM64 Pi fleet installer (Node 20+)."
    echo "Usage: install-pi-fleet-agent.sh --api-url UPSTREAM_BASE --role sovereign|pentest [--node-id ID] [--enable-passive-host-diagnostics]"
    echo "Host-mutating: requires separately approved media, independent trust, recovery and maintenance scope."
    echo "Installation completion is not production readiness. Never put enrollment tickets in arguments."
    return 0
  fi
  [[ $EUID -eq 0 ]] || { echo "run as root" >&2; return 1; }
  require_native_pi_runtime || return 1
  (
    umask 077
    acquire_install_lock || exit 1
    install_main_impl "$@"
  )
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  install_main "$@"
fi