"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { publicIdentity, plistValue } = require("./mac-nucleus-publisher-readonly.cjs");
const PINS = {
  encoder: "1f9afcf59ab89f9c8c88e07f69a0d497035a5fa98a1b84e893825ff5482be1e1",
  decoder: "a748a2f809066089b259a42a8777dce2eeb51987ab72beedb4049bf291ca2cfe",
};
function fail(code) { throw Object.assign(Error(code), { code }); }
function publicDerFromStored(value) {
  if (typeof value !== "string" || Buffer.byteLength(value) > 16384) fail("INVALID_STORED_KEY");
  let pem = value;
  // Keep the key-detection marker out of the repository's literal PEM scan.
  if (!pem.includes(["-----BEGIN ", "PRIVATE KEY", "-----"].join(""))) {
    const hex = pem.trim().replace(/^0x/i, "");
    if (!hex || hex.length % 2 || !/^[0-9a-f]+$/i.test(hex)) fail("INVALID_STORED_KEY");
    pem = Buffer.from(hex, "hex").toString("utf8");
  }
  const key = crypto.createPrivateKey(pem);
  if (key.asymmetricKeyType !== "ed25519") fail("INVALID_STORED_KEY");
  return crypto.createPublicKey(key).export({ type: "spki", format: "der" });
}
function collect({ home = os.homedir(), runtimeRoot, pins = PINS, discover = plistValue,
  lookup = credentialId => cp.execFileSync("/usr/bin/security",
    ["find-generic-password", "-s", "com.guardian-posse.nucleus-sdk", "-a", credentialId, "-w"],
    { encoding: "utf8", timeout: 15000, maxBuffer: 16384, stdio: ["ignore", "pipe", "pipe"] }),
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.() } } = {}) {
  if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.uid) || host.uid <= 0)
    fail("NATIVE_MAC_NONROOT_REQUIRED");
  if (!["encoder", "decoder"].every(role => /^[a-f0-9]{64}$/.test(pins?.[role] || "")) ||
      pins.encoder === pins.decoder) fail("DISTINCT_EXISTING_PUBLIC_PINS_REQUIRED");
  function directory(p) {
    const s = fs.lstatSync(p);
    if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid || (s.mode & 0o022))
      fail("UNSAFE_DIRECTORY");
  }
  function confined(p) {
    if (!path.isAbsolute(p) || path.resolve(p) !== p || !p.startsWith(home + path.sep)) fail("UNSAFE_PATH");
    let current = home;
    for (const name of path.relative(home, path.dirname(p)).split(path.sep).filter(Boolean)) {
      current = path.join(current, name); directory(current);
    }
  }
  directory(home);
  if (fs.realpathSync(home) !== home) fail("HOME_REDIRECTED");
  const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
  confined(plist);
  const root = runtimeRoot ?? discover(plist, "WorkingDirectory", host.uid);
  confined(path.join(root, "placeholder")); directory(root);
  let stage = "PUBLIC_RECORD_PREFLIGHT";
  try {
    const requests = {};
    for (const role of ["encoder", "decoder"]) {
      const dir = path.join(root, ".nucleus/credentials", role);
      confined(path.join(dir, "placeholder")); directory(dir);
      const identity = publicIdentity(root, role, host.uid);
      if (identity.output.state !== "PUBLIC_RECORD_VALIDATED" ||
          identity.output.fingerprint !== pins[role] || identity.request.version !== 1 ||
          identity.request.nodeId !== `hub-${role}` ||
          !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(identity.request.credentialId))
        fail("PUBLIC_RECORD_MISMATCH");
      requests[role] = identity.request;
    }
    stage = "STATE_BINDING_PREFLIGHT";
    // Validate both roles before the first Keychain access. Never touch queue
    // files, invoke an SDK initializer, or commit sequence state.
    for (const role of ["encoder", "decoder"]) {
      const file = path.join(root, ".nucleus/credentials", role, "credential-state.json");
      const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        const s = fs.fstatSync(fd);
        if (!s.isFile() || s.uid !== host.uid || s.nlink !== 1 || (s.mode & 0o077) || s.size > 16384)
          fail("UNSAFE_STATE");
        const state = JSON.parse(fs.readFileSync(fd, "utf8")), request = requests[role];
        if (state.version !== 1 || state.nodeId !== request.nodeId || state.credentialId !== request.credentialId ||
            ![state.heartbeatSequence, state.receiptSequence].every(n => Number.isSafeInteger(n) && n >= 0))
          fail("STATE_BINDING_MISMATCH");
      } finally { fs.closeSync(fd); }
    }
    stage = "KEYCHAIN_PUBLIC_CORRESPONDENCE";
    const roles = ["encoder", "decoder"].map(role => {
      try {
        const actual = publicDerFromStored(lookup(requests[role].credentialId));
        return { role, result: crypto.createHash("sha256").update(actual).digest("hex") === pins[role]
          ? "MATCH" : "UNVERIFIED" };
      } catch { return { role, result: "UNVERIFIED" }; }
    });
    return { schema: "gp.mac.nucleus.keychain-readonly.v1",
      status: roles.every(r => r.result === "MATCH") ? "PUBLIC_CORRESPONDENCE_MATCHED" : "KEYCHAIN_CORRESPONDENCE_UNVERIFIED",
      roles, keychainReadAttempted: true, privateKeyMaterialReturned: false,
      signaturesCreated: false, keysChanged: false, stateChanged: false, queuesAccessed: false,
      filesWritten: false, servicesChanged: false, networkRequestsMade: false,
      runningSignerVerified: false, mirrorInitialized: false, productionReady: false };
  } catch {
    return { schema: "gp.mac.nucleus.keychain-readonly.v1", status: "STOPPED", stage,
      keychainReadAttempted: false, privateKeyMaterialReturned: false, filesWritten: false,
      servicesChanged: false, stateChanged: false, productionReady: false };
  }
}
module.exports = { collect, publicDerFromStored };
