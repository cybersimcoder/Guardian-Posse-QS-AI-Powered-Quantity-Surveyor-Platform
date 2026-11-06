"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const escape = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function build({ runtimeIdentity = false } = {}) {
  const bytes = fs.readFileSync(path.join(__dirname, runtimeIdentity
    ? "mac-listener-identity-readonly.cjs" : "mac-relay-path-diagnostic-readonly.cjs"));
  const digest = sha(bytes);
  const script = `const bytes=Buffer.from('${bytes.toString("base64")}','base64');
if(require('node:crypto').createHash('sha256').update(bytes).digest('hex')!=='${digest}')
  throw Error('STOP: ownership diagnostic checksum mismatch');
const item={exports:{}};
new Function('require','module','exports',bytes.toString('utf8'))(require,item,item.exports);
try{console.log(JSON.stringify(item.exports.collect()));process.exitCode=20;}
catch{console.log(JSON.stringify({status:'STOPPED',reason:'OBSERVATION_FAILED',writesPerformed:false,productionReady:false}));process.exitCode=21;}`;
  const marker = runtimeIdentity ? "GP_MAC_LISTENER_IDENTITY" : "GP_MAC_OWNERSHIP_CHECK";
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'${marker}'\n${script}\n${marker}\n`;
  return { script, command, digest, commandSha256: sha(command) };
}
function render() {
  const { command, digest, commandSha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — focused read-only ownership check</title>
<style>body{font:16px/1.55 system-ui,sans-serif;max-width:960px;margin:40px auto;padding:0 22px;color:#17263a;background:#f6f8fb}section{background:white;border:1px solid #d9e0ea;padding:22px;margin:20px 0;border-radius:10px}textarea{width:100%;height:260px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:10px 18px;background:#173e6c;color:white;border:0;border-radius:5px}code{overflow-wrap:anywhere}</style>
<h1>Focused read-only ownership check</h1>
<p>Supplement to the Guardian Posse Operations Manual. Observation only; no installation or repair authorization.</p>
<section><h2>1. Protect the working Mac</h2><p>Use the same Apple Silicon Mac, as your normal user, without sudo. Keep the Hub and services running. Use your existing trusted Node 22+; do not install or upgrade tools. Preserve the verified build and all existing folders. This check does not inspect the retained candidate or repeat its audit.</p></section>
<section><h2>2. Run once in Mac Terminal</h2><p>Copy the complete command. No helper needs to exist on the Mac; the observer runs in memory.</p>
<button id="copy">Copy read-only command</button> <span id="copy-status" role="status"></span>
<p><textarea id="command" readonly spellcheck="false" aria-label="Complete read-only ownership command">${escape(command)}</textarea></p>
<p>Observer SHA-256: <code>${digest}</code><br>Complete-command SHA-256: <code>${commandSha256}</code></p><p>These checksums detect delivery changes; they are not signatures.</p></section>
<section><h2>3. Return only the sanitized JSON</h2><p>Exit code 20 and <code>NOT_READY</code> are intentional. Paste the final JSON here, not raw logs, configuration files or command output from other tools. On a refusal, preserve everything; do not chmod, chown, pull, reset, rebuild, restart or delete anything.</p></section>
<section><h2>Configuration-management evidence checklist</h2><ul>
<li>Fixed conventional <code>$HOME/GuardianPosseHub</code>, artifact-parent and twelve product-folder metadata only: directory type, symlink flag, owner match and group/other writable bits, with individual refusal reasons.</li>
<li>No application-folder symlink traversal or target resolution; children of an unsafe parent are not inspected. No file bodies, folder listing, recursive scans or configuration reads.</li>
<li>Two passive <code>lsof</code> observations for reference ports 8080 and 18080, each capped at ten seconds and 64 KiB output with a minimal credential-free environment. Reports exit status, field codes and sanitized reasons the earlier parser would return UNKNOWN; no process IDs, usernames, addresses or raw error bodies.</li>
</ul><p>UNSAFE is an admission-policy result, not corruption. A mode-bit observation does not verify ACLs or effective access. A listener does not identify the runtime, and NONE_OBSERVED does not reserve a port or guarantee it is free. This check cannot determine which application is loaded or why an OS utility emitted a warning beyond the sanitized categories.</p></section>
<section><h2>Explicit exclusions</h2><p>No writes, permission changes, application launch, service changes, Git commands, package managers, builds, candidate metadata or payload reads, HTTP, database access, backup/recovery operations, Pi contact, source promotion or cutover. No sudo retry or alternate probe. All installation and runtime acceptance gates remain separate.</p></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copy-status").textContent="Copied"}catch{e.focus();e.select();document.getElementById("copy-status").textContent="Selected; use your system Copy shortcut."}});</script></html>`;
}
module.exports = { build, render };
