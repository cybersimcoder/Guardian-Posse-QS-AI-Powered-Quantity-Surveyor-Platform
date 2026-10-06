"use strict";
function collect({ home = process.env.HOME, host = {
  platform: process.platform, arch: process.arch, uid: process.getuid?.(),
}, stageName = "GuardianPosseHub-isolated-build.U4NUA6",
pin = "3babec0c8e062dffa38164b99454644c7d265a15" } = {}) {
  const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
  const { createRequire } = require("node:module");
  const fail = code => { throw Object.assign(Error(code), { code }); };
  if (host.platform !== "darwin" || host.arch !== "arm64" || !Number.isInteger(host.uid) || host.uid === 0)
    fail("NATIVE_MAC_USER_REQUIRED");
  if (!/^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(stageName) || !/^[a-f0-9]{40}$/.test(pin))
    fail("INVALID_DIAGNOSTIC_TARGET");
  const hs = fs.lstatSync(home);
  if (!hs.isDirectory() || hs.isSymbolicLink() || hs.uid !== host.uid) fail("UNSAFE_HOME");
  home = fs.realpathSync(home);
  const stage = path.join(home, stageName), st = fs.lstatSync(stage);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== host.uid) fail("UNSAFE_FAILED_STAGE");
  function internal(p) {
    const resolved = fs.realpathSync(p);
    if (!resolved.startsWith(stage + path.sep)) fail("PATH_OUTSIDE_FAILED_STAGE");
    return resolved;
  }
  function read(p, max) {
    p = internal(p);
    const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const s = fs.fstatSync(fd);
      if (!s.isFile() || s.uid !== host.uid || s.size > max) fail("UNSAFE_OR_OVERSIZED_DIAGNOSTIC_INPUT");
      const b = Buffer.alloc(s.size);
      if (fs.readSync(fd, b, 0, b.length, 0) !== b.length) fail("DIAGNOSTIC_INPUT_CHANGED");
      return b;
    } finally { fs.closeSync(fd); }
  }
  const receipt = JSON.parse(read(path.join(stage, "build-receipt.json"), 256 * 1024));
  if (receipt.schema !== "gp.mac-hub.isolated-build.v1" || receipt.sourceCommit !== pin ||
      receipt.status !== "NATIVE_BUILD_FAILED" || receipt.productionReady !== false ||
      !receipt.steps?.some(s => s.id === "esbuild-toolcheck" && s.status === "FAILED" &&
        s.log === "logs/2-esbuild-toolcheck.log")) fail("FAILED_STEP_BINDING_MISMATCH");
  const logPath = path.join(stage, "logs", "2-esbuild-toolcheck.log");
  const lp = fs.lstatSync(logPath);
  if (!lp.isFile() || lp.isSymbolicLink()) fail("UNSAFE_FAILED_LOG");
  const fd = fs.openSync(internal(logPath), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  let log, size;
  try {
    const s = fs.fstatSync(fd); size = s.size;
    if (!s.isFile() || s.uid !== host.uid) fail("UNSAFE_FAILED_LOG");
    const first = Buffer.alloc(Math.min(size, 16384)), last = Buffer.alloc(size > 16384 ? Math.min(size - 16384, 16384) : 0);
    if (fs.readSync(fd, first, 0, first.length, 0) !== first.length ||
        fs.readSync(fd, last, 0, last.length, size - last.length) !== last.length) fail("FAILED_LOG_CHANGED");
    log = Buffer.concat([first, last]);
  } finally { fs.closeSync(fd); }
  const text = log.toString("utf8"), signatures = [];
  for (const [id, re] of [
    ["PNPM_OPTION_REJECTED", /Unknown option:\s*['"]ignore-pnpmfile['"]/i],
    ["CLI_COMMAND_NOT_FOUND", /command ["']?esbuild["']? not found|(?:ENOENT[^\n]*esbuild|esbuild[^\n]*ENOENT)|esbuild:\s*(?:command )?not found/i],
    ["MODULE_RESOLUTION_FAILED", /MODULE_NOT_FOUND|Cannot find module|ERR_MODULE_NOT_FOUND/i],
    ["DARWIN_OPTIONAL_PACKAGE_MISSING", /(?:@esbuild\/darwin-arm64[^\n]*(?:not found|could not be found|missing))|Cannot find module ['"]@esbuild\/darwin-arm64/i],
    ["WRONG_PLATFORM_PACKAGE", /installed esbuild (?:on|for) another platform|installed for another platform|different platform than the one|Bad CPU type|Exec format error/i],
    ["BINARY_VERSION_MISMATCH", /Expected ["'][0-9.]+["'] but got ["'][0-9.]+["']|Host version [^\n]*does not match binary version/i],
    ["PERMISSION_DENIED", /EACCES|Permission denied/i],
    ["PNPM_EXEC_FAILED", /ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL|ERR_PNPM_RECURSIVE_FAIL/i],
  ]) if (re.test(text)) signatures.push(id);
  const source = path.join(stage, "source");
  const apiPath = path.join(source, "artifacts", "api-server", "package.json");
  const version = value => typeof value === "string" && /^[\d.^~><*| =-]{1,80}$/.test(value) ? value : "NOT_AVAILABLE";
  const api = JSON.parse(read(apiPath, 128 * 1024));
  const apiRequire = createRequire(apiPath);
  function packageInfo(resolver, name) {
    let p;
    // Enumerate lookup paths without resolving/loading any external package.
    for (const directory of resolver.resolve.paths(name) || []) {
      if (!directory.startsWith(stage + path.sep)) continue;
      const candidate = path.join(directory, name, "package.json");
      try { fs.lstatSync(candidate); p = candidate; break; }
      catch (e) { if (e.code !== "ENOENT" && e.code !== "ENOTDIR") return { status: "UNSAFE_OR_UNREADABLE" }; }
    }
    if (!p) return { status: "NOT_RESOLVED_INSIDE_FAILED_STAGE" };
    try {
      p = internal(p);
      const pkg = JSON.parse(read(p, 128 * 1024));
      if (pkg.name !== name) return { status: "NAME_MISMATCH" };
      return { status: "METADATA_FOUND_INSIDE_FAILED_STAGE", version: version(pkg.version), path: p };
    } catch { return { status: "UNSAFE_OR_UNREADABLE" }; }
  }
  const es = packageInfo(apiRequire, "esbuild");
  const native = es.path ? packageInfo(createRequire(es.path), "@esbuild/darwin-arm64") : { status: "NOT_CHECKED" };
  function fileState(p) {
    try {
      const real = internal(p), s = fs.statSync(real);
      return !s.isFile() ? "NOT_A_FILE" : s.mode & 0o111 ? "FILE_EXECUTABLE" : "FILE_NOT_EXECUTABLE";
    } catch (e) { return e.code === "ENOENT" ? "ABSENT_OR_DANGLING" : "UNSAFE_OR_UNREADABLE"; }
  }
  return { schema: "gp.mac-nucleus.esbuild-diagnostic.v1", status: "READ_ONLY_DIAGNOSTIC",
    stageFolder: stageName, sourceCommit: pin, failedStep: "esbuild-toolcheck",
    logBytes: size, sampledLogBytes: log.length,
    sampledLogSha256: crypto.createHash("sha256").update(log).digest("hex"),
    failureSignatures: signatures.length ? signatures : ["UNCLASSIFIED_WITHHELD"],
    declaredEsbuild: version(api.devDependencies?.esbuild || api.dependencies?.esbuild),
    esbuildPackage: { status: es.status, version: es.version || null },
    darwinArm64Package: { status: native.status, version: native.version || null },
    apiBinLink: fileState(path.join(source, "artifacts/api-server/node_modules/.bin/esbuild")),
    esbuildCliTarget: es.path ? fileState(path.join(path.dirname(es.path), "bin/esbuild")) : "NOT_CHECKED",
    darwinBinary: native.path ? fileState(path.join(path.dirname(native.path), "bin/esbuild")) : "NOT_CHECKED",
    rawLogReturned: false, binaryExecuted: false, packageManagerInvoked: false,
    sourceModified: false, buildProcessTermination: "NOT_INDEPENDENTLY_VERIFIED", productionReady: false };
}
function command() {
  return `node --input-type=commonjs <<'GP_ESBUILD_READ_ONLY'\n` +
    `try{const result=(${collect.toString()})();console.log(JSON.stringify(result));}` +
    `catch(e){const reason=typeof e.code==="string"&&/^[A-Z_]+$/.test(e.code)?e.code:"FAILED_STAGE_DIAGNOSTIC_IO";` +
    `console.log(JSON.stringify({status:"STOPPED",reason,productionReady:false}));process.exitCode=1;}\nGP_ESBUILD_READ_ONLY\n`;
}
function render() {
  const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mac esbuild — read-only diagnosis</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:980px;margin:32px auto;padding:0 24px;color:#172331}textarea{width:100%;height:400px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px}button{font:inherit;padding:12px 18px;background:#14548c;color:white;border:0;border-radius:6px;cursor:pointer}.notice{background:#fff3da;padding:16px;border-left:5px solid #aa6400}code{overflow-wrap:anywhere}</style>
<h1>Mac esbuild: read-only diagnosis</h1><p class="notice">Target: <code>$HOME/GuardianPosseHub-isolated-build.U4NUA6</code>. This command does not retry the build, install anything, run esbuild, enable hooks, contact the network, change files or restart services.</p>
<p>It binds the failed build receipt to the exact source pin and step, classifies at most 32 KiB from the private esbuild log, and resolves package metadata and file presence inside that failed stage only. No package code or native binary is executed. Raw log text, paths outside the stage and private receipt details are withheld.</p>
<p>Copy the complete command into Terminal on the Mac, without sudo. Return only its final sanitized JSON.</p>
<button id="copy" type="button">Copy read-only diagnostic</button><span id="status" role="status"></span><textarea id="command" readonly spellcheck="false" aria-label="Complete read-only esbuild diagnostic">${esc(command())}</textarea>
<p>If the result is unclassified or stopped, keep the failed stage. Do not run <code>pnpm rebuild</code>, enable install hooks, copy another machine's node_modules, or restart the Hub. This diagnostic does not prove subprocess termination or production readiness.</p>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { collect, command, render };
if (require.main === module) {
  const fs = require("node:fs"), output = process.argv[2];
  if (!output) throw Error("Usage: mac-nucleus-esbuild-diagnostic.cjs NEW_HTML");
  fs.writeFileSync(output, render(), { flag: "wx", mode: 0o600 });
}
