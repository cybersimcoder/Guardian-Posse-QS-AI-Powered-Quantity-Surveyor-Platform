"use strict";
// Separately approved source repair only. Never imports the installed controller.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { plistValue } = require("./mac-nucleus-publisher-readonly.cjs");
const TARGET = "scripts/offline/lifecycle/listeners.mjs";
const OLD_HASH = "2acdf26338e8a32b137b4c107e3f845c55fd37576014eacd7cf5d6e04e6970ca";
const NEW_HASH = "ce8c9da55cbfc58388790b7349d22292313cfa7bc7b33b65794cbc430ac1ea54";
const START_HASH = "e39cc40dba22c6cedbea67fb2bef1611ad1bcaf9a98a874f701044d5a223e8b6";
const GRAPH = ["scripts/offline/hub-lifecycle.mjs", "scripts/offline/lifecycle/control.mjs",
  "scripts/offline/lifecycle/processes.mjs", TARGET, "scripts/offline/workflow/config.mjs"];
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const stop = code => { throw Object.assign(Error(code), { code }); };
function repair({ replacement, sourceGraph, home = os.homedir(), runtimeRoot, discover = plistValue,
  expectedStartHash = START_HASH,
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) } } = {}) {
  const result = { schema: "gp.mac.listener-parser-repair.v1", filesWritten: false,
    filesystemWriteAttempted: false, parserChanged: false, backupCreated: false,
    backupVerified: false, replacementAttempted: false, installedChecksumVerified: false,
    launcherChanged: false, servicesChanged: false, keychainAccessed: false,
    journalsAccessed: false, telemetrySent: false, activationAuthorized: false, productionReady: false };
  let stage = "NATIVE_HOST";
  try {
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.node) ||
        host.node < 22 || !Number.isInteger(host.uid) || host.uid <= 0)
      stop("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
    function directory(p, privateMode = false) {
      const s = fs.lstatSync(p);
      if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid || (s.mode & 0o022) ||
          (privateMode && (s.mode & 0o7777) !== 0o700)) stop("UNSAFE_DIRECTORY");
      return s;
    }
    directory(home);
    if (fs.realpathSync(home) !== home) stop("HOME_REDIRECTED");
    function confined(p) {
      if (!path.isAbsolute(p) || path.resolve(p) !== p || !p.startsWith(home + path.sep))
        stop("PATH_NOT_CONFINED_TO_HOME");
      let current = home;
      for (const name of path.relative(home, path.dirname(p)).split(path.sep).filter(Boolean)) {
        current = path.join(current, name); directory(current);
      }
    }
    function read(p, privateMode = false) {
      confined(p);
      const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const stat = fs.fstatSync(fd);
        if (!stat.isFile() || stat.uid !== host.uid || stat.nlink !== 1 ||
            (stat.mode & 0o7022) || stat.size > 2 * 1024 * 1024 ||
            (privateMode && (stat.mode & 0o7777) !== 0o600)) stop("UNSAFE_SOURCE_FILE");
        const bytes = fs.readFileSync(fd);
        if (bytes.length > 2 * 1024 * 1024) stop("SOURCE_SIZE_LIMIT");
        return { bytes, stat };
      } finally { fs.closeSync(fd); }
    }
    stage = "SOURCE_VALIDATION";
    if (typeof replacement !== "string" || hash(replacement) !== NEW_HASH) stop("REVIEWED_REPLACEMENT_CHANGED");
    if (!sourceGraph || Object.keys(sourceGraph).length !== GRAPH.length ||
        !GRAPH.every(file => /^[a-f0-9]{64}$/.test(sourceGraph[file] || "")) ||
        sourceGraph[TARGET] !== OLD_HASH) stop("REVIEWED_SOURCE_GRAPH_REQUIRED");
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
    confined(plist);
    const root = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
    confined(path.join(root, "placeholder")); directory(root);
    const target = path.join(root, TARGET);
    const original = read(target), originalHash = hash(original.bytes);
    function validateGraph(expectedTargetHash) {
      if (hash(read(path.join(root, "scripts/offline/start.sh")).bytes) !== expectedStartHash)
        stop("INSTALLED_LAUNCHER_CHANGED");
      for (const file of GRAPH) {
        if (hash(read(path.join(root, file)).bytes) !== (file === TARGET ? expectedTargetHash : sourceGraph[file]))
          stop("INSTALLED_SOURCE_GRAPH_CHANGED");
      }
    }
    if (![OLD_HASH, NEW_HASH].includes(originalHash)) stop("INSTALLED_PARSER_CHANGED");
    validateGraph(originalHash);
    if (originalHash === NEW_HASH) return { ...result, status: "ALREADY_REPAIRED_NO_CHANGES",
      installedChecksumVerified: true, recoveryBackupVerification: "NOT_REVALIDATED" };
    function noLifecycleOperation() {
      let p = root;
      for (const name of [".nucleus", "hub-control", "operation.lock"]) {
        p = path.join(p, name);
        try { fs.lstatSync(p); } catch (e) { if (e.code === "ENOENT") return; throw e; }
        if (name === "operation.lock") stop("LIFECYCLE_OPERATION_PRESENT");
        directory(p);
      }
    }
    noLifecycleOperation();
    stage = "SYNTAX_CHECK";
    const syntax = cp.spawnSync(process.execPath, ["--input-type=module", "--check"], {
      input: replacement, encoding: "utf8", timeout: 7000, maxBuffer: 65536,
      env: { ...process.env, NODE_OPTIONS: "", NODE_PATH: "" },
    });
    if (syntax.error || syntax.status !== 0) stop("REPLACEMENT_SYNTAX_CHECK_FAILED");
    stage = "PRIVATE_RECOVERY_BACKUP";
    const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry");
    confined(path.join(telemetry, "placeholder")); directory(telemetry, true);
    const base = path.join(telemetry, "source-repairs");
    try { directory(base, true); }
    catch (e) {
      if (e.code !== "ENOENT") throw e;
      result.filesystemWriteAttempted = true;
      fs.mkdirSync(base, { mode: 0o700 }); result.filesWritten = true; directory(base, true);
    }
    result.recoveryId = `listener-parser-${crypto.randomUUID()}`;
    const recovery = path.join(base, result.recoveryId);
    result.filesystemWriteAttempted = true;
    fs.mkdirSync(recovery, { mode: 0o700 }); result.filesWritten = true;
    if (directory(recovery, true).dev !== original.stat.dev) stop("SOURCE_AND_BACKUP_FILESYSTEM_DIFFER");
    function exclusive(file, bytes, mode, backup = false) {
      confined(file); result.filesystemWriteAttempted = true;
      const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT |
        fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, mode);
      result.filesWritten = true;
      if (backup) result.backupCreated = true;
      try { fs.writeFileSync(fd, bytes); fs.fchmodSync(fd, mode); fs.fsyncSync(fd); }
      finally { fs.closeSync(fd); }
      const verified = read(file, mode === 0o600);
      if (hash(verified.bytes) !== hash(bytes) || (verified.stat.mode & 0o7777) !== mode)
        stop("WRITTEN_FILE_VERIFICATION_FAILED");
    }
    exclusive(path.join(recovery, "listeners.original.mjs"), original.bytes, 0o600, true);
    const metadata = JSON.stringify({ schema: "gp.mac.source-repair-backup.v1", source: TARGET,
      originalSha256: OLD_HASH, replacementSha256: NEW_HASH, originalMode: original.stat.mode & 0o777 }, null, 2) + "\n";
    exclusive(path.join(recovery, "recovery.json"), metadata, 0o600);
    result.backupVerified = true;
    const staged = path.join(recovery, "listeners.candidate.mjs");
    exclusive(staged, replacement, original.stat.mode & 0o777);
    stage = "PRE_REPLACEMENT_REVALIDATION";
    confined(target); noLifecycleOperation(); validateGraph(OLD_HASH);
    const current = read(target).stat;
    for (const key of ["dev", "ino", "uid", "mode", "nlink", "size", "mtimeMs", "ctimeMs"])
      if (current[key] !== original.stat[key]) stop("INSTALLED_PARSER_IDENTITY_CHANGED");
    directory(telemetry, true); directory(base, true); directory(recovery, true);
    if (hash(read(path.join(recovery, "listeners.original.mjs"), true).bytes) !== OLD_HASH ||
        hash(read(path.join(recovery, "recovery.json"), true).bytes) !== hash(metadata))
      stop("RECOVERY_BACKUP_CHANGED");
    const stagedFile = read(staged);
    if (hash(stagedFile.bytes) !== NEW_HASH ||
        (stagedFile.stat.mode & 0o7777) !== (original.stat.mode & 0o7777))
      stop("STAGED_REPLACEMENT_CHANGED");
    stage = "ATOMIC_REPLACEMENT";
    result.replacementAttempted = true;
    fs.renameSync(staged, target); result.parserChanged = true;
    stage = "INSTALLED_VERIFICATION";
    const installed = read(target);
    if (hash(installed.bytes) !== NEW_HASH || installed.stat.uid !== original.stat.uid ||
        (installed.stat.mode & 0o7777) !== (original.stat.mode & 0o7777))
      stop("INSTALLED_REPLACEMENT_UNVERIFIED");
    result.installedChecksumVerified = true;
    return { ...result, status: "PARSER_REPAIRED_NOT_ACTIVATED" };
  } catch (e) {
    return { ...result, status: "STOPPED_SOURCE_REPAIR", stage,
      reason: /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code : "SOURCE_REPAIR_UNVERIFIED",
      note: "Preserve recovery material. Do not restart, restore or remove files to force success." };
  }
}
module.exports = { repair, TARGET, OLD_HASH, NEW_HASH, GRAPH };
