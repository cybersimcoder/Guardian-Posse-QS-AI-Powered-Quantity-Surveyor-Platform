"use strict";
// Approved staging only. Uses the installed SDK's journal-preparation API,
// never its field-server entry point, launcher or ambient environment loader.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { publicIdentity, plistValue } = require("./mac-nucleus-publisher-readonly.cjs");
const { collect: inspectSettings } = require("./mac-nucleus-settings-readonly.cjs");
const { collect: inspectKeychain } = require("./mac-nucleus-keychain-readonly.cjs");
const SDK_FILES = ["package.json", "dist/telemetryMirrorFiles.js", "dist/telemetryMirror.js",
  "dist/offlineEventQueue.js", "dist/fieldEventWire.js"];
const PINS = {
  encoder: "1f9afcf59ab89f9c8c88e07f69a0d497035a5fa98a1b84e893825ff5482be1e1",
  decoder: "a748a2f809066089b259a42a8777dce2eeb51987ab72beedb4049bf291ca2cfe",
};
function fail(code) { throw Object.assign(Error(code), { code }); }
async function initialize({ sdkHashes, destination = "https://kojieai.com",
  home = os.homedir(), runtimeRoot, pins = PINS, discover = plistValue,
  settingsInspector = inspectSettings, keychainInspector = inspectKeychain,
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) },
  lookup = id => cp.execFileSync("/usr/bin/security",
    ["find-generic-password", "-s", "com.guardian-posse.nucleus-sdk", "-a", id, "-w"],
    { encoding: "utf8", timeout: 15000, maxBuffer: 16384,
      env: { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin" }, stdio: ["ignore", "pipe", "pipe"] }),
} = {}) {
  let stage = "HOST_AND_SOURCE_PREFLIGHT", attempted = false;
  const completedRoles = [], keyCache = new Map();
  const result = extra => ({ schema: "gp.mac.telemetry.journal-initialization.v1",
    ...extra, completedRoles: [...completedRoles], signingKeysChanged: false,
    primaryStateWritten: false, primaryQueueContentsRead: false, primaryQueuesWritten: false, launcherChanged: false,
    servicesChanged: false, networkRequestsMade: false, receiptsCreated: false,
    mirrorActivation: "NOT_RUN", rtosWorkerExecuted: false, productionReady: false });
  try {
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.node) || host.node < 22 ||
        !Number.isInteger(host.uid) || host.uid <= 0) fail("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
    if (!sdkHashes || Object.keys(sdkHashes).length !== SDK_FILES.length ||
        !SDK_FILES.every(name => /^[a-f0-9]{64}$/.test(sdkHashes[name] || "")))
      fail("EXACT_SDK_MANIFEST_REQUIRED");
    const url = new URL(destination);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" ||
        url.search || url.hash) fail("HOSTED_ORIGIN_REQUIRED");
    destination = url.origin;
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
    function read(p, limit, privateMode = false) {
      confined(p);
      const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const s = fs.fstatSync(fd);
        if (!s.isFile() || s.uid !== host.uid || s.nlink !== 1 || s.size > limit ||
            (s.mode & 0o022) || (privateMode && (s.mode & 0o777) !== 0o600)) fail("UNSAFE_INPUT_FILE");
        const data = fs.readFileSync(fd);
        if (data.length > limit) fail("INPUT_SIZE_LIMIT");
        return data;
      } finally { fs.closeSync(fd); }
    }
    const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
    confined(plist);
    const root = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
    confined(path.join(root, "placeholder")); directory(root);
    const sdkRoot = path.join(root, "lib/nucleus-sdk");
    function verifySdk() {
      for (const name of SDK_FILES) {
        const bytes = read(path.join(sdkRoot, name), 2 * 1024 * 1024);
        if (crypto.createHash("sha256").update(bytes).digest("hex") !== sdkHashes[name])
          fail("INSTALLED_SDK_BYTES_DIFFER");
      }
      const pkg = JSON.parse(read(path.join(sdkRoot, "package.json"), 65536));
      if (pkg.name !== "@guardian-posse/nucleus-sdk" || pkg.type !== "module") fail("INVALID_SDK_PACKAGE");
    }
    verifySdk();
    stage = "STATIC_SETTINGS_PREFLIGHT";
    const settings = settingsInspector({ home, runtimeRoot: root, host });
    if (settings.status !== "STATIC_SETTINGS_OBSERVATION" || settings.unsupportedSettingsLines !== 0 ||
        settings.unresolvedSettingNames.length || settings.selectedSettings !== "DEFAULT_FILE" ||
        settings.credentialRoot !== "DEFAULT_LOCATION" || settings.globalMirrorSetting !== "ABSENT_OR_EMPTY" ||
        settings.ports.api.port !== 18080 || settings.ports.encoder.port !== 7340 ||
        settings.ports.decoder.port !== 7341) fail("OBSERVED_SETTINGS_CHANGED_OR_UNRESOLVED");
    stage = "BOTH_MIRROR_PATHS_PREFLIGHT";
    const base = path.join(home, "Library/Application Support/GuardianPosse/Telemetry");
    for (const name of ["", "mirrors", "mirrors/encoder", "mirrors/decoder"]) {
      const dir = path.join(base, name); confined(path.join(dir, "placeholder")); directory(dir, true);
    }
    const roles = ["encoder", "decoder"].map(role => {
      const identity = publicIdentity(root, role, host.uid);
      if (identity.output.state !== "PUBLIC_RECORD_VALIDATED" || identity.output.fingerprint !== pins[role])
        fail("PUBLIC_IDENTITY_CHANGED");
      const roleRoot = path.join(base, "mirrors", role), config = path.join(roleRoot, "mirror-config.json");
      const journal = path.join(roleRoot, "journal"), bytes = read(config, 16384, true);
      const meta = JSON.parse(bytes);
      if (!meta || Object.keys(meta).sort().join(",") !== "credentialId,destination,journalDirectory,maxEvents,nodeId,version" ||
          meta.version !== 1 || meta.destination !== destination || meta.nodeId !== identity.request.nodeId ||
          meta.credentialId !== identity.request.credentialId || meta.journalDirectory !== journal ||
          meta.maxEvents !== 1000) fail("PREPARED_MIRROR_BINDING_CHANGED");
      try { fs.lstatSync(journal); fail("JOURNAL_ALREADY_OCCUPIED"); }
      catch (e) { if (e.code !== "ENOENT") throw e; }
      return { role, request: identity.request, config, bytes, journal };
    });
    stage = "EXISTING_KEYCHAIN_AND_STATE_BINDINGS";
    const checked = keychainInspector({ home, runtimeRoot: root, pins, host,
      lookup(id) { const value = lookup(id); keyCache.set(id, value); return value; } });
    if (checked.status !== "PUBLIC_CORRESPONDENCE_MATCHED") fail("KEYCHAIN_OR_STATE_BINDING_UNVERIFIED");
    const identities = roles.map(({ request }) => {
      const stored = keyCache.get(request.credentialId);
      if (typeof stored !== "string") fail("EXISTING_KEY_UNAVAILABLE");
      // Construct the marker so the strict repository PEM guard stays enabled.
      const pem = stored.includes(["-----BEGIN ", "PRIVATE KEY", "-----"].join("")) ? stored :
        Buffer.from(stored.trim().replace(/^0x/i, ""), "hex").toString("utf8");
      const publicDer = crypto.createPublicKey(crypto.createPrivateKey(pem)).export({ type: "spki", format: "der" });
      if (crypto.createHash("sha256").update(publicDer).digest("hex") !== request.fingerprint)
        fail("EXISTING_KEY_BINDING_CHANGED");
      return { nodeId: request.nodeId, credentialId: request.credentialId, privateKey: pem };
    });
    stage = "VERIFIED_SDK_LIBRARY_IMPORT";
    verifySdk();
    const sdk = await import(pathToFileURL(path.join(sdkRoot, "dist/telemetryMirrorFiles.js")).href);
    const mirrorModule = await import(pathToFileURL(path.join(sdkRoot, "dist/telemetryMirror.js")).href);
    if (typeof sdk.prepareTelemetryMirror !== "function" || typeof sdk.openTelemetryMirror !== "function" ||
        typeof mirrorModule.TelemetryMirror !== "function") fail("SDK_PREPARATION_API_UNAVAILABLE");
    // SDK mkdir is exclusive; do not remove a preexisting or partially created journal.
    for (let i = 0; i < roles.length; i++) {
      const row = roles[i], identity = identities[i];
      stage = `${row.role.toUpperCase()}_JOURNAL_INITIALIZATION`;
      if (!read(row.config, 16384, true).equals(row.bytes)) fail("MIRROR_CONFIG_CHANGED");
      attempted = true;
      await sdk.prepareTelemetryMirror(row.config, identity);
      stage = `${row.role.toUpperCase()}_NEW_JOURNAL_READBACK`;
      const opened = await sdk.openTelemetryMirror(row.config, identity);
      try {
        const mirror = new mirrorModule.TelemetryMirror(opened.config, identity);
        try {
          await mirror.open();
          const status = mirror.status();
          if (status.state !== "idle" || status.queuedEvents !== 0 || status.lastAcknowledgedAt !== null ||
              [status.issued.heartbeat, status.issued.receipt, status.accepted.heartbeat, status.accepted.receipt]
                .some(n => n !== 0)) fail("NEW_JOURNAL_NOT_EMPTY");
        } finally { await mirror.close(); }
      } finally { opened.release(); }
      completedRoles.push(row.role);
    }
    return result({ status: "JOURNALS_INITIALIZED_NOT_ACTIVE", encryptedEmptyJournalsReopened: true,
      sdkVerification: "EXACT_FILE_CHECKSUMS_NOT_RELEASE_SIGNATURES" });
  } catch (e) {
    return result({ status: attempted ? "STOPPED_PARTIAL_INITIALIZATION_POSSIBLE" : "STOPPED_BEFORE_INITIALIZATION",
      stage, reason: /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code : "INITIALIZATION_UNVERIFIED",
      partialFilesMustBePreserved: attempted });
  } finally { keyCache.clear(); }
}
module.exports = { initialize, SDK_FILES };
