"use strict";
// Explicitly approved source edit only; never executes a launcher or lifecycle apply action.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { plistValue } = require("./mac-nucleus-publisher-readonly.cjs");
const { collect, candidate, LIFECYCLE_FILES, INSTALLED_START_HASH } = require("./mac-telemetry-activation-preflight.cjs");
const CANDIDATE_HASH = "eef8f36806321439733f3b071ecf9bd3780b39d661aa987a21673949d0db9c6a";
const HUB_PLIST_HASH = "1651b8a527f8fb5bdceea20181b7cd6dfa42c527e09f8c2b342a400d5941ffb4";
const RECOVERY_ID = "hosted-mirror-launcher-baseline";
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const fail = code => { throw Object.assign(Error(code), { code }); };
async function edit({ approval, home = os.homedir(), runtimeRoot, discover = plistValue, lifecycleHashes,
  expectedStartHash = INSTALLED_START_HASH, expectedCandidateHash = CANDIDATE_HASH,
  expectedPlistHash = HUB_PLIST_HASH, rehearsal = collect,
  loadLifecycle = file => import(pathToFileURL(file).href),
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) } } = {}) {
  const result = { schema: "gp.mac.telemetry.launcher-edit.v1", filesWritten: false,
    filesystemWriteAttempted: false, launcherEditAuthorized: approval === "LAUNCHER_EDIT_ONLY",
    launcherChanged: false, installedChecksumVerified: false, backupReverified: false,
    startupRegistrationsChanged: false, servicesChanged: false, keychainAccessed: false,
    journalContentsRead: false, telemetrySent: false, downtimeAuthorized: false,
    activationAuthorized: false, productionReady: false };
  let stage = "EXPLICIT_EDIT_APPROVAL";
  try {
    if (!result.launcherEditAuthorized) fail("EXPLICIT_LAUNCHER_EDIT_APPROVAL_REQUIRED");
    stage = "NATIVE_HOST";
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.node) ||
        host.node < 22 || !Number.isInteger(host.uid) || host.uid <= 0)
      fail("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
    function directory(file, privateMode = false) {
      const st = fs.lstatSync(file);
      if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== host.uid || (st.mode & 0o7022) ||
          (privateMode && (st.mode & 0o7777) !== 0o700)) fail("UNSAFE_DIRECTORY");
      return st;
    }
    directory(home);
    if (fs.realpathSync(home) !== home) fail("HOME_REDIRECTED");
    function confined(file) {
      if (!path.isAbsolute(file) || path.resolve(file) !== file || !file.startsWith(home + path.sep))
        fail("PATH_NOT_CONFINED_TO_HOME");
      let current = home;
      for (const part of path.relative(home, path.dirname(file)).split(path.sep).filter(Boolean)) {
        current = path.join(current, part); directory(current);
      }
    }
    function read(file, privateMode = false) {
      confined(file);
      const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const st = fs.fstatSync(fd);
        if (!st.isFile() || st.uid !== host.uid || st.nlink !== 1 || (st.mode & 0o7022) ||
            st.size > 2 * 1024 * 1024 || (privateMode && (st.mode & 0o7777) !== 0o600))
          fail("UNSAFE_SOURCE_FILE");
        const bytes = fs.readFileSync(fd);
        if (bytes.length > 2 * 1024 * 1024) fail("SOURCE_SIZE_LIMIT");
        return { bytes, st };
      } finally { fs.closeSync(fd); }
    }
    stage = "UNCHANGED_INSTALLATION";
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
    if (hash(read(plist).bytes) !== expectedPlistHash) fail("STARTUP_REGISTRATION_CHANGED");
    const root = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
    confined(path.join(root, "placeholder")); directory(root);
    const launcherFile = path.join(root, "scripts/offline/start.sh"), original = read(launcherFile);
    if (hash(original.bytes) !== expectedStartHash) fail("INSTALLED_LAUNCHER_CHANGED_OR_ALREADY_EDITED");
    if ((original.st.mode & 0o7777) !== 0o755) fail("REVIEWED_LAUNCHER_MODE_CHANGED");
    const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry");
    const proposed = candidate(original.bytes.toString("utf8"), path.join(telemetry, "mirrors"), expectedStartHash);
    if (hash(proposed) !== expectedCandidateHash) fail("REVIEWED_CANDIDATE_CHANGED");
    stage = "FRESH_READ_ONLY_PREFLIGHT";
    const preview = await rehearsal({ home, runtimeRoot: root, lifecycleHashes, expectedStartHash, host, loadLifecycle });
    const code = value => typeof value === "string" && /^[A-Z][A-Z0-9_]{0,99}$/.test(value) ? value : "UNVERIFIED";
    result.preflight = { status: code(preview.status),
      blockers: Array.isArray(preview.blockers) ? preview.blockers.slice(0, 20).map(code) : ["UNVERIFIED"],
      ...(preview.reason ? { reason: code(preview.reason) } : {}) };
    if (preview.status !== "READ_ONLY_ACTIVATION_PREFLIGHT" || !Array.isArray(preview.blockers) ||
        preview.blockers.length || preview.launcher?.candidateSha256 !== expectedCandidateHash)
      fail("FRESH_READ_ONLY_PREFLIGHT_REQUIRED");
    function noOperation() {
      let current = root;
      for (const part of [".nucleus", "hub-control", "operation.lock"]) {
        current = path.join(current, part);
        try { fs.lstatSync(current); } catch (e) { if (e.code === "ENOENT") return; throw e; }
        if (part === "operation.lock") fail("LIFECYCLE_OPERATION_PRESENT");
        directory(current);
      }
    }
    function validateGraph() {
      if (!lifecycleHashes || Object.keys(lifecycleHashes).length !== LIFECYCLE_FILES.length ||
          !LIFECYCLE_FILES.every(file => /^[a-f0-9]{64}$/.test(lifecycleHashes[file] || "")))
        fail("LIFECYCLE_MANIFEST_REQUIRED");
      for (const file of LIFECYCLE_FILES)
        if (hash(read(path.join(root, file)).bytes) !== lifecycleHashes[file])
          fail("INSTALLED_LIFECYCLE_REQUIRES_REVIEW");
    }
    noOperation(); validateGraph();
    const lifecycle = await loadLifecycle(path.join(root, LIFECYCLE_FILES[0]));
    function registration() {
      const agents = lifecycle.inspectAgents(root, { home, platform: host.platform });
      if (!Array.isArray(agents) || agents.length !== 1 || agents[0].label !== "com.guardianposse.hub" ||
          agents[0].loaded !== true || agents[0].file !== plist)
        fail("REVIEWED_STARTUP_SET_CHANGED");
      const current = read(plist), agent = agents[0];
      if (hash(current.bytes) !== expectedPlistHash || agent.digest !== expectedPlistHash ||
          current.st.dev !== agent.dev || current.st.ino !== agent.ino)
        fail("STARTUP_REGISTRATION_CHANGED");
      return current;
    }
    const startup = registration();
    stage = "PRIVATE_RECOVERY_REVALIDATION";
    const base = path.join(telemetry, "activation"), recovery = path.join(base, RECOVERY_ID);
    function verifyBackup() {
      confined(path.join(recovery, "placeholder"));
      for (const folder of [telemetry, base, recovery]) directory(folder, true);
      const raw = read(path.join(recovery, "recovery.json"), true);
      let manifest;
      try { manifest = JSON.parse(raw.bytes); } catch { fail("RECOVERY_MANIFEST_INVALID"); }
      if (manifest.schema !== "gp.mac.telemetry.recovery-manifest.v1" || manifest.runtimeRoot !== root ||
          manifest.recoveryId !== RECOVERY_ID || !Array.isArray(manifest.files) || manifest.files.length !== 2)
        fail("RECOVERY_MANIFEST_BINDING_CHANGED");
      for (const [source, sourceFile, name, digest, label] of [
        [original, launcherFile, "start.original.sh", expectedStartHash, null],
        [startup, plist, "com.guardianposse.hub.original.plist", expectedPlistHash, "com.guardianposse.hub"],
      ]) {
        const rows = manifest.files.filter(row => row.source === sourceFile && row.backup === name);
        if (rows.length !== 1 || rows[0].sha256 !== digest || rows[0].originalMode !== (source.st.mode & 0o7777) ||
            rows[0].originalUid !== source.st.uid || rows[0].originalGid !== source.st.gid ||
            (label && (rows[0].label !== label || rows[0].loaded !== true)) ||
            hash(read(path.join(recovery, name), true).bytes) !== digest)
          fail("RECOVERY_BACKUP_BINDING_CHANGED");
      }
      return hash(raw.bytes);
    }
    const manifestHash = verifyBackup(); result.backupReverified = true;
    stage = "BASH_SYNTAX_ONLY";
    const syntax = cp.spawnSync("/bin/bash", ["-n"], { input: proposed, encoding: "utf8",
      timeout: 7000, maxBuffer: 65536, env: { PATH: "/usr/bin:/bin", HOME: home },
      stdio: ["pipe", "pipe", "pipe"] });
    if (syntax.error || syntax.status !== 0) fail("CANDIDATE_BASH_SYNTAX_FAILED");
    stage = "EXCLUSIVE_CANDIDATE_STAGING";
    const staging = path.join(base, "launcher-edit-only");
    try { fs.lstatSync(staging); fail("EDIT_STAGING_ALREADY_EXISTS_NO_OVERWRITE"); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
    result.filesystemWriteAttempted = true;
    fs.mkdirSync(staging, { mode: 0o700 }); result.filesWritten = true;
    if (directory(staging, true).dev !== original.st.dev) fail("STAGING_AND_SOURCE_FILESYSTEM_DIFFER");
    const staged = path.join(staging, "start.candidate.sh"); confined(staged);
    const fd = fs.openSync(staged, fs.constants.O_WRONLY | fs.constants.O_CREAT |
      fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    try {
      fs.writeFileSync(fd, proposed);
      const st = fs.fstatSync(fd);
      if (st.uid !== original.st.uid || st.gid !== original.st.gid) fs.fchownSync(fd, original.st.uid, original.st.gid);
      fs.fchmodSync(fd, original.st.mode & 0o7777); fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    stage = "IMMEDIATE_PRE_EDIT_REVALIDATION";
    noOperation(); validateGraph(); registration();
    if (verifyBackup() !== manifestHash) fail("RECOVERY_MANIFEST_CHANGED");
    function unchanged(file, captured) {
      const current = read(file);
      if (hash(current.bytes) !== hash(captured.bytes) ||
          ["dev", "ino", "uid", "gid", "mode", "nlink", "size", "mtimeMs", "ctimeMs"]
            .some(key => current.st[key] !== captured.st[key])) fail("SOURCE_CHANGED_DURING_STAGING");
    }
    unchanged(launcherFile, original); unchanged(plist, startup);
    directory(staging, true);
    const ready = read(staged);
    if (hash(ready.bytes) !== expectedCandidateHash || ready.st.uid !== original.st.uid ||
        ready.st.gid !== original.st.gid || (ready.st.mode & 0o7777) !== (original.st.mode & 0o7777))
      fail("STAGED_CANDIDATE_UNVERIFIED");
    stage = "ATOMIC_LAUNCHER_EDIT";
    fs.renameSync(staged, launcherFile); result.launcherChanged = true;
    stage = "INSTALLED_SOURCE_VERIFICATION";
    const installed = read(launcherFile);
    if (hash(installed.bytes) !== expectedCandidateHash || installed.st.uid !== original.st.uid ||
        installed.st.gid !== original.st.gid || (installed.st.mode & 0o7777) !== (original.st.mode & 0o7777))
      fail("INSTALLED_LAUNCHER_UNVERIFIED");
    unchanged(plist, startup);
    if (verifyBackup() !== manifestHash) fail("RECOVERY_MANIFEST_CHANGED");
    for (const folder of [path.dirname(launcherFile), staging, base]) {
      const dirfd = fs.openSync(folder, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try { fs.fsyncSync(dirfd); } finally { fs.closeSync(dirfd); }
    }
    result.installedChecksumVerified = true;
    return { ...result, status: "LAUNCHER_EDIT_VERIFIED_NO_RESTART",
      originalSha256: expectedStartHash, installedSha256: expectedCandidateHash,
      preservedLauncherMode: (original.st.mode & 0o7777).toString(8),
      note: "No restart was requested. The setting applies on a later publisher start, including an automatic start. Live delivery and RTOS are not verified." };
  } catch (e) {
    return { ...result, status: "STOPPED_LAUNCHER_EDIT", stage,
      reason: /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code : "LAUNCHER_EDIT_UNVERIFIED",
      note: "Preserve recovery and staging material. No automatic rollback, retry or restart. Report whether launcherChanged is true." };
  }
}
module.exports = { edit, CANDIDATE_HASH, HUB_PLIST_HASH };
