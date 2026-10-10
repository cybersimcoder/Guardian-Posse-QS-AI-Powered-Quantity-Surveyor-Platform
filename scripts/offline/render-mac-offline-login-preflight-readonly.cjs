"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MARKER = "GP_OFFLINE_LOGIN_PREFLIGHT_READONLY";
const NUCLEUS_MARKER = "GP_NUCLEUS_READ_GATE_READONLY";
function build({ nucleusOnly = false } = {}) {
  const core = fs.readFileSync(path.join(__dirname, "mac-api-account-custody-readonly.cjs"), "utf8");
  const scanner = fs.readFileSync(path.join(__dirname, "mac-offline-login-preflight-readonly.cjs"), "utf8");
  const marker = nucleusOnly ? NUCLEUS_MARKER : MARKER;
  const command = `node --input-type=commonjs <<'${marker}'\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${core}\n})(require,observer,observer.exports);\n` +
    `const preflight={exports:{}};\n(function(require,module,exports){\n${scanner}\n})` +
    `(name=>name==="./mac-api-account-custody-readonly.cjs"?observer.exports:require(name),preflight,preflight.exports);\n` +
    `preflight.exports.collect(${nucleusOnly ? "{nucleusOnly:true}" : ""}).then(v=>console.log(JSON.stringify(v))).catch(e=>{\n` +
    `console.log(JSON.stringify(preflight.exports.failure(e)));process.exitCode=1;});\n${marker}\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render({ nucleusOnly = false } = {}) {
  const { command, sha256 } = build({ nucleusOnly });
  if (nucleusOnly) return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nucleus → PCM: native read-gate blocker check</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}</style>
<h1>Nucleus → PCM: resolve the native read gate</h1><p>CPWEAEO — live Mac data, Nucleus compression, PCM governance, visible telemetry and retained receipts.</p>
<div class="warning">Read-only blocker diagnosis, not an encode or governance acceptance test. The last observed Nucleus codebook-status request returned HTTP 500. Cause and loaded runtime remain unverified. No backup review is performed here.</div>
<section><h2>One bounded read, no changes</h2><p>Run on the Apple Silicon Mac as the existing service owner, without sudo, using qualified Node 22 or newer and existing lsof. Checks the unique owned Node listener on port 18080 before and after <strong>one</strong> unauthenticated GET to <code>http://127.0.0.1:18080/api/nucleus/codebooks/status</code>. No other interface or field server is requested directly.</p>
<p>No cookies, bearer tokens, key files, config files, SQL clients, backups, account creation, writes, POSTs, restart, cutover, telemetry capture or Encode. The remote handler may log the request and execute its own read behavior; this collector does not prove handler internals or zero remote effects.</p>
<p>Returns only status and fixed classifications. Known registry/auth codes and a bounded Clerk key-error text pattern can distinguish possible blockers; a text-pattern match is not proof of the cause. Unknown/private error text, paths, keys and codebook contents are never returned. Do not change Clerk keys or bypass auth based on this check.</p></section>
<section><h2>Copy and paste into Mac Terminal</h2><button id="copy" type="button">Copy Nucleus read-gate check</button><span id="copy-status" role="status"></span><textarea id="command" readonly spellcheck="false" aria-label="Read-only Nucleus gate diagnostic">${esc(command)}</textarea>
<p>Return only the JSON line. Transport checksum: <code>${sha256}</code> — not a signature.</p></section>
<section><h2>Interpretation and mission</h2><p><code>NUCLEUS_READ_GATE_OBSERVED</code> means the unauthenticated request returned the expected 401 platform_auth_required. It does not verify a session, permission, native codec, live input, roundtrip or PCM disposition. <code>NUCLEUS_READ_GATE_BLOCKED</code> identifies an unexpected status; <code>STOPPED</code> identifies unsafe/unavailable host-listener conditions.</p>
<p>The intended witness remains actual native telemetry → authorized Nucleus compression → exact-byte decode comparison → retained PCM governance disposition → visible measurements and linked receipts. Native field execution and local/cloud authority stay separate. No mock input, embedded fallback, auth bypass or inferred PCM approval substitutes for that witness. Account creation, working-Hub changes and execution keep their existing independent gates; read-only diagnosis does not establish recovery or authorize those actions.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{const box=document.getElementById('command');try{await navigator.clipboard.writeText(box.value);document.getElementById('copy-status').textContent=' Copied. Paste into Mac Terminal.';}catch{box.focus();box.select();document.getElementById('copy-status').textContent=' Command selected. Press Command+C.';}});</script></html>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline operator login — prerequisite check</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Offline operator login: prerequisite check</h1><p>CPWEAEO — Mac only, no account creation.</p>
<div class="warning"><strong>Approved goal:</strong> a separate local offline operator, preserving existing SSO accounts. Enrollment remains conditional on runtime verification and accepted recovery. No account-write command is included. Do not restart, cut over, migrate, initialize through a browser wizard or retry Encode yet.</div>
<section><h2>1. What this checks</h2>
<p>Run on the Apple Silicon Mac as the existing service owner, without sudo, using the already qualified Node 22 or newer and existing <code>lsof</code>. No tools are installed.</p>
<p>Verify an owned unique Node listener on 18080 before and after at most three bounded GETs to <code>127.0.0.1:18080</code>: <code>/api/platform/setup-status</code>, <code>/api/platform/me</code> and <code>/api/nucleus/codebooks/status</code>. No redirects, cookies, passwords or authorization tokens are sent.</p>
<p>The setup-status handler performs an aggregate account-count read. The other requests should be refused before private data is served. Stop subsequent requests if the expected interface or authentication boundary is missing, or setup is already complete. Existing services may log these requests.</p>
<p>No configuration, signing keys, working files, backups or account contents are inspected. No direct SQL clients, account writes, POST requests, services started/restarted or telemetry capture. Only response classifications and setup-complete boolean are returned, never raw response/error contents.</p></section>
<section><h2>2. Copy and paste into Mac Terminal</h2>
<button id="copy" type="button">Copy prerequisite-check command</button><span id="copy-status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only offline login preflight">${esc(command)}</textarea>
<p>Transport checksum: <code>${sha256}</code>. Not a release signature.</p></section>
<section><h2>3. Expected output and remaining gates</h2>
<p><code>OFFLINE_LOGIN_INTERFACES_OBSERVED</code> means setup is currently incomplete and both protected routes returned the expected <code>401 platform_auth_required</code>. That 401 is expected without a local session; it is not a reason to disable authentication.</p>
<p><code>OFFLINE_LOGIN_INTERFACE_CHECK_BLOCKED</code> identifies a missing/unexpected interface or existing local setup. <code>STOPPED</code> identifies unavailable, ambiguous or changing listener metadata. Do not create or reset accounts to bypass a blocker.</p>
<p><strong>Even a passing interface observation leaves enrollmentMayProceed:false.</strong> It does not prove which compiled artifact is loaded, that a backup is recoverable, or that offline sign-in and Nucleus/PCM flow work. Exact runtime binding and accepted recovery must be established before the authorized first local superAdmin is created.</p>
<p>Future account credentials must be entered privately on the Mac, never pasted into this chat or stored in these instructions. Existing SSO identities remain separate. Source cutover, restarts and Encode remain separately scoped.</p>
<p>Return only the sanitized JSON line from this prerequisite command.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{const box=document.getElementById('command');try{await navigator.clipboard.writeText(box.value);document.getElementById('copy-status').textContent=' Copied. Paste into Mac Terminal.';}catch{box.focus();box.select();document.getElementById('copy-status').textContent=' Command selected. Press Command+C.';}});</script></html>`;
}
if (require.main === module) {
  const nucleusOnly = process.argv[2] === "--nucleus-only";
  const output = path.resolve(nucleusOnly
    ? "exports/mac-hub/mac-nucleus-read-gate-readonly.html" : "exports/mac-hub/mac-offline-login-preflight-readonly.html");
  fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, render({ nucleusOnly })); console.log(output);
}
module.exports = { build, render, MARKER, NUCLEUS_MARKER };
