"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build(binding, options = {}) {
  const read = p => fs.readFileSync(path.join(__dirname, p), "utf8");
  const command = `node --input-type=commonjs <<'GP_NUCLEUS_POSTBUILD_READONLY'\n` +
    `const timestampGuard={exports:{}};\n(function(module,exports){\n${read("mac-generated-timestamp-guard.cjs")}\n})(timestampGuard,timestampGuard.exports);\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${read("mac-nucleus-postbuild-readonly.cjs")}\n})((name)=>name==="./mac-generated-timestamp-guard.cjs"?timestampGuard.exports:require(name),observer,observer.exports);\n` +
    `try { const result=observer.exports.collect({binding:${JSON.stringify(binding)},...${JSON.stringify(options)}}); console.log(JSON.stringify(result)); }\n` +
    `catch(e){const reason=typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"READ_ONLY_PREREQUISITE_OR_IO_FAILED";\n` +
    `console.log(JSON.stringify({schema:"gp.mac-nucleus.postbuild-readonly.v1",status:"STOPPED",reason,...(typeof e.inventoryPath==="string"?{inventoryPath:e.inventoryPath}:{}),writesPerformed:false,subprocessesStarted:false,productionReady:false}));process.exitCode=1;}\n` +
    `GP_NUCLEUS_POSTBUILD_READONLY\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(binding, options = {}) {
  const { command, sha256 } = build(binding, options);
  const complete = options.verifyAllSource === true && options.scanUnlisted === true;
  if (options.captureBindingsOnly === true) return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — read-only completeness hash bindings</title><style>body{font:16px/1.6 system-ui;max-width:1050px;margin:32px auto;padding:0 22px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:420px;box-sizing:border-box;font:12px/1.5 monospace}</style>
<h1>Read-only completeness checks: first capture the metadata hashes</h1>
<p class="warning"><strong>Metadata capture only—not a repeated build or output check.</strong> The earlier inventoried-output check passed. This command reads no output payloads or candidate source-file contents, starts no subprocesses and writes no files.</p>
<section><h2>Exact binding</h2><p>Source: <code>${esc(binding.sourceCommit)}</code><br>Stage: <code>$HOME/${binding.buildParentFolder ? esc(binding.buildParentFolder) + "/" : ""}${esc(binding.stageFolder)}</code><br>Previously returned output inventory hash: <code>${esc(binding.artifactInventorySha256)}</code></p>
<h2>Numbered procedure</h2><ol><li>Use the same physical Apple Silicon Mac and existing Node 22+, without sudo. Preserve all retained source/build folders and receipts.</li><li>Copy and run the whole command below once. It opens only four declared metadata files: <code>build-receipt.json</code>, <code>build-artifact-inventory.json</code>, <code>source-inventory.json</code> and <code>postbuild-source-inventory.json</code>. Directories are checked for safe ownership and links.</li><li>It verifies the reported build identity, counts and output-inventory hash, checks local metadata consistency and pinned timestamp preimages, and rereads those same metadata files to detect changes. It returns only hashes, counts and bounded status fields—not private metadata contents or personal paths.</li><li>Return its single JSON line. A successful <code>POSTBUILD_METADATA_BINDINGS_CAPTURED</code> supplies the three missing hashes needed to bind the already-approved source/output completeness check. It does not itself perform that check.</li></ol>
<h2>Scope and evidence checklist</h2><ul><li>Receipt/source-inventory digests are captured from this current local observation, not fabricated, borrowed from an older stage or represented as signatures.</li><li>Candidate source and compiled-output payloads are not rehashed; no directories of output, source, dependencies or caches are enumerated.</li><li>The working Hub, original review checkout, previous builds, credentials, keys, models, databases, devices and services are outside scope.</li><li>No package-manager execution, network request, rebuild, cleanup, migration, runtime launch or service action.</li><li>Reads are capped at ${options.budgetBytes ? esc(String(options.budgetBytes)) : "2147483648"} bytes with a ${options.budgetMs ? esc(String(options.budgetMs / 1000)) : "120"}-second budget checked during the observation. Refusal preserves everything.</li></ul><p>These hashes bind a later observation; they do not establish historical build-time custody, full source provenance, release signing, native acceptance or production readiness. The operator installation starting point remains <code>docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md</code>; this supplement does not initiate it.</p></section>
<section><h2>Copy the read-only command</h2><button id="copy">Copy metadata-capture command</button><span id="status" role="status"></span><textarea id="command" readonly spellcheck="false" aria-label="Complete read-only metadata-capture command">${esc(command)}</textarea><p>Command SHA-256: <code>${sha256}</code>. Checksum only, not a signature.</p></section>
<section><h2>Next approved step</h2><p>After the returned hashes are matched to this stage, the second command will rehash inventoried regular source files, verify the one approved source alias and executable-bit semantics, and enumerate only declared compiled-output roots for unlisted files. Empty directories will be counted rather than misclassified as extra files. Dependency trees, caches and unlisted source files outside those output roots remain excluded. No application launch or service change is part of either step.</p><p>On <code>STOPPED</code>, return the final line without patching, deleting, rebuilding or substituting a different stage.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — read-only postbuild verification</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}
section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}
code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}
button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}
textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Mac Hub: ${complete ? "verify remaining source and output integrity" : "verify inventoried build outputs"}</h1>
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
${options.verifyAllSource ? "<li>Rehashes every regular source file in the postbuild inventory and checks Git executable-bit semantics. Verifies the sole approved source alias by its exact link text, target and link hash without following arbitrary links.</li>" : "<li>Does not rehash every unchanged source payload. This limitation is explicit in the result.</li>"}
${options.scanUnlisted ? "<li>Enumerates only the declared compiled-output roots, without following links. Stops on unlisted files, symlinks, special entries or observation changes. Empty directories are counted, not treated as unexpected files. Does not enumerate the SDK launcher's dependency directory.</li>" : "<li>Does not search for unlisted files. This limitation is explicit in the result.</li>"}
<li>Does not scan unlisted source files outside compiled-output roots. Uninventoried dependencies, caches and local state remain outside scope.</li>
<li>Bounds reads to 2 GiB and checks a 120-second budget during the observation. Budget exhaustion stops rather than returning verified.</li></ul>
${options.scanUnlisted ? "<p>Compiled-output enumeration is additionally capped at 100,000 entries and depth 64. It checks all files in those roots, not only executable extensions, and never deletes or ignores an unexpected file.</p>" : ""}
<p>The build receipt and command are unsigned observations. Hash correspondence is not release signing, independent hardware attestation, process-group termination, runtime acceptance, fresh compliance evidence or proof of Nucleus/PCM routing.</p></section>
<section><h2>Copy and paste</h2><p>Copy the whole command into Mac Terminal. Return only its final sanitized JSON line, never private receipts or logs.</p>
<button id="copy" type="button">Copy read-only verification command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete read-only verification command">${esc(command)}</textarea></section>
<section><h2>Expected result</h2><p><code>${complete ? "SOURCE_AND_OUTPUT_COMPLETENESS_VERIFIED" : "INVENTORIED_OUTPUTS_VERIFIED"}</code> with <code>artifactsVerified: ${binding.artifactCount}</code>,
<code>timestampOnlyChangesVerified: 2</code>, <code>writesPerformed: false</code> and <code>productionReady: false</code>.</p>
<p>On <code>STOPPED</code>, return that final line and preserve all stages. Do not patch, rebuild, delete or activate anything to bypass the result.</p>
<p>Complete-command checksum: <code>${sha256}</code>. This is not a release signature.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render };
