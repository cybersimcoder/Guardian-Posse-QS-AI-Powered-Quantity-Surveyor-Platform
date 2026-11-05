"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build(binding) {
  const read = p => fs.readFileSync(path.join(__dirname, p), "utf8");
  const command = `node --input-type=commonjs <<'GP_NUCLEUS_POSTBUILD_READONLY'\n` +
    `const timestampGuard={exports:{}};\n(function(module,exports){\n${read("mac-generated-timestamp-guard.cjs")}\n})(timestampGuard,timestampGuard.exports);\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${read("mac-nucleus-postbuild-readonly.cjs")}\n})((name)=>name==="./mac-generated-timestamp-guard.cjs"?timestampGuard.exports:require(name),observer,observer.exports);\n` +
    `try { const result=observer.exports.collect({binding:${JSON.stringify(binding)}}); console.log(JSON.stringify(result)); }\n` +
    `catch(e){const reason=typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"READ_ONLY_PREREQUISITE_OR_IO_FAILED";\n` +
    `console.log(JSON.stringify({schema:"gp.mac-nucleus.postbuild-readonly.v1",status:"STOPPED",reason,...(typeof e.inventoryPath==="string"?{inventoryPath:e.inventoryPath}:{}),writesPerformed:false,subprocessesStarted:false,productionReady:false}));process.exitCode=1;}\n` +
    `GP_NUCLEUS_POSTBUILD_READONLY\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(binding) {
  const { command, sha256 } = build(binding);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — read-only postbuild verification</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}
section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}
code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}
button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}
textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Mac Hub: verify inventoried build outputs</h1>
<p class="warning"><strong>Read only, not activation.</strong> Run without sudo on the physical Apple Silicon Mac.
No compilation, package installation, subprocesses, network calls, receipt writes or service changes.</p>
<section><h2>Exact observation scope</h2><p>Source commit: <code>${esc(binding.sourceCommit)}</code><br>
Stage: <code>$HOME/${binding.buildParentFolder ? esc(binding.buildParentFolder) + "/" : ""}${esc(binding.stageFolder)}</code><br>
Recorded inventory: <code>${esc(binding.artifactInventorySha256)}</code></p>
<ul><li>Confirms the retained success receipt reports ${binding.stepCount} passing steps and ${binding.targetCount} compiled targets.</li>
<li>Verifies the inventory hash against your returned checksum, then streams and hashes all ${binding.artifactCount} inventoried output files.</li>
<li>Checks original and postbuild inventory metadata and generated-change receipts for consistency.</li>
<li>Rechecks changed generated-file bytes and both metadata preimages. The two exact metadata files must differ only in their literal UTC generation timestamp.</li>
<li>Does not inspect the working Hub, old stages, keys, database, models, dependency trees or caches. The only permitted node_modules file is the inventory-bound generated SDK launcher; it is hashed, never executed. The original review checkout is not read.</li>
<li>Does not rehash every unchanged source payload or search for unlisted files. These limitations are explicit in the result.</li>
<li>Bounds reads to 2 GiB and checks a 120-second budget during the observation. Budget exhaustion stops rather than returning verified.</li></ul>
<p>The build receipt and command are unsigned observations. Hash correspondence is not release signing, independent hardware attestation, process-group termination, runtime acceptance, fresh compliance evidence or proof of Nucleus/PCM routing.</p></section>
<section><h2>Copy and paste</h2><p>Copy the whole command into Mac Terminal. Return only its final sanitized JSON line, never private receipts or logs.</p>
<button id="copy" type="button">Copy read-only verification command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete read-only verification command">${esc(command)}</textarea></section>
<section><h2>Expected result</h2><p><code>INVENTORIED_OUTPUTS_VERIFIED</code> with <code>artifactsVerified: ${binding.artifactCount}</code>,
<code>timestampOnlyChangesVerified: 2</code>, <code>writesPerformed: false</code> and <code>productionReady: false</code>.</p>
<p>On <code>STOPPED</code>, return that final line and preserve all stages. Do not patch, rebuild, delete or activate anything to bypass the result.</p>
<p>Complete-command checksum: <code>${sha256}</code>. This is not a release signature.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render };
