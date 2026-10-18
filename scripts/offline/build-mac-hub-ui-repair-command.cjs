"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");
const { pathToFileURL } = require("node:url");

async function build() {
  const { prepare } = await import(pathToFileURL(path.join(__dirname, "prepare-mac-hub-ui-repair.mjs")).href);
  const payload = prepare(path.resolve(__dirname, "../.."));
  const bytes = Buffer.from(JSON.stringify({
    payload, runner: fs.readFileSync(path.join(__dirname, "apply-mac-hub-ui-repair.cjs"), "utf8"),
  }));
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  const packed = zlib.gzipSync(bytes).toString("base64");
  const command = apply => `node <<'GP_MAC_UI_REPAIR'
(async () => {
  const encoded = [
${packed.match(/.{1,160}/g).map(s => "    '" + s + "',").join("\n")}
  ].join('');
  const bytes = require('node:zlib').gunzipSync(Buffer.from(encoded, 'base64'), { maxOutputLength: 4194304 });
  if (require('node:crypto').createHash('sha256').update(bytes).digest('hex') !== '${digest}')
    throw Error('Delivery checksum mismatch — no repair code executed');
  const delivery = JSON.parse(bytes);
  const module = { exports: {} };
  new Function('require', 'module', 'exports', delivery.runner)(require, module, module.exports);
  const root = require('node:path').join(require('node:os').homedir(), 'GuardianPosseHub');
  console.log(JSON.stringify(await module.exports.repair({
    payload: delivery.payload, root, apply: ${apply}
  }), null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
GP_MAC_UI_REPAIR
`;
  return { payload, digest, check: command(false), apply: command(true) };
}
function render(d) {
  const escape = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mac Hub — compatible UI repair</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:920px;margin:32px auto;padding:0 20px;color:#172331}h1,h2{line-height:1.2}textarea{width:100%;height:220px;box-sizing:border-box;font:12px/1.5 monospace;padding:12px}button{padding:12px 18px;font:inherit;cursor:pointer}code{overflow-wrap:anywhere}.notice{background:#fff4db;padding:16px;border-left:4px solid #aa751c}details{margin:16px 0}.status{min-height:24px}</style></head><body>
<h1>Mac Hub: compatible UI repair</h1>
<p>For the existing Apple Silicon installation at <code>$HOME/GuardianPosseHub</code>, whose selected source matched baseline <code>${d.payload.base}</code>. No clone or wholesale checkout replacement is required.</p>
<div class="notice"><strong>Scoped source hotfix, not a signed production release.</strong>
<p>This repairs the local-account state and Command navigation, adds <code>/local-account</code> and a read-only <code>/hub-governance</code> compatibility view. It reads the existing Mac-wide Nucleus and SpiderClaw evidence endpoint. It does not install the newer local-project Governor adapter or installed-product inventory backend.</p>
<p>The apply step writes the qualified frontend and shared authentication source files, builds browser assets with your existing Vite 7 toolchain, adds new hashed assets without removing old ones, and atomically replaces only the root browser index. It records a private recovery copy under <code>$HOME/.guardianposse-ui-recovery</code>. Build, collision or web-binding failures restore this repair's original source/index unless concurrent edits require manual recovery.</p>
<p>It does not change nginx, the API on 18080, Nucleus on 7340/7341, other services, accounts, keys, models, database schema or records. It does not restart any service, install packages, alter Git history or run Git status/diff. It deliberately preserves the observed Mac-local API entrypoint and startup script.</p></div>
<h2>1. Check without changing anything</h2>
<p><strong>Fresh-connection edition:</strong> use the commands in this document instead of the earlier repair document. Each web check opens a new direct loopback connection with a five-second deadline. A failed check reports its stage and error code; page-hash checks and rollback remain mandatory.</p>
<p>Open this document on the MacBook Pro. Copy the first command into Terminal without sudo. If it reports anything other than <code>PREFLIGHT_PASSED</code>, stop and return that output; do not reset or delete files to get past it.</p>
<button data-copy="check">Copy read-only preflight</button><p class="status" id="check-status" role="status"></p>
<details><summary>View complete preflight command</summary><textarea id="check" readonly>${escape(d.check)}</textarea></details>
<h2>2. Apply this frontend-only repair</h2>
<p>After the preflight passes, copy the second command. This changes the listed frontend source and root browser page and may take a few minutes to compile. It uses the existing dependencies and an allowlisted compiler environment without inherited application credentials or signing authority. No backend compiler or broad workspace build is invoked.</p>
<button data-copy="apply">Copy source, build and page repair</button><p class="status" id="apply-status" role="status"></p>
<details><summary>View complete apply command</summary><textarea id="apply" readonly>${escape(d.apply)}</textarea></details>
<h2>3. Verify on the Mac</h2>
<ol><li>Require <code>UI_REPAIR_APPLIED</code>. Keep the reported recovery directory until verification is complete.</li><li>Hard-refresh <code>http://localhost:5173/local-account</code> with Command–Shift–R. Use your existing local Hub account; do not create a replacement account to bypass an error.</li><li>For an account verified as local admin or superAdmin, confirm Command appears on desktop and mobile navigation. Lower roles must not gain it.</li><li>Open <code>http://localhost:5173/hub-governance</code>. It must render the compatibility view rather than the old router 404. Its evidence endpoint still separately requires local super-admin authority.</li><li>Missing evidence or newer backend capabilities stay unavailable. Empty observations, a healthy web page and this unsigned repair never establish production readiness or effective containment.</li></ol>
<p>Return the JSON or error and the observed page result. Do not paste credentials, tokens, private keys, environment files or database contents.</p>
<p>Delivery SHA-256: <code>${d.digest}</code>. This is a checksum, not a publisher signature. Installed-Mac acceptance and full release/security gates remain unverified.</p>
<script>document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{const id=b.dataset.copy,t=document.getElementById(id),s=document.getElementById(id+'-status');try{await navigator.clipboard.writeText(t.value);s.textContent='Copied — paste the whole command into Terminal on the MacBook Pro.'}catch{t.focus();t.select();s.textContent='Command selected — copy it with Command–C.'}});</script>
</body></html>`;
}
module.exports = { build, render };
if (require.main === module) build().then(d => process.stdout.write(render(d)))
  .catch(e => { console.error(e.message); process.exitCode = 1; });
