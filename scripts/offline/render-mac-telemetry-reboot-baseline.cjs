"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const prior = require("./render-mac-telemetry-postedit-readonly.cjs");
const marker = "GP_MAC_REBOOT_BASELINE_READ_ONLY";
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const old = prior.build().command;
  const anchor = "(async()=>{const result=await postedit.exports.collect(";
  if (old.split(anchor).length !== 2) throw Error("REVIEWED_LOADER_LAYOUT_CHANGED");
  const manifest = old.match(/collect\(\{lifecycleHashes:(\{[^\n]+?\})\}\)/);
  if (!manifest) throw Error("REVIEWED_MANIFEST_NOT_FOUND");
  let command = old.slice(0, old.indexOf(anchor)).replaceAll("GP_MAC_POST_EDIT_READ_ONLY", marker)
    .replace("-u NODE_PATH node ", "-u NODE_PATH -u NODE_COMPILE_CACHE -u NODE_V8_COVERAGE node ");
  command += "const baseline={exports:{}};\n(function(require,module,exports){\n" +
    fs.readFileSync(path.join(__dirname, "mac-telemetry-reboot-baseline.cjs"), "utf8") +
    '\n})((name)=>name==="./mac-telemetry-postedit-readonly.cjs"?postedit.exports:' +
    'name==="./mac-telemetry-activation-preflight.cjs"?preflight.exports:require(name),baseline,baseline.exports);\n';
  command += `(async()=>{const result=await baseline.exports.collect({lifecycleHashes:${manifest[1]}});` +
    'console.log(JSON.stringify(result));if(result.status!=="READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE")process.exitCode=1;})()' +
    '.catch(()=>{console.log(JSON.stringify({schema:"gp.mac.telemetry.reboot-baseline.v1",status:"BASELINE_NOT_CAPTURED",filesWritten:false,servicesChanged:false,rebootAuthorized:false}));process.exitCode=1;});\n' + marker;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function instructions() {
  const { command, sha256 } = build();
  return `#### D3. Read-only reboot baseline — keep Hub running

Use Mac-REBOOT-BASELINE-READ-ONLY.html on the existing Apple Silicon Mac,
without sudo. This is one observation, not a reboot or a reboot acceptance test.
The recorder prints JSON to Terminal and writes no files. Retain the complete
JSON privately using your normal approved records method; sharing only the
sanitized JSON does not retain a private signed or independently anchored record.

It reads the local OS boot-session UUID and boot time, emitting hashes rather
than their raw values, plus observed uptime. It reuses the complete post-edit
gate and checksum-pinned status-only lifecycle graph, records hashed owned
process birth identities, and rejects supervisor/startup-job or source drift.
Ordinary child-process churn is reported, not called a reboot.
Only the four bounded unauthenticated loopback publisher health/status GETs
are made. Static settings/configuration are inspected locally but not exported.

No Keychain, private credential/queue/journal-content reads, hosted requests,
locks, files, registrations or services are changed. Public enrollment
fingerprints do not prove current signing-key availability. Queue metadata
and publisher self-reports do not prove queued events survived.
Boot, installation and process hashes are local observations, not hardware
attestation; the JSON and its source checksums are not signatures.

Run this complete phase once in Mac Terminal:

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a signature).
Expected schema: gp.mac.telemetry.reboot-baseline.v1.
Expected status: READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE.
Any refusal or blocker means stop and share only the final sanitized JSON.
If captured, retain it for comparison with a fresh observation after a
separately approved event. A different boot-session hash is an OS-reported boot
change, not proof that keys, queued telemetry or hosted delivery recovered.
This recorder grants no restart, reboot, outage or recovery authority.
`;
}
function render() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — read-only reboot baseline</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1{line-height:1.2}textarea{width:100%;height:260px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:14px 20px;background:#17324d;color:white;border:0;font:inherit}.notice{padding:16px;border:2px solid #28734d}code{overflow-wrap:anywhere}#copied{display:block;margin:10px 0;font-weight:600}</style>
<h1>READ-ONLY reboot baseline<br>Keep the Mac Hub running</h1>
<p>GP-OPS-001 · WI-RTOS-06 · one-phase recorder.</p>
<p class="notice">No reboot, restart, network change or file write. No Keychain or private queue/journal-content access. This prints sanitized JSON for a future comparison, not reboot acceptance.</p>
<ol><li>If a log viewer is open, press <strong>q</strong> and wait for the normal shell prompt.</li><li>Copy this phase and paste into <strong>Mac Terminal</strong>, without sudo. Run once.</li><li>Retain the complete final JSON privately and return only that sanitized JSON. The recorder does not save it automatically.</li></ol>
<button id="copy">Copy READ-ONLY baseline recorder</button><span id="copied" role="status">Copy this phase only.</span>
<textarea id="command" readonly aria-label="One read-only Mac baseline command">${esc(command)}</textarea>
<p>The first line must contain <code>${marker}</code>. Expected status: <code>READ_ONLY_BASELINE_CAPTURED_NOT_REBOOT_ACCEPTANCE</code>.</p>
<p>Records local boot/uptime observations, validated public fingerprints, source checksums, hashed owned process birth identities and existing local publisher summaries. Raw paths, process commands, boot UUID, private settings, keys and queue contents are not exported.</p>
<p>A supervisor change or blocker refuses capture; ordinary child-process churn is reported. A writer lock is never cleared. A matching fingerprint or present queue file is not proof of usable keys or preserved pending events.</p>
<p>If refused, stop and return the JSON; do not repair, repeat the edit, clear locks or restart. Successful capture grants no interruption authority. JSON and checksums are unsigned, not hardware attestation.</p>
<p>Command checksum, not a signature: <code>${sha256}</code>.</p>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command"),s=document.getElementById("copied");if(!e.value.split("\\n")[0].includes("${marker}")){s.textContent="Marker mismatch. Do not run.";return}try{await navigator.clipboard.writeText(e.value);s.textContent="Copied READ-ONLY baseline recorder"}catch{e.focus();e.select();s.textContent="Command selected. Press Command-C, then paste into Mac Terminal."}};</script></html>`;
}
module.exports = { build, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-REBOOT-BASELINE-READ-ONLY.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
