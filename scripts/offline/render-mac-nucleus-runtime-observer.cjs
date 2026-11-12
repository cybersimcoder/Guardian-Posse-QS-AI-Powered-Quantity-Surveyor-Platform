"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const source = fs.readFileSync(path.join(__dirname, "mac-nucleus-runtime-observer.cjs"), "utf8");
  const command = `node --input-type=commonjs <<'GP_NUCLEUS_RUNTIME_READONLY'\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${source}\n})(require,observer,observer.exports);\n` +
    `(async()=>{try{console.log(JSON.stringify(await observer.exports.collect({inspectFrontend:true})));}catch(e){\n` +
    `const reason=typeof e.code==="string"&&/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code)?e.code:"RUNTIME_OBSERVATION_STOPPED";\n` +
    `console.log(JSON.stringify({schema:"gp.mac-nucleus.runtime-observation.v1",status:"STOPPED",reason,localFilesWritten:false,servicesRestarted:false,productionReady:false}));process.exitCode=1;}})();\n` +
    `GP_NUCLEUS_RUNTIME_READONLY\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nucleus / PCM — production propagation and next Mac observation</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:410px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Nucleus compression / PCM governance</h1>
<p><strong>Objective: witness real authorized telemetry pass through Nucleus and verify its retained PCM/governance evidence.</strong></p>
<p class="warning">The returned inventory verified 1,063 outputs and six generated changes, including two timestamp-only changes.
That unsigned observation remains build evidence. It does not establish signing, native-runtime acceptance, PCM approval or production readiness.</p>
<section><h2>Production source updates</h2>
<ul><li>Mac installer now requires an existing Node 22+ / pnpm 10.26.1 pair, prevents Corepack network provisioning, freezes dependency installs and disables dependency/workspace hooks.</li>
<li>Native esbuild and the enforced Sovereign release build run before local-auth provisioning, Nucleus identity provisioning, schema and activation steps. Earlier installer stages still prepare host dependencies, PostgreSQL and environment configuration; the installer is not mutation-free. The release builds SDK, API and Guardian QS legal frontend before integrity inventory generation/checking.</li>
<li>Privacy and terms now share the versioned Nucleus/PCM installation supplement: local telemetry, raw-retaining codec confidentiality, receipt queues, configured destinations, optional mirrors, retention and authority/evidence limits. Counsel/customer review is separate.</li>
<li>The maintained production procedure and shared installation instructions require witnessed native telemetry, byte restoration and retained governance disposition; service health is not that proof.</li></ul>
<p>These changes are in maintained workspace source. They do not update the default Git branch, old archives, installed agents or the working Hub.
The verified <code>2d25185f0f00c7d3b32f348004696187e06c6571</code> stage is unchanged; its inventory cannot attest these later installer/legal changes.
A release carrying them needs its own source pin, build, complete delivered inventory, applicable signatures and native qualification.</p></section>
<section><h2>Copy/paste: read-only runtime observation</h2>
<p>Run without sudo on the physical Apple Silicon Mac using the selected Node 22+. It makes six unauthenticated, bounded GET requests:
Hub status on loopback ports 8080 and 18080, encoder/decoder health on 7340 and 7341, and two public frontend modules on 5173. These are known project ports, not a network scan.</p>
<p>It starts no candidate or subprocess, reads no filesystem configuration, credentials, signing keys, database or stages, and writes no local files. Existing servers may log the requests.
Status responses are capped at 16 KiB and public modules at 512 KiB, with five-second request timeouts. Only response classifications, codec status, source fingerprints and fixed session-contract markers are returned, never module bodies or identity values.</p>
<button id="copy" type="button">Copy read-only runtime command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete read-only Mac runtime command">${esc(command)}</textarea></section>
<section><h2>Expected output</h2>
<p><code>RUNTIME_ROUTES_OBSERVED_NOT_FLOW_PROOF</code> if any route returns valid JSON, otherwise <code>NO_CODEC_ROUTE_OBSERVED</code>.
Both results keep <code>liveFlowWitness: "NOT_PERFORMED"</code>, <code>pcmGovernanceAcceptance: "NOT_VERIFIED"</code>,
<code>servicesRestarted: false</code> and <code>productionReady: false</code>.</p>
<p>Return only the final sanitized JSON line. Do not send raw status responses, node identifiers, tokens, source or logs.
On missing/unsupported routes or <code>STOPPED</code>, preserve the installation. Do not restart, reinstall, patch, change ports or disable auth to bypass the result.</p>
<p>Command checksum: <code>${sha256}</code> (not a release signature).</p></section>
<section><h2>Live witness after runtime qualification</h2>
<p>On the correctly bound, authorized native runtime, use the Nucleus panel's <strong>Encode live Mac host telemetry</strong> one-shot action.
Witness real captured input, native encoder/decoder execution, matching input/restored SHA-256, exact bytes and codec-chain validity.
Then independently verify the retained local receipt records and their actual scope, authority, policy, continuity, freshness, signatures and governance disposition.
Receipt references alone are not retained PCM acceptance. Keep mirrors off unless separately approved.</p>
<p>Measure full application payload and attributable transport overhead; a raw-retaining payload can expand.
Codeword savings is not net bandwidth savings. Missing gates stay NOT_READY or UNMEASURED. Cutover, keys and state/schema changes require separate authority.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("status").textContent="Copied."}catch{e.focus();e.select();document.getElementById("status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
function renderSession() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mac Hub local-session check</title><style>body{font:16px system-ui;line-height:1.5;background:#0b1423;color:#e8eef8;margin:auto;max-width:850px;padding:32px}textarea{box-sizing:border-box;width:100%;height:300px;background:#111e32;color:#e8eef8}button{padding:12px;background:#22d3ee;border:0;border-radius:6px}code{overflow-wrap:anywhere}</style></head><body>
<h1>Mac Hub local-session compatibility check</h1>
<p>The observed local-account page reports a verified installation operator. Do not create another administrator account merely to run bounded Nucleus capture. This check investigates whether the served capture panel and local session provider expose compatible contracts.</p>
<p>On the existing Apple Silicon Mac, without sudo, copy and run the command below using the selected Node 22+. It performs six bounded unauthenticated GETs on the known local ports: 8080, 18080, 7340, 7341 and 5173. It starts no services, writes no files, reads no stored tokens or filesystem configuration, and does not capture telemetry. Servers may log requests.</p>
<p>It examines public frontend source in memory and returns only source checksums and fixed boolean markers—not source bodies, account identifiers or credential values. Source observation does not prove what an already-open browser tab loaded.</p>
<button id="copy">Copy read-only Mac command</button><p id="status" role="status"></p>
<textarea id="command" readonly spellcheck="false">${esc(command)}</textarea>
<p>Command SHA-256: <code>${sha256}</code>. This checksum is not a release signature.</p>
<h2>Return only the sanitized JSON</h2><p>A legacy-provider marker mismatch is evidence for a narrowly reviewed frontend compatibility repair, not permission to bypass the server's identity checks. A missing source route remains UNKNOWN. Do not reinstall, restart, change keys, clear browser storage or alter accounts.</p>
<p>After any separately approved source delivery and acceptance, repeat the one-shot native Mac capture; verify actual restoration and retained encoder/decoder receipts before independent VeriGate evaluation. Sovereign Pi 1 remains a later test. Neither this check nor the local-model pilot establishes production acceptance.</p>
<p>Installation and update authority remains with the existing Guardian Posse Operations Manual; this is only a read-only diagnostic work instruction.</p>
<script>document.getElementById("copy").onclick=async()=>{const t=document.getElementById("command");try{await navigator.clipboard.writeText(t.value);document.getElementById("status").textContent="Copied. Run in the Mac Terminal."}catch{t.focus();t.select();document.getElementById("status").textContent="Selected. Use your Copy shortcut."}};</script></body></html>`;
}
module.exports = { build, render, renderSession };
