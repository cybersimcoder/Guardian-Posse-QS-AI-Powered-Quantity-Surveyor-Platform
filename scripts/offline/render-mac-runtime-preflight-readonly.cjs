"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build(binding, { processOnly = false, metadataOnly = false } = {}) {
  const code = fs.readFileSync(path.join(__dirname, "mac-runtime-preflight-readonly.cjs"), "utf8");
  const command = `env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_RUNTIME_PREFLIGHT'\n` +
    `const observer={exports:{}};(function(require,module,exports){\n${code}\n})(require,observer,observer.exports);\n` +
    `try{console.log(JSON.stringify(observer.exports.${processOnly ? "diagnoseProcessMetadata()" : `collect({binding:${JSON.stringify(binding)},metadataOnly:${JSON.stringify(metadataOnly)}})`}));}\n` +
    `catch(e){console.log(JSON.stringify({schema:"${processOnly ? "gp.mac.process-metadata-diagnostic.v1" : metadataOnly ? "gp.mac.runtime-metadata-recheck.v1" : "gp.mac.runtime-preflight-readonly.v1"}",status:"STOPPED",` +
    `reason:typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"READ_ONLY_PREREQUISITE_OR_IO_FAILED",` +
    `applicationProcessesStarted:false,servicesChanged:false,writesRequested:false,productionReady:false}));process.exitCode=1;}\n` +
    `GP_MAC_RUNTIME_PREFLIGHT\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(binding) {
  const { command, sha256 } = build(binding);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — read-only runtime preflight</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:32px auto;padding:0 24px;background:#f6f8fb;color:#172331}
section{padding:22px;background:white;border:1px solid #ced8e2;border-radius:10px;margin:18px 0}
.warning{border-left:5px solid #aa6400;background:#fff3da;padding:16px}code{overflow-wrap:anywhere}
button{font:inherit;background:#14548c;color:white;border:0;border-radius:6px;padding:12px 18px;cursor:pointer}
textarea{box-sizing:border-box;width:100%;height:390px;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Mac Hub: read-only runtime preflight</h1>
<p class="warning"><strong>Observation only—not a launch command.</strong> Run without sudo on the physical Apple Silicon Mac using the existing Node 22+.
No installation, compilation, application startup, SQL, HTTP requests, key access, operational-config reads or service changes.</p>
<section><h2>Bound candidate</h2>
<p>Commit: <code>${esc(binding.sourceCommit)}</code><br>Stage: <code>$HOME/${esc(binding.buildParentFolder)}/${esc(binding.stageFolder)}</code></p>
<ul><li>Checks three small metadata inventories/receipts against previously returned hashes. Rehashes only four pinned source files: API startup, database library, normal startup script and API package manifest. Does not repeat the full source/output audit.</li>
<li>Runs exactly three bounded OS metadata commands: <code>/bin/ps</code> once and <code>/usr/sbin/lsof</code> twice. These are subprocesses; no candidate application or package-manager code is executed.</li>
<li>Inspects current-user process IDs/groups/executable classes and working-directory associations with the retained stage, its short temporary sibling and the conventional working-Hub path.</li>
<li>Lists visible TCP listeners by PID, port, owner category and loopback/wildcard classification. Does not emit IP addresses, full executable paths, process arguments, environments or raw tool output.</li>
<li>The metadata utilities receive a minimal environment without operational secrets and use the stock macOS metadata interface. Tool errors, permission warnings, timeouts, malformed records or truncated output produce UNKNOWN—not a fallback, elevated-permission retry or an availability claim.</li>
<li>Reads at most 32 MiB, with a 30-second elapsed budget and a five-second timeout per OS command. Files are opened read-only without following symlinks and checked for changes.</li></ul>
<p>Source-text observations and dependency declarations are not enforcement or dependency-payload verification. No browser/API routing test is performed. Current working directories do not prove historical build-process termination; visible listeners do not prove port availability or service identity.</p></section>
<section><h2>Copy and paste</h2><p>Copy the complete command into Mac Terminal. Return only the final sanitized JSON—not operational files or logs.</p>
<button id="copy" type="button">Copy read-only runtime preflight</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete runtime preflight command">${esc(command)}</textarea></section>
<section><h2>Interpret the result</h2>
<p><code>METADATA_OBSERVED_RUNTIME_LAUNCH_BLOCKED</code> means metadata collection succeeded, not that launch is safe.
<code>PARTIAL_METADATA_RUNTIME_LAUNCH_BLOCKED</code> means at least one OS observation is incomplete.
<code>STOPPED</code> means a prerequisite, binding or I/O check refused.</p>
<p>All results retain <code>productionReady: false</code>. Preserve the stage and working Hub. Do not kill processes, free ports, rebuild, delete files or start a service to bypass a result.</p>
<p>Checksum of the complete command: <code>${sha256}</code>. This is an unsigned observation, not a release signature.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
function renderProcessDiagnostic() {
  const { command, sha256 } = build(null, { processOnly: true });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — process collector diagnostic</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 24px;color:#172331;background:#f6f8fb}
section{background:white;border:1px solid #ced8e2;border-radius:10px;padding:22px;margin:18px 0}code{overflow-wrap:anywhere}
button{font:inherit;background:#14548c;color:white;border:0;border-radius:6px;padding:12px 18px}
textarea{width:100%;box-sizing:border-box;height:350px;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Diagnose the process collector only</h1>
<p><strong>Read-only observation, not candidate execution.</strong> Run without sudo on the same Mac.</p>
<section><h2>Scope</h2><ul>
<li>Runs the original <code>/bin/ps</code> metadata query exactly once, with a five-second timeout and 1 MiB output limit.</li>
<li>Returns only command outcome and aggregate parsing counts. Never prints process IDs, executable paths, command lines, environments, raw output or error text.</li>
<li>Does not run lsof again, read candidate files, repeat passed integrity checks, contact the database or network, start applications, change services or repair anything.</li>
<li>Classifies why the original parser refused; does not relax it or declare the missing correlation fixed. A matching fresh sample does not explain the earlier failure.</li></ul></section>
<section><h2>Copy and paste</h2><p>Paste the complete command into Mac Terminal, then return only the final JSON.</p>
<button id="copy" type="button">Copy process-only diagnostic</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete process-only diagnostic">${esc(command)}</textarea></section>
<section><h2>Preserve everything</h2><p>Do not stop processes, free ports, rebuild, delete anything or use sudo.
All outcomes retain <code>productionReady: false</code>. This does not prove historical termination, runtime identity, port availability or isolation.</p>
<p>Complete-command checksum: <code>${sha256}</code>. Not a release signature.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
function renderMetadataRecheck(binding) {
  const { command, sha256 } = build(binding, { metadataOnly: true });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — corrected OS metadata recheck</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:32px auto;padding:0 24px;color:#172331;background:#f6f8fb}
section{background:white;border:1px solid #ced8e2;border-radius:10px;padding:22px;margin:18px 0}code{overflow-wrap:anywhere}
button{font:inherit;background:#14548c;color:white;border:0;border-radius:6px;padding:12px 18px}
textarea{width:100%;box-sizing:border-box;height:350px;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Corrected process/listener metadata recheck</h1>
<p><strong>Read-only observation—not application startup.</strong> Run without sudo on the same Mac.</p>
<section><h2>Exact scope</h2>
<p>Previously verified candidate context: <code>${esc(binding.sourceCommit)}</code>, <code>${esc(binding.stageFolder)}</code>.</p>
<ul><li>Runs the same three bounded OS utilities: ps once, lsof twice. Queries working-directory associations and visible TCP listeners.</li>
<li>Validates every ps row. Well-formed rows reporting another UID are counted and excluded from operator metadata. Malformed rows, warnings, errors and timeouts still refuse correlation.</li>
<li>Checks owned directory metadata, but reads no candidate file bodies or receipts. Does not repeat any source/output hashing. Earlier source bindings and runtime requirements remain explicitly NOT_RECHECKED, not newly verified.</li>
<li>Returns only sanitized IDs/groups, executable classes, directory-scope labels and listener classifications. Never emits process arguments, environments, full paths, IP addresses or raw tool output.</li>
<li>Five-second limit and 1 MiB output cap per tool, with a 30-second elapsed budget. No SQL, HTTP, package manager, keys, operational configuration, application startup or service changes.</li></ul>
<p>Current UID-filtered process metadata is not human identity or execution authority. Directory associations do not prove code identity or historical termination. Visible sockets do not prove a port is free or reserved.</p></section>
<section><h2>Copy and paste</h2><p>Paste the complete command into Mac Terminal. Return only its final JSON.</p>
<button id="copy" type="button">Copy corrected metadata recheck</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Corrected OS metadata recheck">${esc(command)}</textarea></section>
<section><h2>Keep runtime blocked</h2>
<p>Expected schema: <code>gp.mac.runtime-metadata-recheck.v1</code>. A completed collection reports
<code>METADATA_OBSERVED_RUNTIME_LAUNCH_BLOCKED</code>; incomplete observations remain partial or STOPPED.</p>
<p>Expect <code>sourceFilesRehashed: 0</code>, <code>candidateFileBodiesRead: false</code> and <code>bytesRead: 0</code>.
The number of excluded UID rows is a fresh observation, not necessarily the two seen previously.</p>
<p>Preserve the working Hub and retained build. Do not stop processes, free ports, rebuild, delete files or use sudo. All results retain <code>productionReady: false</code>.</p>
<p>Complete-command checksum: <code>${sha256}</code>. Not a release signature.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render, renderProcessDiagnostic, renderMetadataRecheck };
