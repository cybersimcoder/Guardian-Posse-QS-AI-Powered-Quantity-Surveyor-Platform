"use strict";
// Prepare new metadata/storage only. Never import or start the installed app.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { publicIdentity, plistValue } = require("./mac-nucleus-publisher-readonly.cjs");
function stop(code) { throw Object.assign(Error(code), { code }); }
function directory(name, uid, privateMode = false) {
  const st = fs.lstatSync(name);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid ||
      (st.mode & 0o022) || (privateMode && (st.mode & 0o777) !== 0o700))
    stop("UNSAFE_OR_NONPRIVATE_DIRECTORY");
}
function ensureDirectory(name, uid) {
  try { fs.mkdirSync(name, { mode: 0o700 }); }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  directory(name, uid, true);
}
function exactFile(name, data, uid) {
  const content = JSON.stringify(data, null, 2) + "\n";
  if (Buffer.byteLength(content) > 16384) stop("METADATA_LIMIT");
  try {
    const fd = fs.openSync(name, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.uid !== uid || st.nlink !== 1 ||
          (st.mode & 0o777) !== 0o600 || st.size > 16384) stop("UNSAFE_EXISTING_METADATA");
      if (fs.readFileSync(fd, "utf8") !== content) stop("EXISTING_METADATA_DIFFERS");
    } finally { fs.closeSync(fd); }
    return "REUSED_IDENTICAL";
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  // Exclusive creation refuses replacements. A partial-write failure stays
  // visible and will require review, never automatic deletion or overwrite.
  const fd = fs.openSync(name, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  try { fs.writeFileSync(fd, content); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  return "CREATED";
}
function publicRequest(identity, role, expected) {
  if (identity.output.state !== "PUBLIC_RECORD_VALIDATED" ||
      identity.output.fingerprint !== expected) stop("EXISTING_PUBLIC_IDENTITY_NOT_PINNED");
  const r = identity.request;
  const fields = ["version", "nodeId", "nodeLabel", "mode", "credentialId", "publicKeyPem", "fingerprint"];
  const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
  if (Object.keys(r).some(key => !fields.includes(key)) || r.version !== 1 ||
      r.mode !== role || !id(r.nodeId) || !id(r.credentialId) ||
      typeof r.nodeLabel !== "string" || !/^[A-Za-z0-9][A-Za-z0-9 ._:-]{0,127}$/.test(r.nodeLabel) ||
      /PRIVATE KEY/i.test(JSON.stringify(r))) stop("UNSUPPORTED_PUBLIC_REQUEST");
  return Object.fromEntries(fields.map(key => [key, r[key]]));
}
function prepare({ destination, fingerprints, runtimeRoot, home = os.homedir(),
  host = { platform: process.platform, arch: process.arch,
    node: Number(process.versions.node.split(".")[0]), uid: process.getuid?.() },
  discover = plistValue } = {}) {
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid <= 0) stop("NATIVE_MAC_NODE22_NONROOT_REQUIRED");
  let receiver;
  try {
    const url = new URL(destination);
    if (url.protocol !== "https:" || url.username || url.password ||
        url.search || url.hash || url.pathname !== "/") stop("INVALID_HOSTED_ORIGIN");
    receiver = url.origin;
  } catch { stop("INVALID_HOSTED_ORIGIN"); }
  if (!fingerprints || !["encoder", "decoder"].every(role =>
    /^[a-f0-9]{64}$/.test(fingerprints[role] || "")) ||
    fingerprints.encoder === fingerprints.decoder) stop("DISTINCT_PUBLIC_PINS_REQUIRED");
  directory(home, host.uid);
  if (fs.realpathSync(home) !== home) stop("HOME_PATH_REDIRECTED");
  const root = runtimeRoot ?? discover(
    path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), "WorkingDirectory", host.uid);
  if (typeof root !== "string" || !path.isAbsolute(root)) stop("RUNTIME_ROOT_UNRESOLVED");
  directory(root, host.uid);
  const requests = Object.fromEntries(["encoder", "decoder"].map(role =>
    [role, publicRequest(publicIdentity(root, role, host.uid), role, fingerprints[role])]));
  // Complete public-record validation before any directory/file is created.
  let parent = home;
  for (const part of ["Library", "Application Support"]) {
    parent = path.join(parent, part);
    directory(parent, host.uid);
  }
  const guardian = path.join(parent, "GuardianPosse");
  try { fs.mkdirSync(guardian, { mode: 0o700 }); }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  directory(guardian, host.uid);
  const base = path.join(guardian, "Telemetry");
  ensureDirectory(base, host.uid);
  for (const relative of ["setup", "mirrors", "mirrors/encoder", "mirrors/decoder",
    "rtos", "rtos/pending", "rtos/accepted", "rtos/rejected"]) {
    ensureDirectory(path.join(base, relative), host.uid);
  }
  const files = [];
  for (const role of ["encoder", "decoder"]) {
    const roleRoot = path.join(base, "mirrors", role);
    const journal = path.join(roleRoot, "journal");
    // The SDK initializer owns this directory and its encrypted queue key.
    // An occupied journal means this setup must not adopt/reset existing state.
    try { fs.lstatSync(journal); stop("JOURNAL_ALREADY_EXISTS_REVIEW_REQUIRED"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    const publicName = `setup/public-${role}-enrollment.json`;
    const configName = `mirrors/${role}/mirror-config.json`;
    files.push({ file: publicName, state: exactFile(path.join(base, publicName), requests[role], host.uid) });
    files.push({ file: configName, state: exactFile(path.join(base, configName), {
      version: 1, destination: receiver, nodeId: requests[role].nodeId,
      credentialId: requests[role].credentialId, journalDirectory: journal, maxEvents: 1000,
    }, host.uid) });
  }
  files.push({ file: "rtos/storage-scope.json", state: exactFile(path.join(base, "rtos/storage-scope.json"), {
    schema: "gp.rtos.telemetry.storage-preparation.v1",
    status: "EMPTY_STORAGE_NOT_RTOS_ACCEPTANCE", authoritativeBridgeState: false,
    workerExecuted: false, receiptsCreated: false, productionReady: false,
  }, host.uid) });
  return { schema: "gp.mac.telemetry.preparation.v1", status: "PREPARED_NOT_ACTIVE",
    destination: receiver, files, privateDirectoryModes: "0700", metadataFileModes: "0600",
    signingKeysChanged: false, privateKeysRead: false, credentialTokensRead: false,
    originalPublicRecordsChanged: false, primaryQueuesChanged: false,
    journalInitialization: "NOT_RUN_REQUIRES_EXISTING_NATIVE_SIGNER_AND_LAUNCHER_REVIEW",
    hostedEnrollment: "REQUIRES_SIGNED_IN_OPERATOR_APPROVAL",
    mirrorActivation: "NOT_RUN", servicesChanged: false, networkRequestsMade: false,
    rtosWorkerExecuted: false, receiptsCreated: false, productionReady: false };
}
module.exports = { prepare };
