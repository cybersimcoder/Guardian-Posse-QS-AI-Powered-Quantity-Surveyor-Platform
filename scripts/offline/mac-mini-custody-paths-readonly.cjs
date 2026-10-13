"use strict";
// Explicitly approved local configuration read. Never reads key bodies or invokes programs.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const ROOT = "GuardianPosse-Mini-Hub-Source";
function stop(code) { throw Object.assign(Error("Read-only custody check stopped"), { code }); }
function same(a, b) {
  return ["dev", "ino", "uid", "mode", "nlink", "size", "mtimeMs", "ctimeMs"].every(k => a[k] === b[k]);
}
function selectPath(text, key, fallback, home) {
  const rows = text.split(/\r?\n/).filter(s => new RegExp("^\\s*(?:export\\s+)?" + key + "\\s*=").test(s));
  if (rows.length > 1) stop("DUPLICATED_CUSTODY_PATH_SETTING");
  let value = rows.length ? rows[0].replace(/^[^=]*=\s*/, "").trim() : "";
  if (/^(['"])[\s\S]*\1$/.test(value)) value = value.slice(1, -1);
  if (!value) return { path: fallback, resolution: "DEFAULT_LOCATION_NOT_EXPLICITLY_CONFIGURED" };
  if (/[$`\\'"#\x00-\x1f\x7f]/.test(value) || !path.isAbsolute(value) ||
      path.normalize(value) !== value || value.split("/").some(p => p === "." || p === ".."))
    stop("CUSTODY_PATH_LITERAL_REQUIRES_REVIEW");
  return { path: value, resolution: value.startsWith(home + path.sep)
    ? "CONFIGURED_OPERATOR_HOME_LOCATION" : "CONFIGURED_OUTSIDE_HOME_NOT_INSPECTED" };
}
function collect({ approved = false, rootName = ROOT, home = os.userInfo().homedir, io = fs, host = {
  platform: process.platform, arch: process.arch, node: process.versions.node, uid: process.getuid?.(),
}, now = Date.now() } = {}) {
  const report = {
    status: "STOPPED", capturedAt: new Date(now).toISOString(),
    scope: "approved configuration path resolution and operator-home metadata only",
    configReadAttempted: false, configBodyRead: false, configValuesExported: false,
    keyFileBodiesRead: false, keychainAccess: false, outsideHomeInspected: false,
    writesPerformed: false, subprocessesStarted: false, networkRequests: false,
    servicesChanged: false, signing: "NOT_VERIFIED", trustedHubIdentity: "NOT_VERIFIED",
    productionReady: false,
  };
  let fd, bytes, second;
  try {
    if (approved !== true) stop("EXPLICIT_LOCAL_CONFIG_READ_APPROVAL_REQUIRED");
    if (![ROOT, `${ROOT}-Review`].includes(rootName)) stop("CONFIG_SOURCE_PROFILE_NOT_APPROVED");
    if (host.platform !== "darwin" || host.arch !== "arm64" ||
        !/^\d+\.\d+\.\d+$/.test(host.node || "") ||
        Number(String(host.node).split(".")[0]) < 22 ||
        !Number.isInteger(host.uid) || host.uid <= 0) stop("NATIVE_MAC_NODE22_OPERATOR_REQUIRED");
    if (typeof home !== "string" || !path.isAbsolute(home) || /[\x00-\x1f\x7f]/.test(home))
      stop("OPERATOR_HOME_UNSAFE");
    function directory(p) {
      const s = io.lstatSync(p);
      if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid || (s.mode & 0o022) ||
          io.realpathSync(p) !== p) stop("CONFIG_PARENT_UNSAFE");
      return s;
    }
    directory(home);
    const root = path.join(home, rootName), rootBefore = directory(root);
    const file = path.join(root, ".env.offline"), before = io.lstatSync(file);
    if (!before.isFile() || before.isSymbolicLink() || before.uid !== host.uid ||
        (before.mode & 0o077) || before.nlink !== 1 || before.size <= 0 || before.size > 131072)
      stop("PRIVATE_CONFIG_METADATA_UNSAFE");
    fd = io.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    if (!same(before, io.fstatSync(fd))) stop("CONFIG_CHANGED_DURING_READ");
    function read() {
      const buffer = Buffer.alloc(before.size);
      try {
        report.configReadAttempted = true;
        for (let offset = 0; offset < buffer.length;) {
          const n = io.readSync(fd, buffer, offset, Math.min(16384, buffer.length - offset), offset);
          if (!Number.isInteger(n) || n <= 0) stop("CONFIG_CHANGED_DURING_READ");
          report.configBodyRead = true; offset += n;
        }
        return buffer;
      } catch (e) { buffer.fill(0); throw e; }
    }
    bytes = read();
    if (!same(before, io.fstatSync(fd)) || !same(before, io.lstatSync(file)))
      stop("CONFIG_CHANGED_DURING_READ");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (text.includes("\0")) stop("CONFIG_ENCODING_REQUIRES_REVIEW");
    // Reject multiline/ambiguous grammar before selecting settings, so a line
    // inside an unrelated quoted value cannot masquerade as a custody setting.
    for (const row of text.split(/\r?\n/)) {
      if (!row.trim() || /^\s*#/.test(row)) continue;
      const assignment = /^\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=\s*(.*)$/.exec(row);
      if (!assignment) stop("CONFIG_GRAMMAR_REQUIRES_REVIEW");
      const value = assignment[1].trim(), quote = value[0];
      if (quote === "'" || quote === '"') {
        let end = -1;
        for (let i = 1; i < value.length; i++) {
          if (value[i] === "\\") { i++; continue; }
          if (value[i] === quote) { end = i; break; }
        }
        if (end < 0 || (value.slice(end + 1).trim() && !/^\s*#/.test(value.slice(end + 1))))
          stop("CONFIG_GRAMMAR_REQUIRES_REVIEW");
      }
    }
    if (rootName === `${ROOT}-Review`) {
      const settings = text.split(/\r?\n/).filter(row => /^\s*(?:export\s+)?DATABASE_URL\s*=/.test(row));
      if (settings.length !== 1) stop("PARTIAL_DATABASE_BINDING_REQUIRES_REVIEW");
      let value = settings[0].replace(/^[^=]*=\s*/, "").trim();
      if (/^(['"])[\s\S]*\1$/.test(value)) value = value.slice(1, -1);
      report.localDatabaseBinding = value === "postgresql://localhost:5432/guardian_posse_mini_hub"
        ? "EXPECTED_LOCAL_STORE" : "REQUIRES_REVIEW";
      report.configurationSource = "PARTIAL_REVIEW";
    }
    const locations = {
      nucleus: selectPath(text, "NUCLEUS_CREDENTIALS_DIR", path.join(root, ".nucleus/credentials"), home),
      spiderClaw: selectPath(text, "SPIDERCLAW_KEYS_DIR", path.join(root, ".nucleus/spiderclaw-keys"), home),
    };
    function metadata(p, kind, privateOnly = false) {
      if (!p.startsWith(home + path.sep)) return "OUTSIDE_HOME_NOT_INSPECTED";
      try {
        const parts = path.relative(home, p).split(path.sep);
        for (let i = 0; i < parts.length; i++) {
          const parent = path.join(home, ...parts.slice(0, i)), s = io.lstatSync(parent);
          if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid ||
              (s.mode & 0o022) || io.realpathSync(parent) !== parent) return "UNSAFE_PARENT";
        }
        const s = io.lstatSync(p);
        if (s.isSymbolicLink() || s.uid !== host.uid ||
            (kind === "directory" ? !s.isDirectory() : !s.isFile()) ||
            (s.mode & (privateOnly ? 0o077 : 0o022))) return "UNSAFE_METADATA";
        return "PRESENT_METADATA_ONLY";
      } catch (e) { return e.code === "ENOENT" ? "MISSING_OR_PARENT_MISSING" : "UNKNOWN"; }
    }
    const stores = {};
    for (const [label, location] of Object.entries(locations)) {
      const status = metadata(location.path, "directory", true);
      const entry = { resolution: location.resolution, directory: status };
      if (label === "nucleus") {
        for (const role of ["encoder", "decoder"]) {
          const parent = path.join(location.path, role);
          entry[role] = { directory: status === "PRESENT_METADATA_ONLY"
            ? metadata(parent, "directory", true) : "NOT_INSPECTED_PARENT_UNAVAILABLE" };
          for (const [field, name] of [["publicKey", "public-key.pem"],
            ["enrollmentRequest", "enrollment-request.json"], ["credentialState", "credential-state.json"]]) {
            entry[role][field] = entry[role].directory === "PRESENT_METADATA_ONLY"
              ? metadata(path.join(parent, name), "file", field !== "publicKey")
              : "NOT_INSPECTED_PARENT_UNAVAILABLE";
          }
        }
      }
      stores[label] = entry;
    }
    second = read();
    if (!bytes.equals(second) || !same(before, io.fstatSync(fd)) ||
        !same(before, io.lstatSync(file)) || !same(rootBefore, directory(root)))
      stop("CONFIG_CHANGED_DURING_READ");
    report.stores = stores;
    report.configurationUnchanged = true;
    report.status = "CUSTODY_PATH_METADATA_OBSERVED_NOT_ACCEPTED";
  } catch (e) {
    report.reason = /^[A-Z][A-Z0-9_]{0,99}$/.test(e.code || "") ? e.code : "READ_ONLY_CUSTODY_CHECK_FAILED";
  } finally {
    bytes?.fill(0); second?.fill(0);
    if (fd !== undefined) { try { io.closeSync(fd); } catch { report.status = "STOPPED"; report.reason = "CONFIG_HANDLE_CLOSE_FAILED"; } }
  }
  return report;
}
module.exports = { collect, selectPath };
