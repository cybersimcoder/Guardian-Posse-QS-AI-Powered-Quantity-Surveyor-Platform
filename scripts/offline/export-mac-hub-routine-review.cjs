"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { build } = require("./build-mac-hub-recovery-preflight-command.cjs");
function render() {
  const { command } = build({ routineMetadata: true });
  const escape = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const digest = crypto.createHash("sha256").update(command).digest("hex");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — private routine metadata review</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:1000px;margin:40px auto;padding:0 24px;color:#172331;background:#f6f8fb}
h1{font-size:30px;line-height:1.2}section{background:white;border:1px solid #d9e1ea;border-radius:12px;padding:22px;margin:20px 0}
button{font:inherit;font-weight:600;border:0;border-radius:7px;background:#14548c;color:white;padding:12px 18px;cursor:pointer}
textarea{display:block;width:100%;height:380px;box-sizing:border-box;padding:14px;font:12px/1.5 monospace;border:1px solid #acbbc9;border-radius:6px;margin-top:16px}
code{overflow-wrap:anywhere}#status{margin-left:12px}.note{background:#fff5df;border-left:4px solid #a96a00;padding:14px}
</style><h1>Mac Hub: private routine metadata review</h1>
<p>This is the next diagnostic for the two routines without repository references. It reports bounded flags needed to scope a local, private review.</p>
<section><h2>What it does—and does not do</h2><ul>
<li>Connects only to the previously pinned local <code>guardianpossehub</code> endpoint using the existing guarded configuration.</li>
<li>Starts a read-only transaction and reads PostgreSQL catalogs. It does not invoke any routine.</li>
<li>Reports query-local routine ordinals, reference-name recognition, bounded language/return classifications, argument counts, and boolean metadata flags.</li>
<li>Does not select definitions, default expressions, search-path/configuration values or ACLs. Does not emit private names, schemas, owners, native routine hashes or credentials.</li>
<li>Creates no database backup or restore and writes no database data. Existing private routine source remains local.</li>
</ul><p class="note"><strong>This is not restore approval.</strong> Permissions, exact signatures, definitions, dependencies, search paths and trigger bindings still require private review. Ordinals identify only this query's ordering—not durable routine identity. Name recognition alone does not confirm definition equivalence.</p></section>
<section><h2>Run the complete command on the Mac Hub</h2><ol><li>Copy the complete command below.</li><li>Paste it into Terminal on the Mac Hub and press Return. Do not run it on a different machine or change its endpoint.</li><li>Share only the resulting sanitized JSON. Do not send private source or <code>.env</code> files.</li></ol>
<button id="copy" type="button">Copy complete command</button><span id="status" role="status"></span>
<textarea id="command" readonly spellcheck="false" aria-label="Complete private metadata diagnostic command">${escape(command)}</textarea>
<p>If clipboard permission is denied, select the command field and copy its full contents manually.</p>
<details><summary>Command integrity</summary><p>SHA-256 of the complete command, including its trailing newline:</p><code>${digest}</code>
<p>This checksum detects accidental changes; it is not a signature or independent trust anchor. The command also verifies all embedded modules before running.</p></details></section>
<script>document.getElementById("copy").addEventListener("click",async()=>{const t=document.getElementById("command");try{await navigator.clipboard.writeText(t.value);document.getElementById("status").textContent="Complete command copied."}catch{t.focus();t.select();document.getElementById("status").textContent="Command selected. Use your system Copy shortcut."}});</script></html>`;
}
module.exports = { render };
if (require.main === module) {
  const destination = path.join(__dirname, "../../exports/mac-hub/guardianpossehub-private-routine-review.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render());
  console.log("Exported exports/mac-hub/guardianpossehub-private-routine-review.html");
}