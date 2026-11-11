"use strict";
function collectMutations({ home = process.env.HOME, host = {
  platform: process.platform, arch: process.arch, uid: process.getuid?.(),
}, diagnose } = {}) {
  const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
  diagnose ||= require("./mac-nucleus-build-failure-diagnostic.cjs").collect;
  const bound = diagnose({ home, host });
  const fail = code => { throw Object.assign(Error(code), { code }); };
  if (bound.status !== "READ_ONLY_DIAGNOSTIC" || bound.terminalFailureCategory !== "POSTBUILD_SOURCE_MUTATION" ||
      bound.sourceCommit !== "3d05c99ab8bf6d422d91709f0564e5682f61d553" ||
      bound.stageFolder !== "GuardianPosseHub-isolated-build.Tkx53d") fail("SOURCE_MUTATION_BINDING_MISMATCH");
  home = fs.realpathSync(home);
  const stage = path.join(home, bound.stageFolder), source = path.join(stage, "source");
  const sha = b => crypto.createHash("sha256").update(b).digest("hex");
  function safePath(p) {
    if (typeof p !== "string" || path.isAbsolute(p) || /[\\\x00-\x1f\x7f]/.test(p) ||
        p.split("/").some(s => !s || s === "." || s === "..")) fail("INVALID_INVENTORY_PATH");
    return p;
  }
  function parents(root, relative) {
    const parts = safePath(relative).split("/");
    for (let i = 0; i < parts.length; i++) {
      const p = i === 0 ? root : path.join(root, ...parts.slice(0, i)), s = fs.lstatSync(p);
      if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid) fail("UNSAFE_SOURCE_PARENT");
    }
  }
  function metadata(relative, max) {
    parents(stage, relative);
    const p = path.join(stage, relative), s = fs.lstatSync(p);
    if (!s.isFile() || s.isSymbolicLink() || s.uid !== host.uid || s.size > max) fail("UNSAFE_INVENTORY_METADATA");
    const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.uid !== host.uid || stat.size !== s.size) fail("INVENTORY_METADATA_CHANGED");
      const b = Buffer.alloc(stat.size);
      if (fs.readSync(fd, b, 0, b.length, 0) !== b.length || fs.fstatSync(fd).size !== b.length)
        fail("INVENTORY_METADATA_CHANGED");
      return b;
    } finally { fs.closeSync(fd); }
  }
  const receipt = JSON.parse(metadata("build-receipt.json", 1024 * 1024));
  if (receipt.sourceCommit !== bound.sourceCommit || receipt.status !== "NATIVE_BUILD_FAILED" ||
      receipt.failure !== "STOP: unexpected staged source mutation" || receipt.productionReady !== false ||
      !/^[a-f0-9]{64}$/.test(receipt.sourceInventorySha256 || "")) fail("SOURCE_MUTATION_BINDING_MISMATCH");
  const bytes = metadata("source-inventory.json", 16 * 1024 * 1024);
  if (sha(bytes) !== receipt.sourceInventorySha256) fail("SOURCE_INVENTORY_HASH_MISMATCH");
  const rows = JSON.parse(bytes), names = new Set();
  if (!Array.isArray(rows) || !rows.length || rows.length > 100000) fail("INVALID_SOURCE_INVENTORY");
  // Validate every row before any source contents are read.
  for (const r of rows) {
    safePath(r.path);
    if (!["100644", "100755", "120000"].includes(r.mode) || !/^[a-f0-9]{64}$/.test(r.sha256 || "") ||
        !Number.isSafeInteger(r.bytes) || r.bytes < 0 || names.has(r.path)) fail("INVALID_SOURCE_INVENTORY");
    const parts = r.path.split("/"), name = parts.at(-1);
    if (parts.some(p => [".git", "node_modules", ".ssh", ".aws", ".gnupg", ".guardianposse", ".gp-nucleus"].includes(p)) ||
        ((name === ".env" || name.startsWith(".env.")) && !/\.(example|sample|template)$/.test(name)) ||
        /\.(keychain|key|p12|pfx)$/i.test(name) ||
        (/\.pem$/i.test(name) && !/(\.pub\.pem$|public)/i.test(name))) fail("FORBIDDEN_INVENTORY_PATH");
    names.add(r.path);
  }
  const start = Date.now(), maxBytes = 2 * 1024 ** 3, buffer = Buffer.alloc(65536);
  const changes = [];
  let bytesRead = 0, comparedFiles = 0, changedFiles = 0, limitReached = false;
  function record(row, state, afterSha256 = null) {
    changedFiles++;
    if (changes.length >= 80) return;
    const visible = /^(?:artifacts|lib|scripts)\/[A-Za-z0-9_./-]{1,300}$/.test(row.path) ||
      ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.json", "tsconfig.base.json"].includes(row.path);
    const permitted = row.path === "artifacts/api-server/src/services/legalVerifyVerifierAssets.generated.ts" ||
      row.path === "artifacts/guardian-qs/public/product-catalog.json" || row.path.startsWith("artifacts/guardianposse-grid/public/");
    changes.push({ path: visible ? row.path : "PATH_WITHHELD", state, beforeSha256: row.sha256,
      afterSha256, permittedByPinnedBuilder: permitted });
  }
  for (const row of rows) {
    if (Date.now() - start > 60000 || bytesRead >= maxBytes) { limitReached = true; break; }
    parents(source, row.path);
    const p = path.join(source, row.path);
    let s;
    try { s = fs.lstatSync(p); } catch (e) {
      if (e.code !== "ENOENT") throw e;
      comparedFiles++; record(row, "MISSING"); continue;
    }
    if (s.uid !== host.uid) { comparedFiles++; record(row, "OWNER_CHANGED"); continue; }
    if (row.mode === "120000") {
      comparedFiles++;
      if (!s.isSymbolicLink()) { record(row, "TYPE_CHANGED"); continue; }
      const after = sha(Buffer.from(fs.readlinkSync(p))); // Never follow the link.
      if (after !== row.sha256) record(row, "LINK_METADATA_CHANGED", after);
      continue;
    }
    if (!s.isFile() || s.isSymbolicLink()) { comparedFiles++; record(row, "TYPE_CHANGED"); continue; }
    if (bytesRead + s.size > maxBytes) { limitReached = true; break; }
    const real = fs.realpathSync(p);
    if (!real.startsWith(source + path.sep)) fail("SOURCE_PATH_ESCAPED");
    const fd = fs.openSync(real, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    let after;
    try {
      const initial = fs.fstatSync(fd);
      if (!initial.isFile() || initial.uid !== host.uid || initial.size !== s.size) fail("SOURCE_CHANGED_DURING_SCAN");
      const hash = crypto.createHash("sha256"); let position = 0;
      while (position < initial.size) {
        if (Date.now() - start > 60000) { limitReached = true; break; }
        const n = fs.readSync(fd, buffer, 0, Math.min(buffer.length, initial.size - position), position);
        if (!n) fail("SOURCE_CHANGED_DURING_SCAN");
        hash.update(buffer.subarray(0, n)); position += n; bytesRead += n;
      }
      if (limitReached) break;
      const final = fs.fstatSync(fd);
      if (final.size !== initial.size || final.mtimeMs !== initial.mtimeMs) fail("SOURCE_CHANGED_DURING_SCAN");
      after = hash.digest("hex");
    } finally { fs.closeSync(fd); }
    comparedFiles++;
    if (after !== row.sha256) record(row, "BYTES_CHANGED", after);
    else if (Boolean(s.mode & 0o111) !== (row.mode === "100755")) record(row, "EXECUTABLE_MODE_CHANGED", after);
  }
  return { schema: "gp.mac-nucleus.source-mutation-diagnostic.v1", status: "READ_ONLY_DIAGNOSTIC",
    sourceCommit: bound.sourceCommit, stageFolder: bound.stageFolder, sourceInventoryHashVerified: true,
    originalSourceReverification: bound.originalSourceReverification, inventoriedFiles: rows.length, comparedFiles,
    comparisonComplete: !limitReached && comparedFiles === rows.length, bytesRead, changedFiles,
    changedSources: changes, changedSourcesLimit: 80, maxBytes, maxSeconds: 60,
    sourceContentsReturned: false, filesChanged: false, packageManagerInvoked: false, compilerInvoked: false,
    servicesRestarted: false, registryOrReleaseSignaturesVerified: false, productionReady: false };
}
function command() {
  const { collect } = require("./mac-nucleus-build-failure-diagnostic.cjs");
  return `node --input-type=commonjs <<'GP_NUCLEUS_SOURCE_MUTATION'\n` +
    `try { console.log(JSON.stringify((${collectMutations.toString()})({diagnose:${collect.toString()}}))); } catch(e) {` +
    `const reason=typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"SOURCE_DIAGNOSTIC_IO_FAILED";` +
    `console.log(JSON.stringify({status:"STOPPED",reason,productionReady:false}));process.exitCode=1;}\nGP_NUCLEUS_SOURCE_MUTATION\n`;
}
function render() {
  const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nucleus / PCM — identify tracked build changes</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:980px;margin:32px auto;padding:0 24px;color:#172331}textarea{width:100%;height:420px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px}button{font:inherit;padding:12px 18px;background:#14548c;color:white;border:0;border-radius:6px;cursor:pointer}.notice{background:#fff3da;padding:16px;border-left:5px solid #aa6400}code{overflow-wrap:anywhere}</style>
<h1>Nucleus compression / PCM governance: identify the source-integrity blocker</h1>
<p class="notice"><strong>Read-only. Run on the Mac, without sudo.</strong> Checks only <code>$HOME/GuardianPosseHub-isolated-build.Tkx53d</code>. No rebuild, dependency installation, network access, source changes or service restart.</p>
<p>Rechecks the failed build binding, verifies its retained source-inventory hash, and compares only inventoried source inputs in that isolated stage. It does not inspect the working Hub, review checkouts, credentials, runtime data, ignored dependencies or caches. Symbolic links are not followed.</p>
<p>The scan is bounded to 60 seconds and 2 GiB read, with at most 80 changed-file records. Source contents and compiler messages are never returned; only sanitized paths, change classifications and before/after checksums. If a budget is reached, the comparison is explicitly incomplete. Local hash consistency is not a release signature.</p>
<p>Copy the complete command into Terminal and return only its final sanitized JSON line. Keep the retained stage unchanged. Do not patch, delete, rebuild or broaden the integrity allowlist.</p>
<button id="copy" type="button">Copy read-only source comparison</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete read-only source comparison">${esc(command())}</textarea>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { collectMutations, command, render };
if (require.main === module) {
  const fs = require("node:fs"), output = process.argv[2];
  if (!output) throw Error("Usage: mac-nucleus-source-mutation-diagnostic.cjs NEW_HTML");
  fs.writeFileSync(output, render(), { flag: "wx", mode: 0o600 });
}
