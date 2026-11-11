"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MARKER = "GP_CLERK_CONFIG_PRESENCE_READONLY";
function build() {
  const modules = [
    ["observer", "mac-api-account-custody-readonly.cjs"],
    ["discovery", "mac-same-cluster-account-discovery-readonly.cjs"],
    ["protectedConfig", "mac-protected-hub-config-target-readonly.cjs"],
    ["presence", "mac-clerk-config-presence-readonly.cjs"]
  ];
  const mapping = Object.fromEntries(modules.map(([name, file]) => [`./${file}`, name]));
  const bundled = modules.map(([name, file]) => {
    const source = fs.readFileSync(path.join(__dirname, file), "utf8");
    const resolved = Object.entries(mapping).filter(([, target]) => target !== name)
      .map(([key, target]) => `name===${JSON.stringify(key)}?${target}.exports:`).join("");
    return `const ${name}={exports:{}};\n(function(require,module,exports){\n${source}\n})` +
      `(name=>${resolved}require(name),${name},${name}.exports);\n`;
  }).join("");
  // Helpers are bundled for source reuse only. The sole invocation performs
  // protected-file inspection: no account collectors, SQL, subprocesses or DNS.
  const command = `node --input-type=commonjs <<'${MARKER}'\n${bundled}` +
    `presence.exports.collect().then(v=>console.log(JSON.stringify(v))).catch(e=>{\n` +
    `console.log(JSON.stringify(presence.exports.failure(e)));process.exitCode=1;});\n${MARKER}\n`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Clerk configuration presence — read-only CPWEAEO</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1050px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}code{overflow-wrap:anywhere}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px;margin-top:14px}</style>
<h1>Mac Clerk configuration presence</h1><p>CPWEAEO: defined/nonempty flags only.</p>
<div class="warning"><strong>Preserve the existing SSO identities.</strong> An empty local platform-account table does not establish loss of Clerk/SSO accounts. Do not initialize replacement accounts, copy cloud keys, restart services or retry Encode.</div>
<section><h2>1. Prerequisites and approved scope</h2>
<p>Run on your Mac as the existing service owner, <strong>without sudo</strong>, using the already installed Node. No tools are installed. Read only the existing <code>$HOME/GuardianPosseHub/.env.offline</code>; do not upload or paste it.</p>
<p>This credential-bearing file is read locally after ownership, privacy, single-link and no-symlink checks. The command verifies its bytes and identity did not change during the read. It reports only <code>defined</code> and <code>nonempty</code> for <code>CLERK_SECRET_KEY</code>, <code>CLERK_PUBLISHABLE_KEY</code>, <code>VITE_CLERK_PUBLISHABLE_KEY</code>, <code>CLERK_PROXY_URL</code> and <code>VITE_CLERK_PROXY_URL</code>.</p>
<p>No credential values, key hashes, file contents or caught error messages are returned. No shell evaluation, credentials used, process-environment dumps, child processes, database queries or network calls. No files, accounts, services or configuration are changed.</p>
<p><strong>Limits:</strong> these are literal definitions in this file, not the running API environment or browser bundle. Nonempty does not mean valid, paired with the same tenant, or usable without internet. This does not prove offline login, identify historical Clerk accounts, or authorize native capture. Your permission to change production configuration if needed does not cause this inspection command to make changes.</p></section>
<section><h2>2. Copy, then paste into Mac Terminal</h2>
<button id="copy" type="button">Copy presence-only command</button><span id="copy-status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only Mac Clerk presence command">${esc(command)}</textarea>
<p>Transport checksum: <code>${sha256}</code>. This is not a signature or production qualification.</p></section>
<section><h2>3. Expected output</h2>
<p>One JSON line with <code>CLERK_CONFIG_PRESENCE_OBSERVED</code>, five defined/nonempty flag pairs, <code>credentialFilesRead:true</code> and <code>protectedConfigBytesUnchanged:true</code>.</p>
<ul><li><code>defined:false, nonempty:false</code>: no literal assignment in this file.</li>
<li><code>defined:true, nonempty:false</code>: a literal empty assignment.</li>
<li><code>defined:true, nonempty:true</code>: a literal nonempty assignment; validity and runtime loading remain unverified.</li></ul>
<p>Alternatively <code>STOPPED</code> with a fixed reason for unsafe/changed metadata, duplicate or nonliteral settings, unsupported syntax or denied access. Do not change permissions, add keys or evaluate the file to bypass a stop.</p>
<p>Return only that JSON line. No Encode retry or telemetry capture.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{const box=document.getElementById('command');try{await navigator.clipboard.writeText(box.value);document.getElementById('copy-status').textContent=' Copied. Paste into Mac Terminal.';}catch{box.focus();box.select();document.getElementById('copy-status').textContent=' Command selected. Press Command+C.';}});</script></html>`;
}
if (require.main === module) {
  const output = path.resolve("exports/mac-hub/mac-clerk-config-presence-readonly.html");
  fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, render());
  console.log(output);
}
module.exports = { build, render, MARKER };
