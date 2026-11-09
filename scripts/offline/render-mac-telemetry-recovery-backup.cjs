"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const root = path.resolve(__dirname, "../..");
  const lifecycleHashes = Object.fromEntries(LIFECYCLE_FILES.map(file =>
    [file, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex")]));
  let command = "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_RECOVERY_BACKUP_ONLY'\n";
  for (const [variable, file] of [
    ["observer", "mac-nucleus-publisher-readonly.cjs"], ["settings", "mac-nucleus-settings-readonly.cjs"],
    ["preflight", "mac-telemetry-activation-preflight.cjs"], ["recovery", "mac-telemetry-recovery-backup.cjs"],
  ]) command += `const ${variable}={exports:{}};\n(function(require,module,exports){\n` +
    fs.readFileSync(path.join(__dirname, file), "utf8") +
    `\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:` +
    `name==="./mac-nucleus-settings-readonly.cjs"?settings.exports:` +
    `name==="./mac-telemetry-activation-preflight.cjs"?preflight.exports:require(name),${variable},${variable}.exports);\n`;
  command += `(async()=>{const result=await recovery.exports.backup({lifecycleHashes:${JSON.stringify(lifecycleHashes)}});` +
    `console.log(JSON.stringify(result));if(result.status!=="RECOVERY_BACKUP_VERIFIED_NOT_ACTIVATED")process.exitCode=1;})()` +
    `.catch(()=>{console.log(JSON.stringify({status:"STOPPED_RECOVERY_BACKUP",backupVerified:false,launcherChanged:false,servicesChanged:false}));process.exitCode=1;});\n` +
    "GP_MAC_RECOVERY_BACKUP_ONLY";
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function instructions() {
  const { command, sha256 } = build();
  return `#### B1. Separately approved recovery BACKUP ONLY — no downtime

Run this phase only after explicit backup-only approval. It rechecks the native
preflight and owned startup registrations, then copies the unchanged launcher
and existing owned Hub/tray plists into exclusive 0700 storage under
Telemetry/activation/hosted-mirror-launcher-baseline, with 0600 files.
The private local manifest retains original modes, ownership, checksums and
loaded states. It may contain private plist configuration; never upload it.
It does not change source files, startup registrations, Keychain, journals,
queues or running services. It grants no launcher-edit, downtime or activation authority.

Use Mac-BACKUP-ONLY-Recovery.html for this phase alone. In Mac Terminal, without
sudo, paste the complete command and share only its final sanitized JSON:

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a signature).
Expected schema: gp.mac.telemetry.recovery-backup.v1.
Success: RECOVERY_BACKUP_VERIFIED_NOT_ACTIVATED with backupVerified:true.
Existing or partial backups are never overwritten or removed. Any refusal means
stop and share the JSON, not retry, delete recovery files or restart the Hub.
Backup verification on the actual Mac is still required; workspace tests are not native acceptance.
`;
}
function render() {
  const { command, sha256 } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — BACKUP ONLY — private recovery baseline</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1{line-height:1.2}textarea{width:100%;height:300px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:14px 20px;background:#17324d;color:white;border:0;font:inherit}.notice{padding:16px;border:2px solid #b9770e}code{overflow-wrap:anywhere}#copied{display:block;margin:10px 0;font-weight:600}</style>
<h1>BACKUP ONLY<br>Private Mac recovery baseline</h1>
<p>GP-OPS-001 · WI-RTOS-06 · one-phase extract. Backup-only approval received.</p>
<p class="notice">This command WRITES private recovery copies only. It does NOT edit the launcher, stop/start services, activate mirroring, read Keychain or read journal contents. No RTOS execution.</p>
<ol><li>If a log viewer is open in Terminal, press <strong>q</strong> and wait for the normal shell prompt.</li><li>Click the button below.</li><li>Paste the complete command into <strong>Mac Terminal</strong>, without sudo, and run it once.</li><li>Share only the final JSON. Keep all backup files on the Mac.</li></ol>
<p>The first line must contain <code>GP_MAC_RECOVERY_BACKUP_ONLY</code>. Do not use an earlier repair or preflight file for this step.</p>
<button id="copy">Copy BACKUP ONLY command</button><span id="copied" role="status">Copy this phase only.</span>
<textarea id="command" readonly aria-label="One backup-only Mac command">${esc(command)}</textarea>
<p>Expected schema: <code>gp.mac.telemetry.recovery-backup.v1</code>.<br>Success: <code>RECOVERY_BACKUP_VERIFIED_NOT_ACTIVATED</code> with <code>backupVerified:true</code>.</p>
<p>Copies are retained under <code>~/Library/Application Support/GuardianPosse/Telemetry/activation/hosted-mirror-launcher-baseline</code>. Files are private 0600 within 0700 storage. Original modes and checksums are recorded locally.</p>
<p>If it refuses or reports an existing/partial backup, stop and share the JSON. Do not delete files or repeat the command to force success. No launcher edit, downtime or activation is authorized.</p>
<p>Command SHA-256 (not a signature): <code>${sha256}</code>.</p>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command"),s=document.getElementById("copied");if(!e.value.split("\\n")[0].includes("GP_MAC_RECOVERY_BACKUP_ONLY")){s.textContent="Command marker mismatch. Do not run.";return}try{await navigator.clipboard.writeText(e.value);s.textContent="Copied BACKUP ONLY — GP_MAC_RECOVERY_BACKUP_ONLY"}catch{e.focus();e.select();s.textContent="BACKUP ONLY command selected. Press Command-C, then paste into Mac Terminal."}};</script></html>`;
}
module.exports = { build, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-BACKUP-ONLY-Recovery.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
