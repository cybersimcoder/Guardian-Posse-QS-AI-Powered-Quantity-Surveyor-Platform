"use strict";
// OS metadata only. Never read configuration or execute the observed program.
const path = require("node:path"), { spawnSync } = require("node:child_process");
const EXECUTABLE_CLASSES = ["nginx", "node", "postgres", "ollama", "bash", "zsh", "sh", "launchd"];
const executableClass = name => EXECUTABLE_CLASSES.includes(path.basename(name))
  ? path.basename(name) : "OTHER";
function fileMetadata(text, pid, uid, home) {
  if (typeof text !== "string") return null;
  const fields = text.trim().split(/\r?\n/);
  if (fields[0] !== "p" + pid || fields[1] !== "u" + uid) return null;
  let cwd, count = 0;
  const classes = new Set();
  for (let i = 2; i < fields.length; i += 2) {
    const fd = fields[i], name = fields[i + 1];
    if (!["fcwd", "ftxt"].includes(fd) || typeof name !== "string" || !name.startsWith("n/") ||
        /[\x00-\x1f\x7f]/.test(name) || ++count > 256) return null;
    const location = name.slice(1);
    if (fd === "fcwd") {
      if (cwd !== undefined) return null;
      const hub = path.join(home, "GuardianPosseHub");
      cwd = location === hub ? "CONVENTIONAL_HUB_ROOT" :
        location.startsWith(hub + "/") ? "CONVENTIONAL_HUB_SUBDIRECTORY" :
        location === "/" ? "FILESYSTEM_ROOT" : "OTHER_LOCATION";
    } else {
      const kind = executableClass(location);
      if (kind !== "OTHER") classes.add(kind);
    }
  }
  if (!count) return null;
  return { workingDirectoryAssociation: cwd || "NOT_OBSERVED",
    textMappingNameClasses: [...classes].sort(),
    textMappingBasis: "OS_REPORTED_FILENAME_MATCH_NOT_EXECUTABLE_OR_BINARY_ATTESTATION" };
}
function parseListeners(text) {
  const rows = []; let row;
  for (const line of text.trim().split(/\r?\n/).filter(Boolean)) {
    if (/^p[1-9]\d*$/.test(line)) {
      row = { pid: Number(line.slice(1)), uid: null }; rows.push(row);
      if (!Number.isSafeInteger(row.pid) || rows.length > 8) return null;
    } else if (/^u\d+$/.test(line) && row && row.uid === null) {
      row.uid = Number(line.slice(1)); if (!Number.isSafeInteger(row.uid)) return null;
    } else if (/^f[a-zA-Z0-9]+$/.test(line) && row && row.uid !== null) {
      // Darwin includes file-descriptor fields even with a process-only selection.
    } else return null;
  }
  if (rows.some(r => r.uid === null) || new Set(rows.map(r => r.pid)).size !== rows.length) return null;
  return rows;
}
function collect(deps = {}) {
  const host = deps.host || { platform: process.platform, arch: process.arch,
    uid: process.getuid?.(), node: Number(process.versions.node.split(".")[0]) };
  const result = { schema: "gp.mac.listener-identity-readonly.v1", status: "NOT_READY",
    observation: "NOT_COMPLETED", identificationMethod: "COMM_PLUS_SCOPED_CWD_AND_TEXT_MAPPING_NAMES",
    port: 8080, writesPerformed: false,
    applicationCodeExecuted: false, configBodiesRead: false,
    processArgumentsAndEnvironmentCollected: false, rawProcessMetadataEmitted: false,
    servicesChanged: false, databaseQueries: false, httpRequests: false, piContact: false,
    candidateAuditRepeated: false, productionReady: false, runtimeSourceIdentity: "NOT_VERIFIED",
    supervisorIdentity: "NOT_VERIFIED", upstreamIdentity: "NOT_VERIFIED" };
  if (host.platform !== "darwin" || host.arch !== "arm64" ||
      !Number.isInteger(host.uid) || host.uid <= 0 || !Number.isInteger(host.node) || host.node < 22)
    return { ...result, reason: "NATIVE_MAC_NODE22_USER_REQUIRED" };
  const home = deps.home || process.env.HOME;
  if (typeof home !== "string" || !path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home))
    return { ...result, reason: "INVALID_HOME" };
  const execute = deps.execute || spawnSync, clock = deps.now || Date.now, started = clock();
  let attempted = 0;
  function probe(file, args, absence = false) {
    if (clock() - started > 30000 || attempted >= 18) return { reason: "OBSERVATION_BUDGET_REACHED" };
    attempted++;
    try {
      const r = execute(file, args, { cwd: "/", shell: false, timeout: Math.max(1, Math.min(5000, 30000 - (clock() - started))),
        maxBuffer: 65536, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
        env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C", HOME: "/var/empty" } });
      if (clock() - started > 30000) return { reason: "OBSERVATION_BUDGET_REACHED" };
      if (r.error || r.signal) return { reason: "PROBE_ERROR_OR_SIGNAL" };
      if (typeof r.stderr !== "string" || r.stderr.trim()) return { reason: "STDERR_OR_UNAVAILABLE" };
      if (typeof r.stdout !== "string" || Buffer.byteLength(r.stdout) > 65536 ||
          ![0, ...(absence ? [1] : [])].includes(r.status) ||
          (r.status === 1 && r.stdout.trim()) || (r.status === 0 && !r.stdout.trim()))
        return { reason: "EXIT_OR_OUTPUT_INVALID" };
      return { text: r.stdout };
    } catch { return { reason: "PROBE_UNAVAILABLE" }; }
  }
  const listenerArgs = ["-nP", "-iTCP:8080", "-sTCP:LISTEN", "-F", "puf"];
  const initial = probe("/usr/sbin/lsof", listenerArgs, true);
  const rows = initial.text === undefined ? null : parseListeners(initial.text);
  if (!rows) return { ...result, reason: initial.reason || "LISTENER_RECORDS_INVALID", commandsAttempted: attempted };
  result.listenerObservation = rows.length ? "LISTENERS_OBSERVED" : "NONE_OBSERVED";
  result.listeners = [];
  for (const row of rows) {
    const entry = { owner: row.uid === host.uid ? "OPERATOR" : "OTHER_USER",
      executableClass: "NOT_OBSERVED", workingDirectoryAssociation: "NOT_OBSERVED",
      processMetadata: "NOT_OBSERVED" };
    result.listeners.push(entry);
    if (row.uid !== host.uid) { entry.reason = "OTHER_OWNER_NOT_INSPECTED"; continue; }
    const ps = probe("/bin/ps", ["-p", String(row.pid), "-o", "pid=,ppid=,uid=,comm="]);
    const m = ps.text?.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+([^\r\n]+)$/);
    if (!m || Number(m[1]) !== row.pid || Number(m[3]) !== host.uid) {
      entry.reason = ps.reason || "PROCESS_IDENTITY_NOT_CORRELATED"; continue;
    }
    const name = path.basename(m[4].trim());
    entry.executableClass = executableClass(name);
    entry.executableClassBasis = "OS_COMM_EXACT_BASENAME_ONLY";
    entry.parentIsLaunchd = Number(m[2]) === 1;
    entry.processMetadata = "OS_COMM_OBSERVED_NOT_BINARY_OR_SERVICE_ATTESTATION";
    const cwd = probe("/usr/sbin/lsof", ["-nP", "-a", "-p", String(row.pid),
      "-u", String(host.uid), "-d", "cwd,txt", "-F", "pufn"]);
    // Selected process only. Text mappings may include libraries: name matches
    // are supporting classifications, never executable identity or attestation.
    const metadata = fileMetadata(cwd.text, row.pid, host.uid, home);
    if (!metadata) {
      entry.cwdReason = cwd.reason || "FILE_METADATA_NOT_CORRELATED"; continue;
    }
    Object.assign(entry, metadata);
    if (entry.executableClass === "OTHER" && metadata.textMappingNameClasses.length === 1) {
      entry.executableClass = metadata.textMappingNameClasses[0];
      entry.executableClassBasis = "SINGLE_ALLOWLISTED_TEXT_MAPPING_FILENAME_NOT_ATTESTATION";
    } else if (metadata.textMappingNameClasses.length > 1 ||
        (entry.executableClass !== "OTHER" && metadata.textMappingNameClasses.length === 1 &&
         metadata.textMappingNameClasses[0] !== entry.executableClass)) {
      entry.classificationConflict = true;
      entry.executableClass = "AMBIGUOUS";
      entry.executableClassBasis = "CONFLICTING_METADATA_NOT_IDENTITY";
    }
  }
  const final = probe("/usr/sbin/lsof", listenerArgs, true);
  const after = final.text === undefined ? null : parseListeners(final.text);
  const key = list => JSON.stringify(list.map(r => [r.pid, r.uid]).sort((a, b) => a[0] - b[0]));
  result.listenerSetRecheck = after === null ? "UNKNOWN" : key(rows) === key(after) ? "UNCHANGED_OBSERVED" : "CHANGED_PRESERVE";
  if (!after) result.recheckReason = final.reason || "LISTENER_RECORDS_INVALID";
  result.commandsAttempted = attempted;
  result.observation = "READ_ONLY_OS_METADATA_COLLECTION_COMPLETED";
  result.correlationLimits = "NON_ATOMIC_SNAPSHOTS_PID_REUSE_AND_BINARY_IDENTITY_NOT_EXCLUDED";
  return result;
}
module.exports = { collect, parseListeners, fileMetadata };
if (require.main === module) { console.log(JSON.stringify(collect())); process.exitCode = 20; }
