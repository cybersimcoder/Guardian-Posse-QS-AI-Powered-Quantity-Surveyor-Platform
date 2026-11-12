"use strict";
// Static, sanitized inspection only: never source configuration or import the SDK.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const cp = require("node:child_process");
function stop(code) { throw Object.assign(Error(code), { code }); }
const KEYS = ["PORT", "NUCLEUS_ENCODER_PORT", "NUCLEUS_DECODER_PORT",
  "NUCLEUS_CREDENTIALS_DIR", "NUCLEUS_TELEMETRY_MIRROR_CONFIG"];
function parseSettings(text) {
  const values = {}, unresolved = new Set();
  let unsupportedLines = 0;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(?:#.*)?$/.test(line)) continue;
    const assignment = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!assignment) { unsupportedLines++; continue; }
    if (!KEYS.includes(assignment[1])) continue;
    const key = assignment[1], raw = assignment[2].trim();
    // No shell expansion, interpolation, concatenation, comments or escapes.
    // Unsupported forms remain unknown; do not invent shell semantics.
    const quoted = raw.match(/^'([^'\r\n]*)'$/) ?? raw.match(/^"([^"$`\\\r\n]*)"$/);
    const literal = quoted ? quoted[1] : /^[A-Za-z0-9_./:@+-]*$/.test(raw) ? raw : undefined;
    if (Object.hasOwn(values, key) || unresolved.has(key) || literal === undefined) {
      delete values[key]; unresolved.add(key);
    } else values[key] = literal;
  }
  return { values, unresolved: [...unresolved], unsupportedLines };
}
function collect({ home = os.homedir(), runtimeRoot, discover,
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.() } } = {}) {
  if (host.platform !== "darwin" || host.arch !== "arm64" ||
      !Number.isInteger(host.uid) || host.uid <= 0) stop("NATIVE_MAC_NONROOT_REQUIRED");
  function directory(p) {
    const s = fs.lstatSync(p);
    if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid || (s.mode & 0o022))
      stop("UNSAFE_DIRECTORY");
  }
  directory(home);
  if (fs.realpathSync(home) !== home) stop("HOME_REDIRECTED");
  function confined(p) {
    if (!path.isAbsolute(p) || path.resolve(p) !== p ||
        !p.startsWith(home + path.sep)) stop("PATH_OUTSIDE_HOME_OR_NONCANONICAL");
    let current = home;
    for (const name of path.relative(home, path.dirname(p)).split(path.sep).filter(Boolean)) {
      current = path.join(current, name); directory(current);
    }
  }
  function read(p, max = 65536) {
    confined(p);
    const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const s = fs.fstatSync(fd);
      if (!s.isFile() || s.uid !== host.uid || s.nlink !== 1 ||
          s.size > max || (s.mode & 0o022)) stop("UNSAFE_SETTINGS_FILE");
      return fs.readFileSync(fd, "utf8");
    } finally { fs.closeSync(fd); }
  }
  const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
  // Inspect metadata before allowing plutil to access the selected settings.
  confined(plist);
  const ps = fs.lstatSync(plist);
  if (!ps.isFile() || ps.isSymbolicLink() || ps.uid !== host.uid ||
      ps.size > 65536 || (ps.mode & 0o022)) stop("UNSAFE_LAUNCH_AGENT");
  const extract = discover ?? ((key, type) => cp.execFileSync("/usr/bin/plutil",
    ["-extract", key, type, "-o", "-", plist],
    { encoding: "utf8", timeout: 2000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] }).trim());
  const root = runtimeRoot ?? extract("WorkingDirectory", "raw");
  confined(path.join(root, "placeholder")); directory(root);
  // Converting to JSON is data inspection, not evaluation. Missing/unreadable
  // environment is unknown, not permission to assume an empty environment.
  let launchEnvironment;
  try { launchEnvironment = JSON.parse(extract("EnvironmentVariables", "json")); }
  catch { stop("LAUNCH_ENVIRONMENT_UNAVAILABLE"); }
  if (!launchEnvironment || Array.isArray(launchEnvironment) ||
      typeof launchEnvironment !== "object") stop("INVALID_LAUNCH_ENVIRONMENT");
  const selected = launchEnvironment.OFFLINE_ENV_FILE || path.join(root, ".env.offline");
  if (typeof selected !== "string") stop("INVALID_SETTINGS_PATH");
  const parsed = parseSettings(read(selected));
  const value = key => parsed.unresolved.includes(key) ? undefined :
    Object.hasOwn(parsed.values, key) ? parsed.values[key] : launchEnvironment[key] ?? "";
  function port(key, fallback) {
    // Reviewed start.sh saves caller ports before sourcing the settings file.
    const selectedPort = launchEnvironment[key] || value(key) || fallback;
    if (value(key) === undefined && !launchEnvironment[key]) return { state: "UNRESOLVED" };
    return /^\d{1,5}$/.test(String(selectedPort)) && Number(selectedPort) > 0 && Number(selectedPort) <= 65535
      ? { state: "STATIC_CANDIDATE_NOT_RUNTIME_PROOF", port: Number(selectedPort) }
      : { state: "INVALID_LITERAL" };
  }
  const credentials = value("NUCLEUS_CREDENTIALS_DIR");
  const credentialRoot = credentials === undefined ? null : credentials || path.join(root, ".nucleus/credentials");
  function metadata(p, privateFile) {
    try {
      confined(p);
      const s = fs.lstatSync(p);
      return { state: !s.isFile() || s.isSymbolicLink() || s.uid !== host.uid || s.nlink !== 1 ||
          (privateFile ? s.mode & 0o077 : s.mode & 0o022) ? "UNSAFE_METADATA" : "REGULAR_OWNED_FILE",
        contentsRead: false };
    } catch (e) { return { state: e.code === "ENOENT" ? "NOT_FOUND" : "UNRESOLVED_OR_UNSAFE", contentsRead: false }; }
  }
  const roles = ["encoder", "decoder"].map(role => ({
    role,
    files: Object.fromEntries(["credential-state.json", "private-key.blob", "offline-queue.enc", "offline-queue.key"]
      .map(name => [name, credentialRoot ? metadata(path.join(credentialRoot, role, name), true)
        : { state: "CREDENTIAL_ROOT_UNRESOLVED", contentsRead: false }])),
  }));
  return { schema: "gp.mac.nucleus.settings-readonly.v1", status: "STATIC_SETTINGS_OBSERVATION",
    selectedSettings: selected === path.join(root, ".env.offline") ? "DEFAULT_FILE" : "EXPLICIT_OVERRIDE_NOT_DISCLOSED",
    unsupportedSettingsLines: parsed.unsupportedLines, unresolvedSettingNames: parsed.unresolved,
    ports: { api: port("PORT", 8080), encoder: port("NUCLEUS_ENCODER_PORT", 7340), decoder: port("NUCLEUS_DECODER_PORT", 7341) },
    credentialRoot: credentialRoot === null ? "UNRESOLVED" :
      credentialRoot === path.join(root, ".nucleus/credentials") ? "DEFAULT_LOCATION" : "OVERRIDE_NOT_DISCLOSED",
    globalMirrorSetting: value("NUCLEUS_TELEMETRY_MIRROR_CONFIG") === undefined ? "UNRESOLVED" :
      value("NUCLEUS_TELEMETRY_MIRROR_CONFIG") ? "PRESENT_REQUIRES_REVIEW" : "ABSENT_OR_EMPTY",
    roles, settingsReadLocally: true, settingsExecuted: false, secretsReturned: false,
    credentialContentsRead: false, keychainAccessed: false, filesWritten: false,
    servicesChanged: false, networkRequestsMade: false, runtimeEnvironmentVerified: false,
    wrapperArgumentOverrides: "NOT_MODELED_NO_ACTIVATION_AUTHORITY", productionReady: false };
}
module.exports = { collect, parseSettings };
