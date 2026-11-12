"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const root = path.resolve(__dirname, "../..");
  const lifecycleHashes = Object.fromEntries(LIFECYCLE_FILES.map(file =>
    [file, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex")]));
  let command = "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_POST_EDIT_READ_ONLY'\n";
  for (const [variable, file] of [
    ["observer", "mac-nucleus-publisher-readonly.cjs"], ["settings", "mac-nucleus-settings-readonly.cjs"],
    ["preflight", "mac-telemetry-activation-preflight.cjs"], ["postedit", "mac-telemetry-postedit-readonly.cjs"],
  ]) command += `const ${variable}={exports:{}};\n(function(require,module,exports){\n` +
    fs.readFileSync(path.join(__dirname, file), "utf8") +
    `\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:` +
    `name==="./mac-nucleus-settings-readonly.cjs"?settings.exports:` +
    `name==="./mac-telemetry-activation-preflight.cjs"?preflight.exports:require(name),${variable},${variable}.exports);\n`;
  command += `(async()=>{const result=await postedit.exports.collect({lifecycleHashes:${JSON.stringify(lifecycleHashes)}});` +
    `console.log(JSON.stringify(result));if(result.status!=="READ_ONLY_POST_EDIT_OBSERVATION"||result.blockers.length)process.exitCode=1;})()` +
    `.catch(()=>{console.log(JSON.stringify({status:"STOPPED_READ_ONLY_POST_EDIT",filesWritten:false,servicesChanged:false}));process.exitCode=1;});\n` +
    "GP_MAC_POST_EDIT_READ_ONLY";
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function instructions() {
  const { command, sha256 } = build();
  return `#### C2. Post-edit READ-ONLY observation — no restart

After the approved launcher edit, use Mac-POST-EDIT-READ-ONLY.html, not the
original-only preflight, edit or backup commands. This checks the exact edited
launcher, retained original recovery files, startup registration, static
settings, public key/configuration bindings and journal metadata. It verifies
the lifecycle source graph before calling status without an apply action.
Only then does it make four bounded unauthenticated GETs to local encoder/
decoder health/status endpoints on 127.0.0.1:7340 and :7341.

No source writes, locks created/deleted, Keychain access, private credential/queue/
journal-content reads, hosted requests, service changes or RTOS execution.
A present journal writer lock is reported, never cleared or treated as proof
of an owned writer. Publisher status is a self-report, not signer verification.
Without retained prior process identity there is no automatic-restart history.

In Mac Terminal, without sudo, run the complete command once:

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a signature).
Expected schema: gp.mac.telemetry.postedit-readonly.v1.
Expected observation status: READ_ONLY_POST_EDIT_OBSERVATION.
REPORTED_NOT_CONFIGURED means that publisher reports no mirror setting now;
REPORTED_CONFIGURED_NOT_DELIVERY_PROOF is not advancing hosted delivery evidence.
401/403 means authorization is required, not proof a service is down.
Any blocker or refusal means stop and share only the final JSON.
Do not restart, repeat the edit, remove locks or restore recovery material.
Downtime, hosted owner-scoped receipt verification and RTOS remain separate gates.
`;
}
function render() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — POST-EDIT READ-ONLY check</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1{line-height:1.2}textarea{width:100%;height:300px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:14px 20px;background:#17324d;color:white;border:0;font:inherit}.notice{padding:16px;border:2px solid #28734d}code{overflow-wrap:anywhere}#copied{display:block;margin:10px 0;font-weight:600}</style>
<h1>POST-EDIT READ-ONLY<br>Observe the existing Mac publishers</h1>
<p>GP-OPS-001 · WI-RTOS-06 · one-phase extract. The launcher edit is complete; do not repeat it.</p>
<p class="notice">No writes or service changes. This checks local files, public identity records and metadata, then reads local publisher health/status summaries. No Keychain, private credential, queue or journal-content reads; no hosted requests or RTOS execution.</p>
<ol><li>If a log viewer is open, press <strong>q</strong> and wait for the normal shell prompt.</li><li>Click the button below.</li><li>Paste into <strong>Mac Terminal</strong>, without sudo, and run once.</li><li>Share only the final JSON. Keep recovery files private.</li></ol>
<p>The first line must contain <code>GP_MAC_POST_EDIT_READ_ONLY</code>.</p>
<button id="copy">Copy POST-EDIT READ-ONLY check</button><span id="copied" role="status">Copy this phase only.</span>
<textarea id="command" readonly aria-label="One post-edit read-only Mac command">${esc(command)}</textarea>
<p>Expected schema: <code>gp.mac.telemetry.postedit-readonly.v1</code>.<br>Observation status: <code>READ_ONLY_POST_EDIT_OBSERVATION</code>.</p>
<p>Current publisher self-reports do not prove restart history, a running signing key, or advancing hosted receipts. A writer lock is only an observation, never permission to delete it.</p>
<p>If a blocker or refusal appears, stop and share the JSON. Do not rerun the edit, remove locks, restore files or restart. This check grants no downtime or activation authority.</p>
<p>Command checksum, not a signature: <code>${sha256}</code>.</p>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command"),s=document.getElementById("copied");if(!e.value.split("\\n")[0].includes("GP_MAC_POST_EDIT_READ_ONLY")){s.textContent="Marker mismatch. Do not run.";return}try{await navigator.clipboard.writeText(e.value);s.textContent="Copied POST-EDIT READ-ONLY — GP_MAC_POST_EDIT_READ_ONLY"}catch{e.focus();e.select();s.textContent="READ-ONLY command selected. Press Command-C, then paste into Mac Terminal."}};</script></html>`;
}
module.exports = { build, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-POST-EDIT-READ-ONLY.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
