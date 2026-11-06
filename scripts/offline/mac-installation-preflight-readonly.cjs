"use strict";
// Standalone observer: no dependencies, config-body reads, SQL, HTTP or writes.
const fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const SOURCE_REFERENCE = "d822ad8615a540bb4f8da738d6a73b54e78efbf1";
const PRODUCTS = ["guardian-qs", "api-server", "guardianposse-grid", "ai-governance-evidence",
  "guardian-crm", "kojie-talent-scout", "kojie-tools", "forward-plan-engine",
  "verified-legal-ai", "sovereign-wl-composer", "lsoa-desktop-agent",
  "bfs-recruiter-guide-reference"];
function collect(deps = {}) {
  const io = deps.fs || fs, execute = deps.execute || spawnSync;
  const candidate = deps.candidateContext;
  if (candidate !== undefined && (!candidate ||
      !/^[a-f0-9]{40}$/.test(candidate.sourceCommit || "") ||
      !/^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(candidate.stageFolder || "")))
    throw Object.assign(Error("INVALID_PREFLIGHT_CANDIDATE_CONTEXT"),
      { code: "INVALID_PREFLIGHT_CANDIDATE_CONTEXT" });
  const sourceReference = candidate?.sourceCommit || SOURCE_REFERENCE;
  const host = deps.host || { platform: process.platform, arch: process.arch,
    node: process.versions.node, uid: process.getuid?.() };
  const result = { schema: "gp.mac.installation-preflight-readonly.v1",
    status: "NOT_READY", observation: "NOT_COMPLETED", sourceReference,
    sourceReferenceMeaning: candidate ? "VERIFIED_BUILD_CANDIDATE_NOT_INSTALLED_RUNTIME_OR_LIVE_MASTER"
      : "HISTORICAL_MASTER_REFERENCE_NOT_INSTALLED_RUNTIME_OR_LIVE_MASTER",
    workingHubLocationMeaning: "CONVENTIONAL_LOCATION_NOT_PROCESS_IDENTIFIED_RUNTIME",
    databaseRecovery: "NOT_QUERIED_OR_ACCEPTED_BY_THIS_CHECK",
    listenerScope: "REFERENCE_PORTS_8080_AND_18080_ONLY_NOT_ALL_APPLICATION_PORTS",
    checks: {}, blockers: [], writesPerformed: false, applicationConfigurationBodiesRead: false,
    credentialValuesRequestedOrEmitted: false, applicationCodeExecuted: false, packageManagerInvoked: false,
    httpRequests: false, databaseQueries: false, piContact: false,
    servicesChanged: false, buildOrResumeInvoked: false, productionReady: false };
  const check = (name, status) => {
    result.checks[name] = status;
    if (status !== "OBSERVED") result.blockers.push(name + ":" + status);
    return status === "OBSERVED";
  };
  if (!check("nativeAppleSiliconUser", host.platform === "darwin" && host.arch === "arm64" &&
      Number.isInteger(host.uid) && host.uid > 0 ? "OBSERVED" : "BLOCKED")) return result;
  result.nodeVersion = /^\d+\.\d+\.\d+$/.test(host.node || "") ? host.node : null;
  check("node22OrNewer", result.nodeVersion && Number(host.node.split(".")[0]) >= 22
    ? "OBSERVED" : "BLOCKED");
  const home = deps.home || process.env.HOME;
  function metadata(file, kind, privateOnly = false) {
    try {
      const s = io.lstatSync(file);
      if (s.isSymbolicLink() || s.uid !== host.uid ||
          (kind === "directory" ? !s.isDirectory() : !s.isFile()) ||
          (s.mode & (privateOnly ? 0o077 : 0o022))) return "UNSAFE";
      return "OBSERVED";
    } catch (e) { return e.code === "ENOENT" ? "MISSING" : "UNKNOWN"; }
  }
  if (typeof home !== "string" || !path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home) ||
      !check("operatorHome", metadata(home, "directory"))) return result;
  try { if (io.realpathSync(home) !== home) { check("canonicalHome", "UNSAFE"); return result; } }
  catch { check("canonicalHome", "UNKNOWN"); return result; }
  const root = path.join(home, "GuardianPosseHub");
  const rootSafe = check("workingHubDirectory", metadata(root, "directory"));
  try {
    const s = io.statfsSync(home), free = Number(s.bavail) * Number(s.bsize);
    result.freeGiB = Number.isSafeInteger(free) && free >= 0 ? Math.floor(free / 1024 ** 3) : null;
    check("minimum10GiBFree", result.freeGiB === null ? "UNKNOWN" :
      result.freeGiB >= 10 ? "OBSERVED" : "BLOCKED");
  } catch { check("minimum10GiBFree", "UNKNOWN"); }
  // Fixed labels only; no recursive scans, symlink traversal or secret-body reads.
  result.preservedLocations = {};
  for (const name of ["GuardianPosseHub-fresh", "GuardianPosseHub-codec-review",
    "GuardianPosseHub-codec-buildfix-review", "GuardianPosseHub-recovery",
    candidate?.stageFolder || "GuardianPosseHub-isolated-build.P9N64Y"])
    result.preservedLocations[name] = metadata(path.join(home, name), "directory");
  result.completedStageDisposition = "DO_NOT_REBUILD_OR_RESUME";
  const env = { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C",
    GIT_OPTIONAL_LOCKS: "0", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  function command(file, args) {
    try {
      const r = execute(file, args, { env, encoding: "utf8", timeout: 10000,
        maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] });
      if (r.error || r.signal || r.status !== 0 || typeof r.stdout !== "string") return null;
      return r.stdout.trim();
    } catch { return null; }
  }
  if (rootSafe) {
    check("offlineConfigPrivateMetadata", metadata(path.join(root, ".env.offline"), "file", true));
    const artifactRoot = path.join(root, "artifacts");
    const artifactStatus = metadata(artifactRoot, "directory");
    result.linkedProductSourceDirectories = {};
    for (const p of PRODUCTS) result.linkedProductSourceDirectories[p] = artifactStatus === "OBSERVED"
      ? metadata(path.join(artifactRoot, p), "directory") : "NOT_INSPECTED_UNSAFE_OR_MISSING_PARENT";
    const gitArgs = ["--no-pager", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null",
      "-C", root];
    const top = command("/usr/bin/git", [...gitArgs, "rev-parse", "--show-toplevel"]);
    if (check("exactWorkingCheckoutRoot", top === root ? "OBSERVED" : "UNKNOWN")) {
      const head = command("/usr/bin/git", [...gitArgs, "rev-parse", "HEAD"]);
      result.workingCheckoutCommit = /^[a-f0-9]{40}$/.test(head || "") ? head : null;
      result.workingCheckoutMatchesSourceReference = result.workingCheckoutCommit === null
        ? "UNKNOWN" : result.workingCheckoutCommit === sourceReference ? "MATCH" : "DIFFERENT_PRESERVE";
      // Worktree status can invoke repository-defined clean/process filters.
      // Identity-only observation must not execute candidate code.
      result.trackedChanges = "NOT_INSPECTED_WORKTREE_FILTERS_NOT_EXECUTED";
    }
  }
  const vault = command("/usr/bin/fdesetup", ["status"]);
  check("fileVaultStatus", vault === "FileVault is On." ? "OBSERVED" :
    vault === "FileVault is Off." ? "BLOCKED" : "UNKNOWN");
  result.listenerProfiles = {};
  for (const port of [8080, 18080]) {
    try {
      const r = execute("/usr/sbin/lsof", ["-nP", "-iTCP:" + port, "-sTCP:LISTEN", "-Fpu"],
        { env, encoding: "utf8", timeout: 10000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] });
      if (r.error || r.signal || ![0, 1].includes(r.status) || r.stderr?.trim() ||
          typeof r.stdout !== "string") throw Error("UNKNOWN");
      const text = r.stdout.trim();
      if (r.status === 1 && text) throw Error("UNKNOWN");
      if (r.status === 0 && !text) throw Error("UNKNOWN");
      const records = text ? text.split(/\r?\n/) : [];
      if (records.some(s => !/^[pu]\d+$/.test(s))) throw Error("UNKNOWN");
      const pids = records.filter(s => s[0] === "p");
      const users = records.filter(s => s[0] === "u");
      if (pids.length !== users.length || users.some(s => Number(s.slice(1)) !== host.uid))
        throw Error("UNKNOWN");
      result.listenerProfiles[port] = { status: pids.length ? "OPERATOR_LISTENER_OBSERVED" : "NONE_OBSERVED",
        processes: pids.length, configuredPortMatch: "NOT_VERIFIED", runtimeIdentity: "NOT_VERIFIED" };
    } catch { result.listenerProfiles[port] = { status: "UNKNOWN", runtimeIdentity: "NOT_VERIFIED" }; }
  }
  result.unverifiedGates = ["Original private Node/pnpm pair and pnpm 10.26.1 qualification",
    "Working-tree changes, effective ACL access and complete installed-source identity",
    candidate ? "Candidate payload audit previously reported, not repeated; release signatures unverified"
      : "Complete candidate/output inventory and independently trusted release signatures",
    "Accepted recovery and complete executable-schema review",
    "Actual launchd runtime, configured ports and loaded application identity",
    "Hub-linked application login, records, integrations and workflow acceptance",
    "Native Nucleus roundtrip plus retained PCM/governance evidence",
    "Existing Pi role identities and separately approved physical acceptance",
    "Explicit operator approval for installation, schema, activation and rollback"];
  result.blockers.push(...result.unverifiedGates);
  result.observation = "READ_ONLY_METADATA_COLLECTION_COMPLETED";
  return result;
}
module.exports = { collect, SOURCE_REFERENCE, PRODUCTS };
if (require.main === module) {
  try { console.log(JSON.stringify(collect(), null, 2)); process.exitCode = 20; }
  catch { console.error('{"status":"STOP","reason":"PREFLIGHT_OBSERVATION_FAILED","writesPerformed":false,"productionReady":false}'); process.exitCode = 21; }
}
