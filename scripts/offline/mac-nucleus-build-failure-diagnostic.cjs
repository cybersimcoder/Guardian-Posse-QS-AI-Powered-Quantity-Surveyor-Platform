"use strict";
// Read-only retained-stage diagnosis. No Git, package manager, compiler or app execution.
function collect({ home = process.env.HOME, host = {
  platform: process.platform, arch: process.arch, uid: process.getuid?.(),
}, stageName = "GuardianPosseHub-isolated-build.Tkx53d",
pin = "3d05c99ab8bf6d422d91709f0564e5682f61d553" } = {}) {
  const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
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
  function open(relative) {
    if (!/^[A-Za-z0-9_./-]+$/.test(relative) || relative.split("/").some(p => !p || p === "." || p === ".."))
      fail("UNSAFE_DIAGNOSTIC_INPUT");
    const p = path.join(stage, relative), s = fs.lstatSync(p), real = fs.realpathSync(p);
    if (!s.isFile() || s.isSymbolicLink() || !real.startsWith(stage + path.sep))
      fail("UNSAFE_DIAGNOSTIC_INPUT");
    const fd = fs.openSync(real, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.uid !== host.uid) { fs.closeSync(fd); fail("UNSAFE_DIAGNOSTIC_INPUT"); }
    return { fd, size: stat.size };
  }
  function sample(relative, max, completeRequired = false) {
    const { fd, size } = open(relative);
    try {
      if (completeRequired && size > max) fail("OVERSIZED_DIAGNOSTIC_INPUT");
      const first = Buffer.alloc(Math.min(size, Math.ceil(max / 2)));
      const last = Buffer.alloc(Math.min(size - first.length, max - first.length));
      if (fs.readSync(fd, first, 0, first.length, 0) !== first.length ||
          fs.readSync(fd, last, 0, last.length, size - last.length) !== last.length ||
          fs.fstatSync(fd).size !== size) fail("DIAGNOSTIC_INPUT_CHANGED");
      return { bytes: Buffer.concat([first, last]), size, complete: size <= max };
    } finally { fs.closeSync(fd); }
  }
  const receipt = JSON.parse(sample("build-receipt.json", 1024 * 1024, true).bytes);
  if (receipt.schema !== "gp.mac-hub.isolated-build.v1" || receipt.sourceCommit !== pin ||
      receipt.status !== "NATIVE_BUILD_FAILED" || receipt.productionReady !== false ||
      !Array.isArray(receipt.steps)) fail("FAILED_BUILD_BINDING_MISMATCH");
  const index = receipt.steps.findIndex(s => s.id === "guardian-qs-typecheck");
  const step = receipt.steps[index];
  if (index < 0 || step.status !== "FAILED" || step.log !== `logs/${index}-guardian-qs-typecheck.log` ||
      receipt.steps.filter(s => s.id === "guardian-qs-typecheck").length !== 1)
    fail("FAILED_STEP_BINDING_MISMATCH");
  const log = sample(step.log, 32768);
  const text = log.bytes.toString("utf8").replace(/\x1b\[[0-9;]*m/g, "");
  const terminalFailures = [
    ["POSTBUILD_SOURCE_MUTATION", "STOP: unexpected staged source mutation"],
    ["POSTBUILD_SOURCE_TYPE_MUTATION", "STOP: build altered a source file type"],
    ["POSTBUILD_LOCKFILE_MUTATION", "STOP: lockfile changed during compilation"],
    ["SOURCE_REVERIFICATION_FAILED", "STOP: source checkout is not clean"],
    ["LINKED_BUILD_OUTPUT", "STOP: linked build output"],
  ];
  const terminalFailureCategory = receipt.failure === undefined ? "NO_TERMINAL_FAILURE_MESSAGE" :
    terminalFailures.find(([, message]) => receipt.failure === message)?.[0] || "UNCLASSIFIED_WITHHELD";
  // Only locations and numeric TS codes leave the Mac. Compiler message bodies stay private.
  const locations = [], seen = new Set();
  for (const match of text.matchAll(/(?:^|\n)([^\r\n]+?)\((\d+),(\d+)\):\s*error\s+TS(\d+):/g)) {
    let file = match[1].trim();
    if (file.startsWith(stage + "/source/artifacts/guardian-qs/"))
      file = file.slice((stage + "/source/artifacts/guardian-qs/").length);
    if (!/^(?:src\/[A-Za-z0-9_./-]{1,220}\.tsx?|vite\.config\.ts)$/.test(file) ||
        file.split("/").some(p => p === ".." || p === ".")) file = "PATH_WITHHELD";
    const row = { file, line: Number(match[2]), column: Number(match[3]), code: "TS" + match[4] };
    if (![row.line, row.column].every(n => Number.isSafeInteger(n) && n > 0) ||
        !/^TS\d{3,5}$/.test(row.code)) continue;
    const key = JSON.stringify(row);
    if (!seen.has(key) && locations.length < 80) { seen.add(key); locations.push(row); }
  }
  const codes = [...new Set([...text.matchAll(/\berror\s+TS(\d{3,5}):/g)].map(m => "TS" + m[1]))].sort();
  const sourceOnly = ["artifacts/api-server/src/services/legalVerifyVerifierAssets.generated.ts",
    "artifacts/guardian-qs/public/product-catalog.json"];
  const knownGeneratedChanges = Array.isArray(receipt.generatedSourceChanges) ?
    receipt.generatedSourceChanges.filter(r => sourceOnly.includes(r?.path)).map(r => r.path) : [];
  return { schema: "gp.mac-nucleus.build-failure-diagnostic.v1", status: "READ_ONLY_DIAGNOSTIC",
    sourceCommit: pin, stageFolder: stageName, failedStep: "guardian-qs-typecheck",
    terminalFailureCategory,
    originalSourceReverification: receipt.originalSourceReverification === "PASS" ? "PASS" : "NOT_COMPLETED",
    artifactInventoryRecorded: /^[a-f0-9]{64}$/.test(receipt.artifactInventorySha256 || ""),
    logBytes: log.size, sampledLogBytes: log.bytes.length, sampleComplete: log.complete,
    sampledLogSha256: crypto.createHash("sha256").update(log.bytes).digest("hex"),
    typeScriptCodes: codes, sourceLocations: locations, sourceLocationsLimit: 80, knownGeneratedChanges,
    rawLogsReturned: false, rawReceiptReturned: false, compilerMessagesReturned: false,
    sourceFilesRead: false, packageManagerInvoked: false, compilerInvoked: false,
    filesChanged: false, servicesRestarted: false, buildProcessTermination: "NOT_INDEPENDENTLY_VERIFIED",
    productionReady: false };
}
function command() {
  return `node --input-type=commonjs <<'GP_NUCLEUS_BUILD_DIAGNOSTIC'\n` +
    `try { console.log(JSON.stringify((${collect.toString()})())); } catch(e) {` +
    `const reason=typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"DIAGNOSTIC_IO_FAILED";` +
    `console.log(JSON.stringify({status:"STOPPED",reason,productionReady:false}));process.exitCode=1;}\n` +
    `GP_NUCLEUS_BUILD_DIAGNOSTIC\n`;
}
function render() {
  const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nucleus / PCM — read-only build diagnosis</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:980px;margin:32px auto;padding:0 24px;color:#172331}textarea{width:100%;height:420px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px}button{font:inherit;padding:12px 18px;background:#14548c;color:white;border:0;border-radius:6px;cursor:pointer}.notice{background:#fff3da;padding:16px;border-left:5px solid #aa6400}code{overflow-wrap:anywhere}</style>
<h1>Nucleus compression / PCM governance: diagnose the remaining build gates</h1>
<p class="notice"><strong>Read-only. Run on the Mac, without sudo.</strong> Target: <code>$HOME/GuardianPosseHub-isolated-build.Tkx53d</code>. No rebuild, installation, source changes, application execution, network access or service restart.</p>
<p>The retained build passed the Nucleus SDK, Hub API and governance-monitor compilation steps. Guardian QS's TypeScript check failed; final artifact inventory was not recorded. This command binds the private receipt to the exact candidate, classifies the terminal failure and samples at most 32 KiB of that one compiler log.</p>
<p>It returns only structured error codes and sanitized source locations. Compiler message bodies, raw receipts, raw logs and external paths stay private. A truncated sample is explicitly labeled. It does not read source files or execute source/package code.</p>
<p>Copy the complete command into Mac Terminal. Return only the final sanitized JSON line.</p>
<button id="copy" type="button">Copy read-only diagnostic</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete read-only diagnostic">${esc(command())}</textarea>
<p>Preserve both review checkouts and both build stages. Do not delete them, enable hooks, patch the Mac checkout, rerun the build or activate the candidate to bypass a failure. Successful compilation is not live Nucleus routing, compression measurement, PCM acceptance or production readiness.</p>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { collect, command, render };
if (require.main === module) {
  const fs = require("node:fs"), output = process.argv[2];
  if (!output) throw Error("Usage: mac-nucleus-build-failure-diagnostic.cjs NEW_HTML");
  fs.writeFileSync(output, render(), { flag: "wx", mode: 0o600 });
}
