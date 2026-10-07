"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MARKER = "GP_OFFLINE_LOGIN_PREFLIGHT_READONLY";
function build() {
  const core = fs.readFileSync(path.join(__dirname, "mac-api-account-custody-readonly.cjs"), "utf8");
  const scanner = fs.readFileSync(path.join(__dirname, "mac-offline-login-preflight-readonly.cjs"), "utf8");
  const command = `node --input-type=commonjs <<'${MARKER}'\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${core}\n})(require,observer,observer.exports);\n` +
    `const preflight={exports:{}};\n(function(require,module,exports){\n${scanner}\n})` +
    `(name=>name==="./mac-api-account-custody-readonly.cjs"?observer.exports:require(name),preflight,preflight.exports);\n` +
    `preflight.exports.collect().then(v=>console.log(JSON.stringify(v))).catch(e=>{\n` +
    `console.log(JSON.stringify(preflight.exports.failure(e)));process.exitCode=1;});\n${MARKER}\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render() {
  const { command, sha256 } = build();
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
  const output = path.resolve("exports/mac-hub/mac-offline-login-preflight-readonly.html");
  fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, render()); console.log(output);
}
module.exports = { build, render, MARKER };
