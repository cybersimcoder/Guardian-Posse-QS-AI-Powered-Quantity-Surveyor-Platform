"use strict";
// Backup-only: no launcher installation, lifecycle apply, credential or journal reads.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), { pathToFileURL } = require("node:url");
const { plistValue } = require("./mac-nucleus-publisher-readonly.cjs");
const { collect, LIFECYCLE_FILES, INSTALLED_START_HASH } = require("./mac-telemetry-activation-preflight.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const fail = code => { throw Object.assign(Error(code), { code }); };
const RECOVERY_ID = "hosted-mirror-launcher-baseline";
async function backup({ home = os.homedir(), runtimeRoot, discover = plistValue, lifecycleHashes,
  expectedStartHash = INSTALLED_START_HASH, rehearsal = collect,
  loadLifecycle = file => import(pathToFileURL(file).href),
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) } } = {}) {
  const result = { schema: "gp.mac.telemetry.recovery-backup.v1", filesWritten: false,
    filesystemWriteAttempted: false, backupCreated: false, backupVerified: false,
    launcherChanged: false, startupRegistrationsChanged: false, servicesChanged: false,
    keychainAccessed: false, journalContentsRead: false, telemetrySent: false,
    activationAuthorized: false, downtimeAuthorized: false, productionReady: false };
  let stage = "NATIVE_HOST";
  try {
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
    stage = "INSTALLATION_AND_READ_ONLY_PREFLIGHT";
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
    read(plist);
    const root = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
    confined(path.join(root, "placeholder")); directory(root);
    const preflight = await rehearsal({ home, runtimeRoot: root, lifecycleHashes,
      expectedStartHash, host, loadLifecycle });
    const code = value => typeof value === "string" && /^[A-Z][A-Z0-9_]{0,99}$/.test(value) ? value : "UNVERIFIED";
    result.preflight = { status: code(preflight.status),
      blockers: Array.isArray(preflight.blockers) ? preflight.blockers.slice(0, 20).map(code) : ["UNVERIFIED"],
      ...(preflight.reason ? { reason: code(preflight.reason) } : {}) };
    if (preflight.status !== "READ_ONLY_ACTIVATION_PREFLIGHT" ||
        !Array.isArray(preflight.blockers) || preflight.blockers.length)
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
    function registrations() {
      // inspectAgents binds plist bytes, selected installation, loaded state and live process identity.
      const agents = lifecycle.inspectAgents(root, { home, platform: host.platform });
      if (!Array.isArray(agents) || agents.length < 1 || agents.length > 2 ||
          new Set(agents.map(a => a.label)).size !== agents.length ||
          !agents.some(a => a.label === "com.guardianposse.hub" && a.loaded === true))
        fail("OWNED_STARTUP_REGISTRATIONS_REQUIRED");
      return agents.map(agent => {
        if (!["com.guardianposse.hub", "com.guardianposse.tray"].includes(agent.label) ||
            agent.file !== path.join(home, "Library/LaunchAgents", agent.label + ".plist"))
          fail("UNRECOGNIZED_STARTUP_REGISTRATION");
        const source = read(agent.file);
        if (hash(source.bytes) !== agent.digest || source.st.dev !== agent.dev || source.st.ino !== agent.ino)
          fail("STARTUP_REGISTRATION_CHANGED");
        return { ...source, file: agent.file, name: agent.label + ".original.plist",
          label: agent.label, loaded: agent.loaded === true };
      });
    }
    stage = "CAPTURE_UNCHANGED_SOURCES";
    const launcherFile = path.join(root, "scripts/offline/start.sh");
    const launcher = { ...read(launcherFile), file: launcherFile, name: "start.original.sh" };
    if (hash(launcher.bytes) !== expectedStartHash) fail("INSTALLED_LAUNCHER_CHANGED");
    const agents = registrations(), sources = [launcher, ...agents];
    const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry");
    confined(path.join(telemetry, "placeholder")); directory(telemetry, true);
    const base = path.join(telemetry, "activation"), recovery = path.join(base, RECOVERY_ID);
    stage = "EXCLUSIVE_PRIVATE_BACKUP";
    try { directory(base, true); }
    catch (e) {
      if (e.code !== "ENOENT") throw e;
      result.filesystemWriteAttempted = true;
      fs.mkdirSync(base, { mode: 0o700 }); result.filesWritten = true; directory(base, true);
    }
    // A repeated invocation never overwrites, resumes, deletes or blesses an older/partial backup.
    try { fs.lstatSync(recovery); fail("RECOVERY_ALREADY_EXISTS_NO_OVERWRITE"); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
    result.recoveryId = RECOVERY_ID;
    result.filesystemWriteAttempted = true;
    fs.mkdirSync(recovery, { mode: 0o700 }); result.filesWritten = true; directory(recovery, true);
    function exclusive(name, bytes) {
      const file = path.join(recovery, name);
      confined(file); directory(base, true); directory(recovery, true);
      result.filesystemWriteAttempted = true;
      const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT |
        fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
      result.filesWritten = true; result.backupCreated = true;
      try { fs.fchmodSync(fd, 0o600); fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); }
      finally { fs.closeSync(fd); }
      if (hash(read(file, true).bytes) !== hash(bytes)) fail("BACKUP_CHECKSUM_MISMATCH");
    }
    for (const source of sources) exclusive(source.name, source.bytes);
    const metadata = JSON.stringify({ schema: "gp.mac.telemetry.recovery-manifest.v1",
      runtimeRoot: root, recoveryId: RECOVERY_ID,
      files: sources.map(source => ({ source: source.file, backup: source.name,
        sha256: hash(source.bytes), originalMode: source.st.mode & 0o7777,
        originalUid: source.st.uid, originalGid: source.st.gid,
        ...(source.label ? { label: source.label, loaded: source.loaded } : {}) })),
      scope: "Launcher and startup registration recovery only; no keys, counters or queues." }, null, 2) + "\n";
    exclusive("recovery.json", metadata);
    stage = "FINAL_SOURCE_AND_BACKUP_REVALIDATION";
    noOperation(); validateGraph();
    const currentAgents = registrations();
    if (JSON.stringify(currentAgents.map(a => [a.label, a.loaded])) !==
        JSON.stringify(agents.map(a => [a.label, a.loaded]))) fail("STARTUP_SET_CHANGED");
    for (const source of sources) {
      const current = read(source.file);
      if (hash(current.bytes) !== hash(source.bytes) ||
          ["dev", "ino", "uid", "gid", "mode", "nlink", "size", "mtimeMs", "ctimeMs"]
            .some(key => current.st[key] !== source.st[key])) fail("SOURCE_CHANGED_DURING_BACKUP");
      if (hash(read(path.join(recovery, source.name), true).bytes) !== hash(source.bytes))
        fail("BACKUP_CHECKSUM_MISMATCH");
    }
    directory(telemetry, true); directory(base, true); directory(recovery, true);
    if (hash(read(path.join(recovery, "recovery.json"), true).bytes) !== hash(metadata))
      fail("BACKUP_MANIFEST_CHANGED");
    for (const folder of [recovery, base, telemetry]) {
      const dirfd = fs.openSync(folder, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try { fs.fsyncSync(dirfd); } finally { fs.closeSync(dirfd); }
    }
    result.backupVerified = true;
    return { ...result, status: "RECOVERY_BACKUP_VERIFIED_NOT_ACTIVATED",
      launcherSha256: hash(launcher.bytes), originalLauncherMode: (launcher.st.mode & 0o7777).toString(8),
      startupRegistrations: agents.map(a => ({ label: a.label, loaded: a.loaded, sha256: hash(a.bytes) })),
      note: "Keep recovery material private on this Mac. No launcher edit, downtime or activation is authorized." };
  } catch (e) {
    return { ...result, status: "STOPPED_RECOVERY_BACKUP", stage,
      reason: /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code : "RECOVERY_BACKUP_UNVERIFIED",
      note: "Preserve any existing or partial backup. Do not delete, retry, restore or restart to force success." };
  }
}
module.exports = { backup, RECOVERY_ID };
