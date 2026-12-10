"use strict";
// Metadata-only observer. No file bodies, subprocesses, imports of ML packages,
// HTTP, database access, model hashing/loading, signing, installation or writes.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const SCHEMA = "gp.mac.training-preflight-readonly.v1";
const USAGE = "node mac-training-preflight-readonly.cjs [--model-root ABSOLUTE_DIRECTORY] [--site-packages ABSOLUTE_DIRECTORY] [--python-binary ABSOLUTE_FILE]";
const MAX_ENTRIES = 2048;
function parseArgs(args) {
  const options = {}, names = { "--model-root": "modelRoot", "--site-packages": "sitePackages", "--python-binary": "pythonBinary" };
  if (args.length === 1 && args[0] === "--help") return { help: true };
  for (let i = 0; i < args.length; i += 2) {
    const key = Object.hasOwn(names, args[i]) ? names[args[i]] : undefined, value = args[i + 1];
    if (!key || options[key] !== undefined || typeof value !== "string" || !value ||
        !path.isAbsolute(value) || value.length > 2048 || /[\x00-\x1f\x7f\\]/.test(value) ||
        path.resolve(value) !== value || value.split("/").some(p => p === "." || p === "..")) {
      throw Error("INVALID_ARGUMENTS");
    }
    options[key] = value;
  }
  return options;
}
function collect(options = {}, deps = {}) {
  const io = deps.fs || fs, system = deps.os || os;
  const host = deps.host || { platform: process.platform, arch: process.arch,
    node: process.versions.node, uid: process.getuid?.() };
  // Validate library inputs too; CLI validation is not the only boundary.
  const flat = [];
  for (const [key, value] of Object.entries(options)) {
    if (!["modelRoot", "sitePackages", "pythonBinary"].includes(key)) throw Error("INVALID_ARGUMENTS");
    const name = { modelRoot: "--model-root", sitePackages: "--site-packages", pythonBinary: "--python-binary" }[key];
    if (!name) throw Error("INVALID_ARGUMENTS");
    flat.push(name, value);
  }
  options = parseArgs(flat);
  const result = {
    schema: SCHEMA, status: "NOT_READY", observation: "NOT_COMPLETED",
    evidenceKind: "UNSIGNED_LOCAL_METADATA_NOT_TARGET_ATTESTATION",
    observedAt: (deps.now || (() => new Date().toISOString()))(),
    host: { platform: ["darwin", "linux", "win32"].includes(host.platform) ? host.platform : "other",
      processArchitecture: ["arm64", "x64"].includes(host.arch) ? host.arch : "other",
      nodeVersion: /^\d+\.\d+\.\d+$/.test(host.node || "") ? host.node : null },
    checks: {}, blockers: [], unverifiedGates: [
      "Source rights, classification, retention and intended-use approval",
      "Human review of corpus answers and independent evaluation cases",
      "Allowlisted base-model identity and exact staged weight bytes",
      "Executable Python, MLX import compatibility and Metal runtime operation",
      "Memory, disk, batch size and workload-specific capacity qualification",
      "Independently pinned target identity, authorization and governed run plan",
      "Training execution, signed receipt and post-training output evaluation",
      "Tested rollback and separately authorized model activation",
      "Installed Jacob/Kojie versions, collection and receipt delivery"
    ],
    safety: { observerFilesystemWrites: false, fileBodiesRead: false,
      applicationConfigurationRead: false, environmentValuesEmitted: false,
      credentialValuesRequestedOrEmitted: false, modelDirectoriesAutoDiscovered: false,
      applicationCodeExecuted: false, subprocessesStarted: false, httpRequests: false,
      databaseQueries: false, modelLoadedOrDownloaded: false, trainingStarted: false,
      signingKeysAccessed: false, servicesChanged: false, packagesInstalled: false },
    reportStorage: "STDOUT_ONLY_OPERATOR_MAY_EXPLICITLY_REDIRECT",
    productionReady: false, trainingAuthorized: false
  };
  function check(name, status) {
    result.checks[name] = status;
    if (status !== "OBSERVED") result.blockers.push(`${name}:${status}`);
    return status === "OBSERVED";
  }
  const native = host.platform === "darwin" && host.arch === "arm64";
  const ordinaryUser = Number.isInteger(host.uid) && host.uid > 0;
  check("nativeAppleSiliconNodeProcess", native ? "OBSERVED" : "UNSUPPORTED_PROCESS");
  check("ordinaryOperatorNotRoot", ordinaryUser ? "OBSERVED" : "BLOCKED");
  check("node22OrNewerNotToolchainQualification", result.host.nodeVersion &&
    Number(host.node.split(".")[0]) >= 22 ? "OBSERVED" : "UNSUPPORTED_OR_UNKNOWN");
  if (!native || !ordinaryUser) {
    result.observation = "STOPPED_BEFORE_FILESYSTEM_INSPECTION";
    return result;
  }
  function errorStatus(error) {
    return ({ ENOENT: "MISSING", ENOTDIR: "WRONG_TYPE", EACCES: "ACCESS_DENIED",
      EPERM: "ACCESS_DENIED", ELOOP: "SYMLINK_REFUSED" })[error?.code] || "UNKNOWN";
  }
  // Parent checks are metadata only. Never chmod, follow links or repair paths.
  function metadata(file, kind, executable = false) {
    try {
      const components = file.split("/").filter(Boolean);
      if (components.length > 64) return "PATH_TOO_DEEP";
      let current = "/";
      for (let i = -1; i < components.length; i++) {
        if (i >= 0) current = path.join(current, components[i]);
        const s = io.lstatSync(current);
        if (s.isSymbolicLink()) return "SYMLINK_REFUSED";
        const final = i === components.length - 1;
        if (!(s.uid === 0 || s.uid === host.uid) || (s.mode & 0o022)) return "UNSAFE_METADATA";
        if ((!final || kind === "directory") ? !s.isDirectory() : !s.isFile()) return "WRONG_TYPE";
        if (final && executable && !(s.mode & 0o111)) return "NOT_EXECUTABLE";
      }
      return "OBSERVED";
    } catch (error) { return errorStatus(error); }
  }
  try {
    const bytes = system.totalmem();
    result.totalMemoryGiB = Number.isSafeInteger(bytes) && bytes > 0 ? Math.floor(bytes / 1024 ** 3) : null;
  } catch { result.totalMemoryGiB = null; }
  check("totalMemorySnapshotNotCapacityAcceptance", result.totalMemoryGiB === null ? "UNKNOWN" : "OBSERVED");
  let home;
  try { home = system.homedir(); } catch { /* no private exception text */ }
  const homeValid = typeof home === "string" && path.isAbsolute(home) && home.length <= 2048 &&
    !/[\x00-\x1f\x7f\\]/.test(home) && path.resolve(home) === home;
  if (check("homeVolumeMetadata", homeValid ? metadata(home, "directory") : "UNKNOWN")) {
    try {
      const s = io.statfsSync(home, { bigint: true });
      const available = BigInt(s.bavail) * BigInt(s.bsize);
      if (available < 0n || available > BigInt(Number.MAX_SAFE_INTEGER)) throw Error("UNKNOWN");
      result.homeVolumeAvailableGiB = Number(available / (1024n ** 3n));
      check("freeSpaceSnapshotNotModelSizing", "OBSERVED");
    } catch { check("freeSpaceSnapshotNotModelSizing", "UNKNOWN"); }
  }
  if (!options.modelRoot) check("selectedModelDirectory", "NOT_SELECTED");
  else if (check("selectedModelDirectory", metadata(options.modelRoot, "directory"))) {
    result.modelFileMetadata = {};
    for (const name of ["config.json", "tokenizer_config.json", "model.safetensors", "model.safetensors.index.json"]) {
      result.modelFileMetadata[name] = metadata(path.join(options.modelRoot, name), "file");
    }
    check("modelConfigFileMetadata", result.modelFileMetadata["config.json"]);
    check("knownSafetensorsLayoutMetadata",
      ["model.safetensors", "model.safetensors.index.json"].some(n => result.modelFileMetadata[n] === "OBSERVED")
        ? "OBSERVED" : "UNESTABLISHED_LAYOUT_NOT_PROOF_OF_CORRUPTION");
  }
  check("selectedPythonBinaryMetadata", options.pythonBinary
    ? metadata(options.pythonBinary, "file", true) : "NOT_SELECTED");
  result.pythonExecution = "NOT_ATTEMPTED_NO_STARTUP_HOOKS_OR_INSTALL_PROMPTS";
  result.mlxRuntimeExecution = "NOT_ATTEMPTED_NO_IMPORTS_OR_GPU_INITIALIZATION";
  if (!options.sitePackages) check("selectedSitePackagesDirectory", "NOT_SELECTED");
  else if (check("selectedSitePackagesDirectory", metadata(options.sitePackages, "directory"))) {
    let directory;
    try {
      const versions = { mlx: [], mlx_lm: [] };
      directory = io.opendirSync(options.sitePackages);
      let entry, count = 0;
      while ((entry = directory.readSync()) !== null && count < MAX_ENTRIES) {
        count++;
        const match = /^(mlx|mlx_lm)-(\d+\.\d+(?:\.\d+)?(?:[a-z]\d+)?)\.dist-info$/.exec(entry.name);
        if (match && versions[match[1]].length < 2) {
          const state = metadata(path.join(options.sitePackages, entry.name), "directory");
          versions[match[1]].push({ version: match[2], metadata: state });
        }
      }
      const complete = entry === null;
      result.packageScan = complete ? "COMPLETE_ONE_DIRECTORY_METADATA_ONLY" : "BOUND_REACHED";
      result.packageMetadata = {};
      for (const name of ["mlx", "mlx_lm"]) {
        const rows = versions[name];
        const state = !complete ? "INCOMPLETE_SCAN" : rows.length > 1 ? "AMBIGUOUS_METADATA"
          : rows.length === 0 ? "NOT_OBSERVED" : rows[0].metadata !== "OBSERVED"
            ? rows[0].metadata : metadata(path.join(options.sitePackages, name), "directory");
        result.packageMetadata[name] = { version: complete && rows.length === 1 && state === "OBSERVED"
          ? rows[0].version : null, status: state, runtimeUsable: "NOT_TESTED" };
        check(`${name}PackageMetadataOnly`, state);
      }
    } catch (error) { check("packageMetadataInspection", errorStatus(error)); }
    finally { try { directory?.closeSync(); } catch { check("packageMetadataClose", "UNKNOWN"); } }
  }
  result.observation = "METADATA_OBSERVATION_COMPLETED_NOT_TRAINING_ACCEPTANCE";
  return result;
}
module.exports = { collect, parseArgs, SCHEMA, USAGE, MAX_ENTRIES };
if (require.main === module) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) console.log(USAGE);
    else { console.log(JSON.stringify(collect(options), null, 2)); process.exitCode = 2; }
  } catch {
    console.log(JSON.stringify({ schema: SCHEMA, status: "NOT_READY",
      error: "PREFLIGHT_STOPPED_INVALID_ARGUMENTS_OR_UNEXPECTED_ERROR",
      productionReady: false, trainingAuthorized: false }));
    process.exitCode = 64;
  }
}
