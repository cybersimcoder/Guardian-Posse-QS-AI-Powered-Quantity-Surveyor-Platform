"use strict";
const fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const PRODUCTS = ["guardian-qs", "api-server", "guardianposse-grid", "ai-governance-evidence",
  "guardian-crm", "kojie-talent-scout", "kojie-tools", "forward-plan-engine",
  "verified-legal-ai", "sovereign-wl-composer", "lsoa-desktop-agent",
  "bfs-recruiter-guide-reference"];

function listenerReasons(r, lines, uid) {
  const reasons = [];
  if (r.error || r.signal) reasons.push("PROBE_ERROR_OR_SIGNAL");
  if (![0, 1].includes(r.status)) reasons.push("UNEXPECTED_EXIT_STATUS");
  if (r.stderr?.trim()) reasons.push("STDERR_PRESENT");
  if (typeof r.stdout !== "string") reasons.push("STDOUT_UNAVAILABLE");
  if (r.status === 1 && lines.length) reasons.push("NONEMPTY_OUTPUT_ON_ABSENCE_EXIT");
  if (r.status === 0 && !lines.length) reasons.push("EMPTY_OUTPUT_ON_SUCCESS_EXIT");
  if (lines.some(s => !/^[pu]\d+$/.test(s))) reasons.push("UNEXPECTED_OR_MALFORMED_FIELD");
  const pids = lines.filter(s => /^p\d+$/.test(s));
  const users = lines.filter(s => /^u\d+$/.test(s));
  if (pids.length !== users.length) reasons.push("PROCESS_OWNER_COUNT_MISMATCH");
  if (users.some(s => Number(s.slice(1)) !== uid)) reasons.push("OTHER_OWNER_OBSERVED");
  return reasons;
}

function collect(deps = {}) {
  const host = deps.host || { platform: process.platform, arch: process.arch, uid: process.getuid?.() };
  const result = { schema: "gp.mac.ownership-diagnostic-readonly.v1",
    status: "NOT_READY", observation: "NOT_COMPLETED", scope: "NATIVE_METADATA_ONLY",
    writesPerformed: false, applicationCodeExecuted: false, configBodiesRead: false,
    httpRequests: false, piContact: false, databaseQueries: false, servicesChanged: false,
    buildOrResumeInvoked: false, productionReady: false,
    candidatePayloadAudit: "NOT_REPEATED", effectiveAclAccess: "NOT_VERIFIED",
    workingHubLocationMeaning: "CONVENTIONAL_LOCATION_NOT_PROCESS_IDENTIFIED_RUNTIME" };
  if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.uid) || host.uid <= 0)
    return { ...result, reason: "NATIVE_APPLE_SILICON_NORMAL_USER_REQUIRED" };
  const io = deps.fs || fs, execute = deps.execute || spawnSync, home = deps.home || process.env.HOME;
  if (typeof home !== "string" || !path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home))
    return { ...result, reason: "HOME_UNAVAILABLE" };
  function meta(file) {
    try {
      const s = io.lstatSync(file);
      const refusalReasons = [];
      if (s.isSymbolicLink()) refusalReasons.push("SYMLINK");
      if (!s.isDirectory()) refusalReasons.push("NOT_DIRECTORY");
      if (s.uid !== host.uid) refusalReasons.push("OWNER_MISMATCH");
      if (s.mode & 0o020) refusalReasons.push("GROUP_WRITABLE");
      if (s.mode & 0o002) refusalReasons.push("OTHER_WRITABLE");
      return { observed: true, directory: s.isDirectory(), symlink: s.isSymbolicLink(),
        ownerMatches: s.uid === host.uid, groupOrOtherWritable: Boolean(s.mode & 0o022),
        groupWritable: Boolean(s.mode & 0o020), otherWritable: Boolean(s.mode & 0o002),
        status: refusalReasons.length ? "UNSAFE" : "OBSERVED", refusalReasons };
    } catch (e) { return { observed: false, status: e.code === "ENOENT" ? "MISSING" : "UNKNOWN",
      reason: e.code === "ENOENT" ? "MISSING" :
        ["EACCES", "EPERM", "ENOTDIR", "ELOOP"].includes(e.code) ? e.code : "UNKNOWN" }; }
  }
  const safe = m => m.observed && m.directory && !m.symlink && m.ownerMatches && !m.groupOrOtherWritable;
  try { if (!safe(meta(home)) || io.realpathSync(home) !== home)
    return { ...result, reason: "HOME_NOT_SAFE" }; }
  catch { return { ...result, reason: "HOME_NOT_VERIFIED" }; }
  const root = path.join(home, "GuardianPosseHub"), hub = meta(root);
  result.hub = hub;
  result.artifactParent = safe(hub) ? meta(path.join(root, "artifacts")) : { reason: "PARENT_NOT_SAFE" };
  result.productDirectories = {};
  for (const name of PRODUCTS) result.productDirectories[name] = safe(result.artifactParent)
    ? meta(path.join(root, "artifacts", name)) : { status: "NOT_INSPECTED", reason: "PARENT_NOT_SAFE" };
  result.listeners = {};
  for (const port of [8080, 18080]) {
    try {
      const r = execute("/usr/sbin/lsof", ["-nP", "-iTCP:" + port, "-sTCP:LISTEN", "-Fpu"],
        { env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" },
          encoding: "utf8", timeout: 10000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] });
      const lines = typeof r.stdout === "string" ? r.stdout.trim().split(/\r?\n/).filter(Boolean) : [];
      const users = lines.filter(s => /^u\d+$/.test(s));
      const unknownReasons = listenerReasons(r, lines, host.uid);
      result.listeners[port] = {
        preflightStatus: unknownReasons.length ? "UNKNOWN" :
          r.status === 1 ? "NONE_OBSERVED" : "OPERATOR_LISTENER_OBSERVED",
        unknownReasons,
        exitStatus: Number.isInteger(r.status) ? r.status : null,
        errorOrSignal: Boolean(r.error || r.signal), stderrPresent: Boolean(r.stderr?.trim()),
        fieldCodes: [...new Set(lines.map(s => /^[a-zA-Z]/.test(s) ? s[0] : "?"))].sort(),
        processCount: lines.filter(s => /^p\d+$/.test(s)).length,
        ownerFields: users.length, otherOwnerObserved: users.some(s => Number(s.slice(1)) !== host.uid),
        runtimeIdentity: "NOT_VERIFIED",
      };
    } catch { result.listeners[port] = { preflightStatus: "UNKNOWN",
      reason: "PROBE_UNAVAILABLE", runtimeIdentity: "NOT_VERIFIED" }; }
  }
  result.observation = "READ_ONLY_METADATA_COLLECTION_COMPLETED";
  return result;
}
module.exports = { collect, PRODUCTS };
if (require.main === module) {
  console.log(JSON.stringify(collect()));
  process.exitCode = 20;
}
