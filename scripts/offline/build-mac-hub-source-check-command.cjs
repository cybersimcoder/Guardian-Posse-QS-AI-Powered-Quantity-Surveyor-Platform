"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");

function build() {
  const bytes = fs.readFileSync(path.join(__dirname, "capture-mac-hub-source-identity.mjs"));
  const packed = zlib.gzipSync(bytes).toString("base64");
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  if (!zlib.gunzipSync(Buffer.from(packed, "base64")).equals(bytes)) throw Error("Delivery mismatch");
  const script = `(async () => {
  let bytes;
  try {
    const packed = [
${packed.match(/.{1,200}/g).map(s => "      '" + s + "',").join("\n")}
    ].join('');
    bytes = require('node:zlib').gunzipSync(Buffer.from(packed, 'base64'), { maxOutputLength: 65536 });
    if (require('node:crypto').createHash('sha256').update(bytes).digest('hex') !== '${digest}')
      throw Error('Checksum mismatch');
  } catch {
    console.log(JSON.stringify({ status: 'DELIVERY_INTEGRITY_FAILED', productionReady: false }));
    process.exitCode = 1; return;
  }
  try {
    // Import the verified collector as a module, never run its file-based CLI.
    process.argv = [process.execPath];
    const { captureSourceIdentity } = await import('data:text/javascript;base64,' + bytes.toString('base64'));
    const root = require('node:path').join(require('node:os').homedir(), 'GuardianPosseHub');
    console.log(JSON.stringify(captureSourceIdentity({ root }), null, 2));
  } catch {
    console.log(JSON.stringify({ status: 'HUB_SOURCE_CHECK_FAILED', productionReady: false }));
    process.exitCode = 1;
  }
})();`;
  return { script, command: `node <<'GP_MAC_SOURCE_CHECK'\n${script}\nGP_MAC_SOURCE_CHECK\n`, digest };
}

function renderInstructions(delivery = build()) {
  const escape = s => s.replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mac Hub — standalone read-only source check</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 22px;color:#172331}h1{line-height:1.2}textarea{width:100%;box-sizing:border-box;height:360px;font:12px/1.5 monospace;padding:14px}button{padding:12px 18px;font:inherit;cursor:pointer}code{overflow-wrap:anywhere}.notice{background:#fff4db;padding:16px;border-left:4px solid #aa751c}@media print{button{display:none}}</style></head><body>
<h1>Mac Hub: standalone read-only source check</h1>
<p>This replaces the folder-dependent checker that was unavailable. No Git clone, download request, installation or temporary script file is required by the command.</p>
<ol><li>Open this document locally in your browser.</li><li>Copy the entire command below and paste it into Terminal on the MacBook Pro.</li><li>Share only the resulting JSON or command error.</li></ol>
<p>Requires your existing Node.js installation. The target is the previously identified <code>$HOME/GuardianPosseHub</code> folder; do not substitute another folder without review.</p>
<p>The embedded collector is the existing source-identity checker, verified by SHA-256 before import. It reads five allowlisted source files and Git identity. It does not run Git status/diff, fetch or pull; read secrets or database contents; change files, permissions or services; install developer tools; or contact the network.</p>
<p class="notice"><strong>Observation only.</strong> This does not establish source cleanliness, running-process binding, rollback acceptance, installed-product activation or production readiness. The checksum proves delivery-byte integrity, not a signed release.</p>
<p>Checker SHA-256: <code>${delivery.digest}</code></p>
<button id="copy">Copy read-only command</button><p id="status" role="status"></p>
<textarea id="command" readonly aria-label="Complete standalone Mac source-check command">${escape(delivery.command)}</textarea>
<p>If the output says <code>HUB_SOURCE_CHECK_FAILED</code> or <code>DELIVERY_INTEGRITY_FAILED</code>, stop and share that result. Do not install, reset, update or restart anything to get past the check.</p>
<script>document.getElementById('copy').onclick=async()=>{const t=document.getElementById('command');try{await navigator.clipboard.writeText(t.value);document.getElementById('status').textContent='Copied — paste into Terminal on the MacBook Pro.'}catch{t.focus();t.select();document.getElementById('status').textContent='Command selected — use your browser’s Copy command.'}}</script>
</body></html>`;
}
module.exports = { build, renderInstructions };
if (require.main === module) process.stdout.write(build().command);
