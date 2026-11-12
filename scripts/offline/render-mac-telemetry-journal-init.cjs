"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { SDK_FILES } = require("./initialize-mac-telemetry-journals.cjs");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const sdkRoot = path.resolve(__dirname, "../../lib/nucleus-sdk");
  const sdkHashes = Object.fromEntries(SDK_FILES.map(name => [name,
    crypto.createHash("sha256").update(fs.readFileSync(path.join(sdkRoot, name))).digest("hex")]));
  const sources = [
    ["observer", "mac-nucleus-publisher-readonly.cjs"],
    ["settings", "mac-nucleus-settings-readonly.cjs"],
    ["identity", "mac-nucleus-keychain-readonly.cjs"],
    ["initializer", "initialize-mac-telemetry-journals.cjs"],
  ];
  let command = "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_INITIALIZE_MIRROR_JOURNALS'\n";
  for (const [variable, filename] of sources) {
    command += `const ${variable}={exports:{}};\n(function(require,module,exports){\n` +
      fs.readFileSync(path.join(__dirname, filename), "utf8") +
      `\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:` +
      `name==="./mac-nucleus-settings-readonly.cjs"?settings.exports:` +
      `name==="./mac-nucleus-keychain-readonly.cjs"?identity.exports:require(name),${variable},${variable}.exports);\n`;
  }
  command += `(async()=>{const result=await initializer.exports.initialize({sdkHashes:${JSON.stringify(sdkHashes)}});` +
    `console.log(JSON.stringify(result));if(result.status!=="JOURNALS_INITIALIZED_NOT_ACTIVE")process.exitCode=1;})()` +
    `.catch(()=>{console.log(JSON.stringify({status:"STOPPED_PARTIAL_INITIALIZATION_POSSIBLE",preserveFiles:true,servicesChanged:false,mirrorActivation:"NOT_RUN",productionReady:false}));process.exitCode=1;});\n` +
    "GP_INITIALIZE_MIRROR_JOURNALS";
  return { command, sdkHashes, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function instructions() {
  const { command, sha256 } = build();
  return `### Initialize separate hosted journals — explicit initialization approval only

**Host:** existing Apple Silicon Mac Hub, installation user, Node 22+, no sudo.
**Prerequisites:** completed preparation, both hosted public-key enrollments,
fresh hosted readback with zero accepted sequences/receipts for these new mirrors,
reviewed launcher sections, API candidate port 18080, default existing credential
location, and both pinned existing Keychain identities matched.

This command reads settings without sourcing them, verifies the installed SDK
package and the exact four-file journal-library dependency graph, and validates
both prepared configurations and absent journal paths before initialization.
It reuses the SDK's library preparation API rather than launching the field-server
CLI, avoiding an ambient .env loader, listeners and unrelated server imports.
This is journal storage preparation, not a replacement publisher or launcher.

It reads existing state bindings and Keychain keys locally. It creates only the
new per-role journal directory, new independent queue-encryption key and empty
encrypted ledger, plus SDK-owned temporary files/locks there. It reopens the new
encrypted ledger to verify idle state, zero counters and no queued events.
It does not rotate signing keys, read primary queue contents, commit primary state,
modify launchers, restart services, send telemetry or run the RTOS worker.

Both journal paths must be absent. Occupied, changed or partial state is never
deleted, reset, adopted or overwritten. Run the command once. If initialization
fails after a role starts, preserve all partial files and report the sanitized
result. Do not rerun preparation or initialization blindly.

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a release signature).

Expected: JOURNALS_INITIALIZED_NOT_ACTIVE with both roles completed and both empty
encrypted journals reopened. Private key material and queue keys are never
printed. Share only the resulting JSON. Exact source checksums do not establish
native release signing, running-publisher identity, receiver acceptance or RTOS
readiness. Any activation, service interruption or recovery test needs separate
scope, preserved recovery evidence and operator approval.
`;
}
function render() {
  const { command } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac telemetry — initialize hosted journals only</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}textarea{width:100%;height:350px;box-sizing:border-box;font:12px/1.5 monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{padding:10px 18px}.warning{padding:16px;border:2px solid #b9770e}</style>
<h1>Mac telemetry — initialize hosted journals only</h1>
<p>GP-OPS-001 · WI-RTOS-06 targeted extract.</p>
<p class="warning">Approved write step: creates two new encrypted mirror journals. No live activation, service restart or RTOS execution. Run once; preserve partial files if it stops.</p>
<button id="copy">Copy journal initialization command</button><span id="copied" role="status"></span>
<textarea id="command" readonly aria-label="Complete Mac journal initialization command">${esc(command)}</textarea>
<pre>${esc(instructions())}</pre>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copied").textContent=" Copied"}catch{e.focus();e.select();document.getElementById("copied").textContent=" Selected; use Copy"}};</script></html>`;
}
module.exports = { build, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Telemetry-Initialize-Journals.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
