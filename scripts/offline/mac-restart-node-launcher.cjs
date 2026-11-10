"use strict";
// Read-only selection of the retained service's Node before one controller launch.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
// Stat-only sanity bound, not a buffer allocation or binary-content read.
// A retained native executable was observed at 146,898,016 bytes.
const MAX_SELECTED_NODE_BYTES = 256 * 1024 * 1024;
const fail = code => { throw Object.assign(Error(code), { code }); };
const command = (file, args, env) => cp.execFileSync(file, args, {
  encoding: "utf8", timeout: 5000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"], env,
});
function metadata(file, uid, limit, executable = false) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1 || ![uid, ...(executable ? [0] : [])].includes(st.uid) ||
      (st.mode & 0o7022) || st.size > limit) fail("UNSAFE_SELECTED_RUNTIME_FILE");
  if (executable) fs.accessSync(file, fs.constants.X_OK);
  return [st.dev, st.ino, st.uid, st.mode, st.size, st.mtimeMs, st.ctimeMs];
}
function selectNode({ home, uid, plistHash, run = command }) {
  if (!/^[a-f0-9]{64}$/.test(plistHash ?? "") || fs.realpathSync(home) !== home) fail("PINNED_PLIST_REQUIRED");
  let directory = home;
  for (const part of ["", "Library", "LaunchAgents"]) {
    if (part) directory = path.join(directory, part);
    const st = fs.lstatSync(directory);
    if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid || (st.mode & 0o7022)) fail("UNSAFE_STARTUP_DIRECTORY");
  }
  const plist = path.join(directory, "com.guardianposse.hub.plist");
  const before = metadata(plist, uid, 65536);
  if (hash(fs.readFileSync(plist)) !== plistHash) fail("PINNED_STARTUP_CONFIGURATION_CHANGED");
  const minimalEnv = { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin" };
  const args = JSON.parse(run("/usr/bin/plutil", ["-extract", "ProgramArguments", "json", "-o", "-", plist], minimalEnv));
  if (!Array.isArray(args) || typeof args[0] !== "string" || !path.isAbsolute(args[0]) ||
      !args[0].startsWith("/") || args[0].includes("\0")) fail("STARTUP_NODE_PATH_UNRECOGNIZED");
  const node = fs.realpathSync(args[0]);
  if (![home + "/", "/opt/homebrew/", "/usr/local/"].some(prefix => node.startsWith(prefix)))
    fail("STARTUP_NODE_LOCATION_UNREVIEWED");
  const nodeBefore = metadata(node, uid, MAX_SELECTED_NODE_BYTES, true);
  const info = JSON.parse(run(node, ["-e",
    "console.log(JSON.stringify({nodeVersion:process.versions.node,platform:process.platform,arch:process.arch,nonRoot:typeof process.getuid==='function'&&process.getuid()>0}))"], minimalEnv));
  const version = /^(\d+)\.\d+\.\d+$/.exec(info.nodeVersion ?? "");
  if (!version || !Number.isSafeInteger(Number(version[1])) || Number(version[1]) < 22 ||
      info.platform !== "darwin" || info.arch !== "arm64" || info.nonRoot !== true)
    fail("RETAINED_STARTUP_NODE22_OR_NEWER_REQUIRED");
  const revalidate = () => {
    if (JSON.stringify(metadata(plist, uid, 65536)) !== JSON.stringify(before) ||
        hash(fs.readFileSync(plist)) !== plistHash ||
        JSON.stringify(metadata(node, uid, MAX_SELECTED_NODE_BYTES, true)) !== JSON.stringify(nodeBefore) ||
        fs.realpathSync(args[0]) !== node) fail("SELECTED_STARTUP_RUNTIME_CHANGED");
  };
  revalidate();
  return { node, revalidate };
}
function launch(options, deps = {}) {
  const host = deps.host ?? { platform: process.platform, arch: process.arch, uid: process.getuid?.(),
    node: Number(process.versions.node.split(".")[0]) };
  const clock = deps.clock ?? Date.now;
  let controllerLaunchRequested = false;
  try {
    if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.uid) ||
        host.uid <= 0 || !Number.isInteger(host.node) || host.node < 22) fail("NATIVE_MAC_NODE22_OR_NEWER_BOOTSTRAP_REQUIRED");
    if (!Number.isSafeInteger(options?.issuedAt) || !Number.isSafeInteger(options?.expiresAt) ||
        options.expiresAt <= options.issuedAt || options.expiresAt - options.issuedAt > 90 * 60000 ||
        clock() < options.issuedAt - 60000 || clock() > options.expiresAt) fail("AUTHORIZATION_WINDOW_EXPIRED_OR_INVALID");
    if (typeof options.program !== "string" || Buffer.byteLength(options.program) > 256 * 1024) fail("CONTROLLER_PROGRAM_INVALID");
    const selected = (deps.select ?? selectNode)({
      home: deps.home ?? os.homedir(), uid: host.uid, plistHash: options.plistHash,
    });
    selected.revalidate();
    const env = { ...process.env };
    for (const key of ["NODE_OPTIONS", "NODE_PATH", "NODE_COMPILE_CACHE", "NODE_V8_COVERAGE"]) delete env[key];
    controllerLaunchRequested = true;
    const child = (deps.spawn ?? cp.spawnSync)(selected.node, ["--input-type=commonjs"], {
      input: options.program, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
      env, timeout: 15 * 60000, maxBuffer: 1024 * 1024,
    });
    if (child.error || child.signal || ![0, 1].includes(child.status)) fail("CONTROLLER_RESULT_UNKNOWN_DO_NOT_RETRY");
    let report;
    try { report = JSON.parse(child.stdout); } catch { fail("CONTROLLER_RESULT_UNKNOWN_DO_NOT_RETRY"); }
    if (report.schema !== "gp.mac.telemetry.controlled-restart.v1" || typeof report.status !== "string")
      fail("CONTROLLER_RESULT_UNKNOWN_DO_NOT_RETRY");
    return { report, exitCode: child.status };
  } catch (error) {
    return { exitCode: 1, report: { schema: "gp.mac.telemetry.controlled-restart.v1",
      status: controllerLaunchRequested ? "UNKNOWN_DO_NOT_RETRY" : "REFUSED_BEFORE_STOP",
      phase: "RUNTIME_SELECTION", controllerLaunchRequested,
      servicesMayHaveChanged: controllerLaunchRequested, attemptRecordCreated: controllerLaunchRequested ? "UNKNOWN" : false,
      reason: /^[A-Z][A-Z0-9_]{0,99}$/.test(error.code ?? "") ? error.code : "RETAINED_RUNTIME_SELECTION_FAILED" } };
  }
}
module.exports = { selectNode, launch };
