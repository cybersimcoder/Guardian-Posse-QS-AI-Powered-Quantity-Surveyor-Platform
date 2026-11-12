"use strict";
// Post-edit observation only. No launcher/lifecycle execution, lock acquisition or mutation.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), { pathToFileURL } = require("node:url");
const { plistValue, publicIdentity, collect: observePublishers } = require("./mac-nucleus-publisher-readonly.cjs");
const { collect: inspectSettings } = require("./mac-nucleus-settings-readonly.cjs");
const { candidate, LIFECYCLE_FILES, INSTALLED_START_HASH, PINS } = require("./mac-telemetry-activation-preflight.cjs");
const EDITED_HASH = "eef8f36806321439733f3b071ecf9bd3780b39d661aa987a21673949d0db9c6a";
const PLIST_HASH = "1651b8a527f8fb5bdceea20181b7cd6dfa42c527e09f8c2b342a400d5941ffb4";
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const fail = code => { throw Object.assign(Error(code), { code }); };
async function collect({ home = os.homedir(), runtimeRoot, discover = plistValue, lifecycleHashes,
  expectedStartHash = INSTALLED_START_HASH, expectedEditedHash = EDITED_HASH, expectedPlistHash = PLIST_HASH,
  pins = PINS, settingsInspector = inspectSettings, fetchImpl = fetch, now = Date.now(),
  loadLifecycle = file => import(pathToFileURL(file).href),
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) } } = {}) {
  const result = { schema: "gp.mac.telemetry.postedit-readonly.v1", filesWritten: false,
    launcherChanged: false, startupRegistrationsChanged: false, servicesChanged: false,
    keychainAccessed: false, privateCredentialContentsRead: false, journalContentsRead: false,
    telemetrySent: false, hostedRequestsMade: false, downtimeAuthorized: false,
    activationAuthorized: false, productionReady: false,
    restartHistory: "NOT_DETERMINABLE_WITHOUT_RETAINED_PROCESS_BASELINE",
    runningSignerVerification: "NOT_PERFORMED", hostedDeliveryVerification: "NOT_PERFORMED" };
  const blockers = [], sourceFiles = [], journals = [];
  let stage = "NATIVE_HOST";
  try {
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.node) ||
        host.node < 22 || !Number.isInteger(host.uid) || host.uid <= 0)
      fail("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
    function directory(file, privateMode = false) {
      const st = fs.lstatSync(file);
      if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== host.uid || (st.mode & 0o7022) ||
          (privateMode && (st.mode & 0o7777) !== 0o700)) fail("UNSAFE_DIRECTORY");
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
    stage = "EDITED_LAUNCHER_AND_PRIVATE_RECOVERY";
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), startup = read(plist);
    if (hash(startup.bytes) !== expectedPlistHash) fail("STARTUP_REGISTRATION_CHANGED");
    const root = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
    confined(path.join(root, "placeholder")); directory(root);
    const launcherFile = path.join(root, "scripts/offline/start.sh"), installed = read(launcherFile);
    if (hash(installed.bytes) !== expectedEditedHash || (installed.st.mode & 0o7777) !== 0o755)
      fail("REVIEWED_EDITED_LAUNCHER_CHANGED");
    const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry");
    const base = path.join(telemetry, "activation"), recovery = path.join(base, "hosted-mirror-launcher-baseline");
    const mirrorRoot = path.join(telemetry, "mirrors");
    confined(path.join(recovery, "placeholder"));
    for (const folder of [telemetry, base, recovery]) directory(folder, true);
    const original = read(path.join(recovery, "start.original.sh"), true);
    if (hash(original.bytes) !== expectedStartHash ||
        hash(candidate(original.bytes.toString("utf8"), mirrorRoot, expectedStartHash)) !== expectedEditedHash)
      fail("RECOVERY_OR_CANDIDATE_BINDING_CHANGED");
    let manifest;
    try { manifest = JSON.parse(read(path.join(recovery, "recovery.json"), true).bytes); }
    catch { fail("RECOVERY_MANIFEST_INVALID"); }
    if (manifest.schema !== "gp.mac.telemetry.recovery-manifest.v1" || manifest.runtimeRoot !== root ||
        manifest.recoveryId !== "hosted-mirror-launcher-baseline" ||
        !Array.isArray(manifest.files) || manifest.files.length !== 2) fail("RECOVERY_MANIFEST_BINDING_CHANGED");
    for (const [source, file, name, digest, label] of [
      [installed, launcherFile, "start.original.sh", expectedStartHash, null],
      [startup, plist, "com.guardianposse.hub.original.plist", expectedPlistHash, "com.guardianposse.hub"],
    ]) {
      const rows = manifest.files.filter(row => row.source === file && row.backup === name);
      if (rows.length !== 1 || rows[0].sha256 !== digest || rows[0].originalMode !== (source.st.mode & 0o7777) ||
          rows[0].originalUid !== source.st.uid || rows[0].originalGid !== source.st.gid ||
          (label && (rows[0].label !== label || rows[0].loaded !== true)) ||
          hash(read(path.join(recovery, name), true).bytes) !== digest)
        fail("RECOVERY_BACKUP_BINDING_CHANGED");
    }
    result.launcher = { state: "REVIEWED_EDIT_CHECKSUM_MATCH", sha256: expectedEditedHash, mode: "755" };
    result.recoveryBackup = "PRIVATE_ORIGINAL_BYTES_AND_BINDINGS_REVERIFIED";
    stage = "STATIC_SETTINGS_AND_MIRROR_METADATA";
    const settings = settingsInspector({ home, runtimeRoot: root, host });
    if (settings.status !== "STATIC_SETTINGS_OBSERVATION" || settings.unsupportedSettingsLines !== 0 ||
        settings.unresolvedSettingNames.length || settings.selectedSettings !== "DEFAULT_FILE" ||
        settings.credentialRoot !== "DEFAULT_LOCATION" || settings.globalMirrorSetting !== "ABSENT_OR_EMPTY" ||
        settings.ports.api.port !== 18080 || settings.ports.encoder.port !== 7340 || settings.ports.decoder.port !== 7341)
      fail("REVIEWED_SETTINGS_CHANGED_OR_UNRESOLVED");
    if (!settings.roles?.every(row => ["credential-state.json", "offline-queue.enc", "offline-queue.key"]
      .every(name => row.files?.[name]?.state === "REGULAR_OWNED_FILE")))
      fail("PRIMARY_STATE_OR_QUEUE_METADATA_UNVERIFIED");
    for (const role of ["encoder", "decoder"]) {
      const roleRoot = path.join(mirrorRoot, role), journal = path.join(roleRoot, "journal");
      confined(path.join(journal, "placeholder")); directory(roleRoot, true); directory(journal, true);
      const identity = publicIdentity(root, role, host.uid);
      if (identity.output.state !== "PUBLIC_RECORD_VALIDATED" || identity.output.fingerprint !== pins[role] ||
          identity.request.nodeId !== `hub-${role}`) fail("PUBLIC_IDENTITY_CHANGED");
      const config = JSON.parse(read(path.join(roleRoot, "mirror-config.json"), true).bytes);
      if (config?.version !== 1 || config.destination !== "https://kojieai.com" ||
          config.nodeId !== identity.request.nodeId || config.credentialId !== identity.request.credentialId ||
          config.journalDirectory !== journal || config.maxEvents !== 1000 ||
          Object.keys(config).sort().join(",") !== "credentialId,destination,journalDirectory,maxEvents,nodeId,version")
        fail("MIRROR_CONFIGURATION_CHANGED");
      for (const name of ["queue.key", "events.enc"]) {
        const st = fs.lstatSync(path.join(journal, name));
        if (!st.isFile() || st.isSymbolicLink() || st.uid !== host.uid || st.nlink !== 1 ||
            (st.mode & 0o7777) !== 0o600 || st.size < 1 || st.size > 32 * 1024 * 1024)
          fail("UNSAFE_JOURNAL_METADATA");
      }
      let lock = "NO_WRITER_LOCK_OBSERVED";
      try {
        fs.lstatSync(path.join(journal, "writer.lock"));
        lock = "WRITER_LOCK_PRESENT_NOT_OWNERSHIP_OR_LIVENESS_PROOF";
      } catch (e) { if (e.code !== "ENOENT") throw e; }
      journals.push({ role, binding: "PRIVATE_MIRROR_CONFIGURATION_VERIFIED", lock });
    }
    stage = "PINNED_READ_ONLY_LIFECYCLE_STATUS";
    if (!lifecycleHashes || Object.keys(lifecycleHashes).length !== LIFECYCLE_FILES.length ||
        !LIFECYCLE_FILES.every(file => /^[a-f0-9]{64}$/.test(lifecycleHashes[file] || "")))
      fail("LIFECYCLE_MANIFEST_REQUIRED");
    for (const file of LIFECYCLE_FILES) {
      const matched = hash(read(path.join(root, file)).bytes) === lifecycleHashes[file];
      sourceFiles.push({ file, state: matched ? "CHECKSUM_MATCH" : "DIFFERENT_BYTES" });
      if (!matched) blockers.push("INSTALLED_LIFECYCLE_REQUIRES_REVIEW");
    }
    if (blockers.length) fail("INSTALLED_LIFECYCLE_REQUIRES_REVIEW");
    let current = root;
    for (const part of [".nucleus", "hub-control", "operation.lock"]) {
      current = path.join(current, part);
      try { fs.lstatSync(current); } catch (e) { if (e.code === "ENOENT") break; throw e; }
      if (part === "operation.lock") fail("LIFECYCLE_OPERATION_PRESENT");
      directory(current);
    }
    const lifecycle = await loadLifecycle(path.join(root, LIFECYCLE_FILES[0]));
    const preview = await lifecycle.execute({ action: "status", root });
    if (preview.status !== "PREVIEW" || preview.eligible !== true || preview.ownedSupervisorCount !== 1 ||
        !Number.isSafeInteger(preview.ownedProcessCount) || preview.ownedProcessCount < 1 ||
        preview.unownedConfiguredListenerCount !== 0 || !Array.isArray(preview.startupServices) ||
        preview.startupServices.length !== 1 || preview.startupServices[0].label !== "com.guardianposse.hub" ||
        preview.startupServices[0].loaded !== true) fail("OWNED_RUNTIME_BINDING_UNVERIFIED");
    result.supervision = { state: "READ_ONLY_OWNED_RUNTIME_OBSERVATION", ownedSupervisorCount: 1,
      ownedProcessCount: preview.ownedProcessCount, unownedConfiguredListenerCount: 0,
      startupServices: [{ label: "com.guardianposse.hub", loaded: true }] };
    stage = "LOOPBACK_PUBLISHER_SUMMARIES";
    const observation = await observePublishers({ home, runtimeRoot: root, host, encoderPort: 7340, decoderPort: 7341,
      now, fetchImpl: (url, options) => {
        if (!/^http:\/\/127\.0\.0\.1:734[01]\/(?:health|status)$/.test(url) || options.method !== "GET" ||
            options.credentials !== "omit" || options.redirect !== "error") fail("NON_LOOPBACK_READ_REFUSED");
        return fetchImpl(url, options);
      } });
    result.publishers = observation.roles.map(row => {
      const status = row.status, mirror = status.mirror;
      let state = "STATUS_UNAVAILABLE_OR_UNSUPPORTED";
      if (row.publicIdentity.state !== "PUBLIC_RECORD_VALIDATED" || row.publicIdentity.fingerprint !== pins[row.role])
        blockers.push(roleCode(row.role, "PUBLIC_IDENTITY_CHANGED_DURING_OBSERVATION"));
      else if (status.observation === "REPORTED_ROLE_STATUS" &&
          status.nodeIdentifierCorrespondence === "REPORTED_NODE_ID_MATCH_NOT_SIGNER_PROOF") {
        if (mirror.observation === "MIRROR_NOT_CONFIGURED") state = "REPORTED_NOT_CONFIGURED";
        else if (mirror.observation === "MIRROR_STATUS_UNSUPPORTED") state = "MIRROR_STATUS_UNSUPPORTED";
        else if (mirror.observation === "REPORTED_MIRROR_STATUS") {
          if (mirror.destinationHash === hash("https://kojieai.com/")) state = "REPORTED_CONFIGURED_NOT_DELIVERY_PROOF";
          else { state = "REPORTED_DESTINATION_MISMATCH"; blockers.push(roleCode(row.role, "MIRROR_DESTINATION_MISMATCH")); }
        } else blockers.push(roleCode(row.role, "MIRROR_STATUS_INVALID"));
      } else blockers.push(roleCode(row.role, "STATUS_OR_NODE_BINDING_UNVERIFIED"));
      return { role: row.role, port: row.port, runtimeMirrorObservation: state, health: row.health, status };
    });
    // Detect source/binding drift across the observation window; never silently bless earlier bytes.
    for (const [file, prior] of [[launcherFile, installed], [plist, startup]]) {
      const current = read(file);
      if (hash(current.bytes) !== hash(prior.bytes) ||
          ["dev", "ino", "uid", "gid", "mode", "nlink", "size", "mtimeMs", "ctimeMs"]
            .some(key => current.st[key] !== prior.st[key])) fail("SOURCE_CHANGED_DURING_OBSERVATION");
    }
    return { ...result, status: "READ_ONLY_POST_EDIT_OBSERVATION", sourceFiles, journals,
      blockers: [...new Set(blockers)],
      note: "Current self-reports only, not restart history, running-signer verification, advancing hosted receipts or permission to restart." };
  } catch (e) {
    return { ...result, status: "STOPPED_READ_ONLY_POST_EDIT", stage, sourceFiles, journals,
      blockers: [...new Set(blockers)],
      reason: /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code : "POST_EDIT_OBSERVATION_UNVERIFIED",
      note: "No repair, restart, lock removal or retry is authorized. Share sanitized JSON only." };
  }
}
function roleCode(role, code) { return role.toUpperCase() + "_" + code; }
module.exports = { collect, EDITED_HASH, PLIST_HASH };
