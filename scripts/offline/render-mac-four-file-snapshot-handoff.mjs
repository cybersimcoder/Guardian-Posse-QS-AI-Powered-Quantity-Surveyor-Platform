import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = fs.readFileSync(path.join(workspace, "scripts/offline/capture-mac-hub-four-file-snapshot.mjs"), "utf8");
// This is the observed native baseline, not an independently signed release pin.
const baseline = "66c163fe0898bf34fc20f5e7a13d394c2d1ff248";
const command = `node --input-type=module - 2701 18080 ${baseline} <<'GP_SNAPSHOT_NODE'\n${source}\nGP_SNAPSHOT_NODE\n`;
const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — approved four-file source snapshot</title>
<style>
body{font:16px/1.55 system-ui,sans-serif;color:#17212b;background:#f5f7fa;margin:0}
main{max-width:900px;margin:30px auto;background:white;padding:32px;border:1px solid #d7dfe7;border-radius:10px}
h1{font-size:28px;line-height:1.2}h2{font-size:21px;margin-top:28px}
.notice{padding:16px;border-left:4px solid #9a5b00;background:#fff7e6}
button{font:inherit;padding:12px 20px;background:#174b73;color:white;border:0;border-radius:6px;cursor:pointer}
button:focus-visible{outline:3px solid #d77b00;outline-offset:3px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,monospace;background:#f0f3f6;padding:16px;max-height:550px;overflow:auto}
code{overflow-wrap:anywhere}.small{font-size:14px;color:#435364}
@media(max-width:650px){main{margin:0;padding:20px;border:0;border-radius:0}}
</style></head><body><main>
<h1>Mac Hub: approved four-file source snapshot</h1>
<p><strong>Target:</strong> the existing ARM64 MacBook Pro Hub. This is an operator runbook, not an installer.</p>
<div class="notice"><strong>Partial source preservation only — NOT_READY.</strong>
The command does not install, enroll, activate or sign anything, and does not establish a full recovery backup.</div>
<h2>Approved scope</h2>
<p>The operator approved a new private local snapshot of these four files only:</p>
<ul><li><code>artifacts/api-server/src/app.ts</code></li>
<li><code>artifacts/api-server/src/lib/offlineReadinessProbe.ts</code></li>
<li><code>pnpm-lock.yaml</code></li><li><code>scripts/offline/start.sh</code></li></ul>
<p>Seven withheld tracked paths, six untracked entries, ignored state, databases, Keychain,
queues, identities and services are excluded and remain untouched. Do not post source files or manifests.</p>
<h2>What the command does</h2>
<ol><li>Refuses non-Darwin/ARM64 execution; rechecks the previously observed Node listener
(PID 2701, port 18080), its working directory, and the observed source HEAD.</li>
<li>Reads only four allowlisted source files. Rejects redirected, hard-linked, oversized or unstable source files.
No Git status/diff, repository clean filters, application code or installers are executed.</li>
<li>Creates private snapshot infrastructure, if absent, only under
<code>~/Library/Application Support/GuardianPosse/SourceBaselines/</code>.
Refuses unsafe existing parents instead of changing their permissions.</li>
<li>Creates a new <code>four-source-files-*</code> directory, mode 0700, with copies and manifest mode 0600.
Records original modes and hashes privately. Verifies copies and source stability before completing.</li></ol>
<p>The source HEAD below is an <em>operator-reported baseline identity</em>,
not an independently authenticated publisher pin or proof of loaded runtime bytes:
<code>${baseline}</code>.</p>
<h2>Run once on the Mac</h2>
<p>Copy the complete command, paste it into the existing Mac Terminal, and run it.
No source checkout update or new diagnostic installation is needed.
Do not use sudo. Do not change permissions to make a refusal pass.</p>
<button type="button" id="copy">Copy complete Mac command</button>
<p id="copy-status" role="status" aria-live="polite"></p>
<details><summary>Review the exact command before running</summary>
<pre id="command">${escape(command)}</pre></details>
<h2>Return only the JSON result</h2>
<p>Success reports <code>PARTIAL_SOURCE_SNAPSHOT_VERIFIED</code>, four files copied, a snapshot name,
and <code>NOT_READY</code>. The copies are not signed and restoration has not been verified.</p>
<p>If it reports <code>BLOCKED_OR_INCOMPLETE</code>, stop and return that JSON.
A partial directory may remain with an <code>INCOMPLETE</code> marker. Do not delete it,
retry automatically, change Git safety settings, normalize permissions, or restart services.</p>
<p>This document contains no network requests. The snapshot command contains no cloud upload.
No encryption, external-backup exclusion, power-loss recovery or native acceptance is asserted.</p>
<p class="small">Workspace verification: 13 focused tests passed on Linux, including exact-byte copies,
private modes, redirect/hard-link/size rejection, source mutation, stale identity and non-Mac refusal.
Physical Mac execution remains unverified until the operator returns its result.</p>
</main><script>
document.getElementById("copy").addEventListener("click",async()=>{
 const code=document.getElementById("command"),status=document.getElementById("copy-status");
 try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(code.textContent);
 status.textContent="Copied. Paste into Terminal on the MacBook Pro."}
 catch{document.querySelector("details").open=true;
 const range=document.createRange();range.selectNodeContents(code);
 const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
 status.textContent="Command selected. Press Command-C, then paste into the Mac Terminal."}
});
</script></body></html>`;
const output = path.join(workspace, "docs/offline-edition/generated/MAC_HUB_FOUR_FILE_SOURCE_SNAPSHOT.html");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html);
console.log("Rendered approved four-file source snapshot operator runbook.");
