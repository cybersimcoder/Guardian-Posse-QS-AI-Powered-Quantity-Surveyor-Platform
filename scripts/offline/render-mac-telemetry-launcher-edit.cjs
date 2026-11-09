"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const { CANDIDATE_HASH } = require("./mac-telemetry-launcher-edit.cjs");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build({ approved = false } = {}) {
  const root = path.resolve(__dirname, "../..");
  const lifecycleHashes = Object.fromEntries(LIFECYCLE_FILES.map(file =>
    [file, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex")]));
  let command = "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_LAUNCHER_EDIT_ONLY'\n";
  for (const [variable, file] of [
    ["observer", "mac-nucleus-publisher-readonly.cjs"], ["settings", "mac-nucleus-settings-readonly.cjs"],
    ["preflight", "mac-telemetry-activation-preflight.cjs"], ["launcherEdit", "mac-telemetry-launcher-edit.cjs"],
  ]) command += `const ${variable}={exports:{}};\n(function(require,module,exports){\n` +
    fs.readFileSync(path.join(__dirname, file), "utf8") +
    `\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:` +
    `name==="./mac-nucleus-settings-readonly.cjs"?settings.exports:` +
    `name==="./mac-telemetry-activation-preflight.cjs"?preflight.exports:require(name),${variable},${variable}.exports);\n`;
  command += `(async()=>{const result=await launcherEdit.exports.edit({approval:${JSON.stringify(approved ? "LAUNCHER_EDIT_ONLY" : "NOT_GRANTED")},lifecycleHashes:${JSON.stringify(lifecycleHashes)}});` +
    `console.log(JSON.stringify(result));if(result.status!=="LAUNCHER_EDIT_VERIFIED_NO_RESTART")process.exitCode=1;})()` +
    `.catch(()=>{console.log(JSON.stringify({status:"STOPPED_LAUNCHER_EDIT",installedChecksumVerified:false,launcherState:"UNVERIFIED",servicesChanged:false}));process.exitCode=1;});\n` +
    "GP_MAC_LAUNCHER_EDIT_ONLY";
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function instructions() {
  return `#### C1. Launcher edit only — PREPARED, execution approval required

Preparation is not permission to edit the Mac. A later, separately approved
one-phase command revalidates the private recovery baseline, the original
launcher and owned startup registration, the pinned lifecycle source graph,
and a fresh read-only preflight. It adds exactly one role-local export:
NUCLEUS_TELEMETRY_MIRROR_CONFIG points to each role's existing mirror-config.json.

The candidate checksum is ${CANDIDATE_HASH}; it is a byte checksum, not a signature.
After explicit edit approval only, the command checks Bash syntax without
executing the launcher, stages exclusively outside the recovery baseline,
then atomically replaces only start.sh while preserving its 755 mode and
ownership. It never restarts, unloads or starts a service, reads Keychain or
journal contents, or restores counters/queues. Existing backups remain unchanged.

IMPORTANT: the new setting applies on the next publisher start, including
automatic recovery or a login/reboot. No immediate restart is requested,
but editing is not a guarantee that mirroring will remain inactive.
If that effect is not acceptable, defer the edit to a separately approved
maintenance window. Downtime, live-delivery verification and RTOS stay gated.

Expected schema after an approved run: gp.mac.telemetry.launcher-edit.v1.
Success: LAUNCHER_EDIT_VERIFIED_NO_RESTART with installedChecksumVerified:true.
Any failure must retain launcherChanged truthfully, with no automatic restore,
cleanup or retry. Do not run the old original-only preflight after an edit;
it will correctly reject changed launcher bytes. Use a separately reviewed
post-edit check instead. No executable edit handoff is issued before approval.
`;
}
function render({ approved = false } = {}) {
  const action = approved ? (() => {
    const { command, sha256 } = build({ approved: true });
    return `<ol><li>Use the normal Mac Terminal prompt; exit any log viewer with q.</li><li>Copy this phase only, paste without sudo, and run once.</li><li>Share only the final JSON; keep local backup and staging files private.</li></ol>
<p>The first line must contain <code>GP_MAC_LAUNCHER_EDIT_ONLY</code>.</p>
<button id="copy">Copy LAUNCHER EDIT ONLY</button><span id="copied" role="status"></span>
<textarea id="command" readonly aria-label="One explicitly approved launcher edit command">${esc(command)}</textarea>
<p>Command checksum, not a signature: <code>${sha256}</code>.</p>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command"),s=document.getElementById("copied");if(!e.value.split("\\n")[0].includes("GP_MAC_LAUNCHER_EDIT_ONLY")){s.textContent="Marker mismatch. Do not run.";return}try{await navigator.clipboard.writeText(e.value);s.textContent="Copied LAUNCHER EDIT ONLY"}catch{e.focus();e.select();s.textContent="Command selected. Press Command-C, then paste into Mac Terminal."}};</script>`;
  })() : "<p><strong>Review only: no executable command or copy button is included. Launcher-edit execution has not been approved.</strong></p>";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — launcher edit only — ${approved ? "approved handoff" : "preparation review"}</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1{line-height:1.2}textarea{width:100%;height:300px;font:12px/1.5 monospace;box-sizing:border-box}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{padding:14px;background:#17324d;color:white;border:0;font:inherit}.notice{padding:16px;border:2px solid #b9770e}code{overflow-wrap:anywhere}#copied{display:block}</style>
<h1>LAUNCHER EDIT ONLY<br>${approved ? "Explicitly approved source-write step" : "Prepared for approval — do not execute"}</h1>
<p>GP-OPS-001 · WI-RTOS-06 · one-phase extract.</p>
<p class="notice">Only one role-local setting is proposed. No service restart is requested. However, a later automatic publisher start would use the new mirror setting. Downtime, live activation verification and RTOS are not authorized.</p>
${action}<pre>${esc(instructions())}</pre></html>`;
}
module.exports = { build, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Launcher-Edit-PREPARATION-ONLY.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
