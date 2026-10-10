"use strict";
const fs = require("node:fs"), path = require("node:path");
const { createHash } = require("node:crypto");
const MARKER = "GP_NUCLEUS_AUTH_BACKPORT_PLAN";
const esc = text => String(text).replace(/[&<>"']/g, c =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);
function build() {
  const source = fs.readFileSync(path.join(__dirname, "mac-nucleus-auth-backport-plan.cjs"), "utf8");
  const adapter = fs.readFileSync(path.join(__dirname, "../../artifacts/api-server/src/middleware/offlineNucleusAuth.ts"), "utf8");
  const command = `node --input-type=commonjs <<'${MARKER}'\n` +
    `const planner={exports:{}};\n(function(require,module,exports){\n${source}\n})(require,planner,planner.exports);\n` +
    `try { console.log(JSON.stringify(planner.exports.collect({adapterText:${JSON.stringify(adapter)}}),null,2)); }\n` +
    `catch(error) { console.log(JSON.stringify(planner.exports.failure(error),null,2)); process.exitCode=1; }\n${MARKER}\n`;
  return { command, sha256:createHash("sha256").update(command).digest("hex") };
}
function render() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Nucleus — read-only authentication backport plan</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:36px auto;padding:0 24px;color:#172331;background:#f6f8fb}section{background:white;padding:22px;border:1px solid #ced8e2;border-radius:10px;margin:20px 0}textarea{width:100%;height:430px;box-sizing:border-box;font:12px/1.5 monospace;padding:14px}button{font:inherit;border:0;border-radius:6px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}.warning{padding:16px;background:#fff3da;border-left:5px solid #aa6400}code{overflow-wrap:anywhere}</style>
<h1>Mac Nucleus: preserve local access</h1>
<p>Local operations with optional cloud sign-in. Clerk is not required for offline access.</p>
<p class="warning">READ-ONLY SOURCE PLAN — not a repair, installation, backup, signed release or runtime attestation. No services are restarted and no codebook is activated.</p>
<section><h2>Exact-target checks</h2>
<p>Run on the existing Apple Silicon Mac as the service owner, without sudo, using existing Node 22+ and lsof. The command binds the unique owned Node listener on port 18080 to its observed API working directory before and after checking three exact source fingerprints. It refuses an occupied new-adapter path.</p>
<p>Only three API source files are read. No environment/configuration files, key files, account data, HTTP requests or SQL. Only fingerprints and fixed classifications are returned, never source contents. The embedded adapter is reviewed workspace source, not an authority key.</p>
<p>The proposed changes add a local authentication guard for the exact codebook-status GET at both Clerk passes and at the route. They preserve all other bytes of the Mac app and route, and leave security.ts untouched. All lifecycle writes, frontend files and startup files remain unchanged. This step does not repair other offline workflows.</p></section>
<section><h2>Copy the complete command</h2><button id="copy">Copy read-only source plan</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Read-only source backport planner">${esc(command)}</textarea>
<p>If copying is blocked, click inside the command box, select all its text and press Command+C. Paste the entire block into Mac Terminal and return only its JSON output.</p>
<p>Command SHA-256: <code>${sha256}</code>. Transport checksum only—not a signature.</p></section>
<section><h2>What remains</h2><p><code>SOURCE_BACKPORT_PLAN_AVAILABLE_NOT_APPLIED</code> means exact source preimages and insertion points matched, and proposed hashes were calculated in memory. It does not prove those bytes compile on the Mac or identify its loaded executable.</p>
<p>Keep the working Hub unchanged. Before applying a patch or restarting, retain appropriate recovery evidence, verify the actual build/startup path and obtain separate operator approval. Authenticated local access and denial tests, native build/cutover, and codebook signing remain separate gates. No cloud secrets are requested.</p></section>
<script>document.getElementById('copy').addEventListener('click',async()=>{const box=document.getElementById('command');try{await navigator.clipboard.writeText(box.value);document.getElementById('status').textContent=' Copied. Paste into Mac Terminal.';}catch{box.focus();box.select();document.getElementById('status').textContent=' Selected. Press Command+C.';}});</script></html>`;
}
module.exports = { build, render, MARKER };
