"use strict";
// Read-only rehearsal: candidate launcher remains in memory; lifecycle status
// is called only after every installed lifecycle dependency matches its pin.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), { pathToFileURL } = require("node:url");
const { plistValue, publicIdentity } = require("./mac-nucleus-publisher-readonly.cjs");
const { collect: inspectSettings } = require("./mac-nucleus-settings-readonly.cjs");
const LIFECYCLE_FILES = ["scripts/offline/hub-lifecycle.mjs",
  "scripts/offline/lifecycle/control.mjs", "scripts/offline/lifecycle/processes.mjs",
  "scripts/offline/lifecycle/listeners.mjs", "scripts/offline/workflow/config.mjs"];
const INSTALLED_START_HASH = "e39cc40dba22c6cedbea67fb2bef1611ad1bcaf9a98a874f701044d5a223e8b6";
const ROLE_HASH = "38db42f2fe496051325b9497ee1d679c083b4b92808c06e887b2b2e2226afd94";
const PINS = {
  encoder: "1f9afcf59ab89f9c8c88e07f69a0d497035a5fa98a1b84e893825ff5482be1e1",
  decoder: "a748a2f809066089b259a42a8777dce2eeb51987ab72beedb4049bf291ca2cfe",
};
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
function fail(code) { throw Object.assign(Error(code), { code }); }
function candidate(text, mirrorRoot, expectedHash = INSTALLED_START_HASH) {
  if (digest(text) !== expectedHash) fail("INSTALLED_LAUNCHER_CHANGED");
  const found = text.match(/^_nucleus_role_env\(\) \{\n[\s\S]*?^\}/m);
  if (!found || digest(found[0]) !== ROLE_HASH) fail("ROLE_CONFIGURATION_CHANGED");
  if (!path.isAbsolute(mirrorRoot) || /[\x00-\x1f\x7f]/.test(mirrorRoot)) fail("INVALID_MIRROR_ROOT");
  const quoted = "'" + mirrorRoot.replace(/'/g, "'\\''") + "'";
  const anchor = "  export NUCLEUS_ALLOW_FILE_KEY_FALLBACK=false";
  const line = `  export NUCLEUS_TELEMETRY_MIRROR_CONFIG=${quoted}/"$role"/mirror-config.json`;
  const section = found[0].replace(anchor, anchor + "\n" + line);
  if (section === found[0]) fail("ROLE_INSERTION_ANCHOR_MISSING");
  return text.slice(0, found.index) + section + text.slice(found.index + found[0].length);
}
async function collect({ lifecycleHashes, home = os.homedir(), runtimeRoot, discover = plistValue, pins = PINS,
  expectedStartHash = INSTALLED_START_HASH, settingsInspector = inspectSettings,
  loadLifecycle = file => import(pathToFileURL(file).href),
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) } } = {}) {
  const sourceFiles = [], journals = [], blockers = [];
  const baseResult = { schema: "gp.mac.telemetry.activation-preflight.v1",
    filesWritten: false, launcherChanged: false, backupCreated: false,
    keychainAccessed: false, journalContentsRead: false, servicesChanged: false,
    telemetrySent: false, activationAuthorized: false, productionReady: false };
  let stage = "NATIVE_HOST";
  try {
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.node) ||
        host.node < 22 || !Number.isInteger(host.uid) || host.uid <= 0) fail("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
    function directory(p, privateMode = false) {
      const s = fs.lstatSync(p);
      if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid || (s.mode & 0o022) ||
          (privateMode && (s.mode & 0o777) !== 0o700)) fail("UNSAFE_DIRECTORY");
    }
    directory(home);
    if (fs.realpathSync(home) !== home) fail("HOME_REDIRECTED");
    function confined(p) {
      if (!path.isAbsolute(p) || path.resolve(p) !== p || !p.startsWith(home + path.sep))
        fail("PATH_NOT_CONFINED_TO_HOME");
      let current = home;
      for (const name of path.relative(home, path.dirname(p)).split(path.sep).filter(Boolean)) {
        current = path.join(current, name); directory(current);
      }
    }
    function read(p, max = 2 * 1024 * 1024, privateFile = false) {
      confined(p);
      const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const s = fs.fstatSync(fd);
        if (!s.isFile() || s.uid !== host.uid || s.nlink !== 1 || (s.mode & 0o022) || s.size > max ||
            (privateFile && (s.mode & 0o777) !== 0o600))
          fail("UNSAFE_SOURCE_FILE");
        const bytes = fs.readFileSync(fd);
        if (bytes.length > max) fail("SOURCE_SIZE_LIMIT");
        return bytes;
      } finally { fs.closeSync(fd); }
    }
    stage = "SELECTED_INSTALLATION";
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
    confined(plist);
    const root = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
    confined(path.join(root, "placeholder")); directory(root);
    stage = "LAUNCHER_CANDIDATE";
    const original = read(path.join(root, "scripts/offline/start.sh")).toString("utf8");
    const mirrorRoot = path.join(home, "Library/Application Support/GuardianPosse/Telemetry/mirrors");
    const proposed = candidate(original, mirrorRoot, expectedStartHash);
    const launcher = { originalSha256: digest(original), candidateSha256: digest(proposed),
      candidateWritten: false, plannedChangedFiles: 1, plannedAddedLines: 1 };
    stage = "SETTINGS_AND_JOURNAL_METADATA";
    const settings = settingsInspector({ home, runtimeRoot: root, host });
    if (settings.status !== "STATIC_SETTINGS_OBSERVATION" || settings.unsupportedSettingsLines !== 0 ||
        settings.unresolvedSettingNames.length || settings.selectedSettings !== "DEFAULT_FILE" ||
        settings.credentialRoot !== "DEFAULT_LOCATION" || settings.globalMirrorSetting !== "ABSENT_OR_EMPTY" ||
        settings.ports.api.port !== 18080 || settings.ports.encoder.port !== 7340 ||
        settings.ports.decoder.port !== 7341) blockers.push("REVIEWED_SETTINGS_CHANGED_OR_UNRESOLVED");
    if (!settings.roles?.every(row => ["credential-state.json", "offline-queue.enc", "offline-queue.key"]
      .every(name => row.files?.[name]?.state === "REGULAR_OWNED_FILE")))
      blockers.push("PRIMARY_STATE_OR_QUEUE_METADATA_UNVERIFIED");
    for (const role of ["encoder", "decoder"]) {
      try {
        const roleRoot = path.join(mirrorRoot, role), journal = path.join(roleRoot, "journal");
        confined(path.join(journal, "placeholder"));
        directory(roleRoot, true); directory(journal, true);
        const identity = publicIdentity(root, role, host.uid);
        if (identity.output.state !== "PUBLIC_RECORD_VALIDATED" || identity.output.fingerprint !== pins[role] ||
            identity.request.nodeId !== `hub-${role}`)
          fail("PUBLIC_IDENTITY_CHANGED");
        const config = JSON.parse(read(path.join(roleRoot, "mirror-config.json"), 16384, true));
        if (config?.version !== 1 || config.destination !== "https://kojieai.com" ||
            config.nodeId !== identity.request.nodeId || config.credentialId !== identity.request.credentialId ||
            config.journalDirectory !== journal || config.maxEvents !== 1000 ||
            Object.keys(config).sort().join(",") !== "credentialId,destination,journalDirectory,maxEvents,nodeId,version")
          fail("MIRROR_CONFIGURATION_CHANGED");
        for (const name of ["queue.key", "events.enc"]) {
          const s = fs.lstatSync(path.join(journal, name));
          if (!s.isFile() || s.isSymbolicLink() || s.uid !== host.uid || s.nlink !== 1 ||
              (s.mode & 0o777) !== 0o600 || s.size < 1 || s.size > 32 * 1024 * 1024)
            fail("UNSAFE_JOURNAL_METADATA");
        }
        try { fs.lstatSync(path.join(journal, "writer.lock")); fail("JOURNAL_WRITER_LOCK_PRESENT"); }
        catch (e) { if (e.code !== "ENOENT") throw e; }
        journals.push({ role, state: "PRIVATE_FILES_PRESENT_NO_WRITER_LOCK_OBSERVED" });
      } catch (e) {
        journals.push({ role, state: "UNVERIFIED_OR_OCCUPIED" });
        blockers.push(/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code : "JOURNAL_METADATA_UNAVAILABLE");
      }
    }
    stage = "LIFECYCLE_SOURCE_GRAPH";
    if (!lifecycleHashes || Object.keys(lifecycleHashes).length !== LIFECYCLE_FILES.length ||
        !LIFECYCLE_FILES.every(name => /^[a-f0-9]{64}$/.test(lifecycleHashes[name] || "")))
      fail("LIFECYCLE_MANIFEST_REQUIRED");
    for (const file of LIFECYCLE_FILES) {
      try {
        const matched = digest(read(path.join(root, file))) === lifecycleHashes[file];
        sourceFiles.push({ file, state: matched ? "CHECKSUM_MATCH" : "DIFFERENT_BYTES" });
        if (!matched) blockers.push("INSTALLED_LIFECYCLE_REQUIRES_REVIEW");
      } catch {
        sourceFiles.push({ file, state: "UNAVAILABLE_OR_UNSAFE" });
        blockers.push("INSTALLED_LIFECYCLE_REQUIRES_REVIEW");
      }
    }
    let supervision = { state: "NOT_RUN" };
    if (!blockers.length) {
      stage = "READ_ONLY_LIFECYCLE_STATUS";
      const lifecycle = await loadLifecycle(path.join(root, LIFECYCLE_FILES[0]));
      const preview = await lifecycle.execute({ action: "status", root });
      if (preview.status !== "PREVIEW" || !Array.isArray(preview.startupServices)) fail("INVALID_STATUS_PREVIEW");
      supervision = { state: "OBSERVED", eligibleStopPreview: preview.eligible === true,
        ownedSupervisorCount: preview.ownedSupervisorCount, ownedProcessCount: preview.ownedProcessCount,
        unownedConfiguredListenerCount: preview.unownedConfiguredListenerCount,
        startupServices: preview.startupServices.filter(s => ["com.guardianposse.hub", "com.guardianposse.tray"].includes(s.label))
          .map(s => ({ label: s.label, loaded: s.loaded === true })) };
      if (!preview.eligible || preview.unownedConfiguredListenerCount !== 0 ||
          !supervision.startupServices.some(s => s.label === "com.guardianposse.hub" && s.loaded))
        blockers.push("OWNED_SUPERVISION_OR_LISTENER_BINDING_UNVERIFIED");
    }
    return { ...baseResult, status: "READ_ONLY_ACTIVATION_PREFLIGHT", launcher, journals,
      sourceFiles, supervision, blockers: [...new Set(blockers)], downtimeApproval: "NOT_GRANTED",
      recoveryBackupVerification: "NOT_RUN", note: "A clean preview is not restart permission or native acceptance." };
  } catch (e) {
    return { ...baseResult, status: "STOPPED_READ_ONLY_PREFLIGHT", stage, sourceFiles, journals,
      reason: /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code :
        /^[A-Z][A-Z0-9_]{0,99}$/.test(e.message || "") ? e.message : "PREFLIGHT_UNVERIFIED" };
  }
}
module.exports = { collect, candidate, LIFECYCLE_FILES, INSTALLED_START_HASH, PINS };
