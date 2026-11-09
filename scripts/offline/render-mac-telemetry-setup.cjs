"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const esc = text => String(text).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const observer = fs.readFileSync(path.join(__dirname, "mac-nucleus-publisher-readonly.cjs"), "utf8");
  const preparation = fs.readFileSync(path.join(__dirname, "prepare-mac-telemetry.cjs"), "utf8");
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_PREPARE_MAC_TELEMETRY'\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${observer}\n})(require,observer,observer.exports);\n` +
    `const preparation={exports:{}};\n(function(require,module,exports){\n${preparation}\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:require(name),preparation,preparation.exports);\n` +
    `try{console.log(JSON.stringify(preparation.exports.prepare({destination:"https://kojieai.com",fingerprints:{` +
    `encoder:"1f9afcf59ab89f9c8c88e07f69a0d497035a5fa98a1b84e893825ff5482be1e1",` +
    `decoder:"a748a2f809066089b259a42a8777dce2eeb51987ab72beedb4049bf291ca2cfe"}})));}\n` +
    `catch(e){console.log(JSON.stringify({status:"STOPPED_PARTIAL_PREPARATION_POSSIBLE",reason:/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code||"")?e.code:"UNVERIFIED",productionReady:false}));process.exitCode=1;}\n` +
    `GP_PREPARE_MAC_TELEMETRY`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function settingsBuild() {
  const source = fs.readFileSync(path.join(__dirname, "mac-nucleus-settings-readonly.cjs"), "utf8");
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_SETTINGS_READONLY'\n` +
    `const helper={exports:{}};\n(function(require,module,exports){\n${source}\n})(require,helper,helper.exports);\n` +
    `try{console.log(JSON.stringify(helper.exports.collect()));}catch(e){console.log(JSON.stringify({status:"STOPPED",reason:/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code||"")?e.code:"SETTINGS_CHECK_UNAVAILABLE",filesWritten:false,servicesChanged:false}));process.exitCode=1;}\n` +
    `GP_MAC_SETTINGS_READONLY`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function settingsInstructions() {
  const { command, sha256 } = settingsBuild();
  return `### Read-only local settings check — separate explicit approval required

Run only after the operator approves local settings inspection. This reads the
LaunchAgent settings and selected offline environment file as data, never sources
or executes them. It returns allowlisted setting names, candidate ports, and
metadata checks for existing role files. It never opens credential-state, signing
blob, queue or queue-key contents, accesses Keychain, writes files or starts services.
Do not upload the settings file, its contents, or private credential files.

The normal launcher must already have been identified and its role sections
reviewed. This static check does not model wrapper argument overrides or inspect
the environment of a running process. Unknown/dynamic settings remain unresolved;
candidate paths and ports are not runtime evidence or activation authority.
Missing files and unsafe metadata require review, never automatic provisioning,
permission repair or key replacement.

Run the entire block in **Mac Terminal**, as the installation user, without sudo:

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a release signature).

Share only the resulting sanitized JSON. If it reports STOPPED, preserve the
configuration unchanged. A successful observation is not mirror initialization,
publisher activation, credential possession, receipt delivery or RTOS acceptance.
`;
}
function keychainBuild() {
  const observer = fs.readFileSync(path.join(__dirname, "mac-nucleus-publisher-readonly.cjs"), "utf8");
  const source = fs.readFileSync(path.join(__dirname, "mac-nucleus-keychain-readonly.cjs"), "utf8");
  const command = `/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_KEYCHAIN_READONLY'\n` +
    `const observer={exports:{}};\n(function(require,module,exports){\n${observer}\n})(require,observer,observer.exports);\n` +
    `const helper={exports:{}};\n(function(require,module,exports){\n${source}\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:require(name),helper,helper.exports);\n` +
    `try{const result=helper.exports.collect();console.log(JSON.stringify(result));if(result.status!=="PUBLIC_CORRESPONDENCE_MATCHED")process.exitCode=1;}catch(e){console.log(JSON.stringify({status:"STOPPED",reason:/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code||"")?e.code:"IDENTITY_CHECK_UNAVAILABLE",filesWritten:false,servicesChanged:false}));process.exitCode=1;}\n` +
    `GP_MAC_KEYCHAIN_READONLY`;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function keychainInstructions() {
  const { command, sha256 } = keychainBuild();
  return `### Read-only Keychain correspondence — separate explicit approval required

Use only after the settings check confirms the default existing credential root,
the launcher role configuration is reviewed, and the operator authorizes reading
existing credential-state metadata and Keychain keys locally. Never use this
default-root handoff to adopt an unresolved credential-directory override.

The command discovers the existing Hub root from its LaunchAgent. It validates
both public records against the approved encoder/decoder fingerprints, verifies
both existing state bindings, and only then reads existing Keychain entries.
It handles PEM or strict hex-encoded PEM in memory. Private material, Keychain
output, paths, identifiers and state counters are not printed or retained.
No keys are created, rotated or exported; no state is committed, queue accessed,
signature created, service started, telemetry sent or RTOS worker run.

Run the entire block in **Mac Terminal**, without sudo. macOS may ask permission
to read the existing Keychain items. A denial remains UNVERIFIED; do not change
the Keychain access policy or generate replacement keys to force success.

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a release signature).

Share only the resulting sanitized JSON. MATCH establishes correspondence of the
locally retrieved key and the pinned public record at inspection time, not the
identity of a running signer, hosted delivery, release trust, mirror initialization
or activation authority. STOPPED/UNVERIFIED requires review without changing keys.
`;
}
function instructions() {
  const { command, sha256 } = build();
  return `### 1. Prepare private storage and mirror drafts on the Mac

Run the complete block in **Mac Terminal**, as the installation user, without sudo,
using the existing Node 22+. It creates 0700 folders and 0600 metadata only.
It preserves the working Hub, signing keys, local destination and queues.
Existing mismatched files, symlinks, unsafe modes and occupied journals stop
preparation; do not delete, chmod or overwrite them to force success.
An interrupted preparation may leave partial files; report its result.

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a release signature).

### 2. Enroll both existing public requests on the hosted Hub

Open **https://kojieai.com/hub-governance** (Mac Hub Operator View), sign in
to the intended hosted administrator account, select **Telemetry**, and scroll
to the full Nucleus panel's
**Enroll existing Mac publisher · administrator approval** section.
Kojie Hub shows the compact telemetry panel, which does not render this form.
From that page, expand **Nucleus compression receipts** and follow
**Mac Hub Operator View** to reach the full panel.
Local and hosted accounts are separate; do not infer ownership from email.
If the section is missing or access is denied, stop and report that state.

After preparation succeeds, this **Mac Terminal** command copies the encoder's
public-only request to the clipboard:

\`\`\`sh
/usr/bin/pbcopy < "$HOME/Library/Application Support/GuardianPosse/Telemetry/setup/public-encoder-enrollment.json"
\`\`\`

Paste into the enrollment form, review the existing node/role and public
fingerprint against the Mac observation, approve and submit. Record the result.
Then repeat using:

\`\`\`sh
/usr/bin/pbcopy < "$HOME/Library/Application Support/GuardianPosse/Telemetry/setup/public-decoder-enrollment.json"
\`\`\`

These files contain public enrollment metadata, not private keys or passwords.
Do not paste mirror configuration, credential state, Keychain output or journals.
A conflict requires inspection of the existing record, not rotation or re-ownership.
Successful enrollment is not publisher activation or verified delivery.

### 3. Inspect local settings only with separate approval

${settingsInstructions()}

${keychainInstructions()}

### 4. Initialize and activate only through the verified existing launcher

The prepared drafts are at
\`$HOME/Library/Application Support/GuardianPosse/Telemetry/mirrors/<role>/mirror-config.json\`.
Each reserves a distinct \`journal\` path; the preparation deliberately does not
create that leaf. The separately approved library command below initializes
it using the verified installed SDK and existing role's native Keychain identity,
without launching a publisher or loading an ambient environment file.
It generates a separate encrypted-queue key, not a signing key.
The alternative SDK CLI \`init-telemetry-mirror\` requires the verified existing
role environment; do not invoke that CLI with guessed settings.

Before activation, establish the installed SDK and actual per-role launcher,
preserve a recovery copy and obtain the exact-service interruption approval.
Bind a different \`NUCLEUS_TELEMETRY_MIRROR_CONFIG\` to each role.
Do not share one config/journal across roles, repoint the local primary, restart
the entire Hub or run a second publisher alongside an occupied writer.
This guide intentionally supplies no guessed restart or private-configuration command.

${require("./render-mac-telemetry-journal-init.cjs").instructions()}

${require("./render-mac-telemetry-activation.cjs").instructions()}

### 5. Witness real receipts and keep RTOS qualification separate

After approved activation, witness at least two advancing signed heartbeats and
real approved compression receipts, exact receiver acknowledgements, owner-scoped
hosted readback and retained signature/Hub-chain verification. No synthetic
receipt records or success flags are inserted by preparation.

Private \`Telemetry/rtos/pending\`, \`accepted\` and \`rejected\` folders are storage
only, initially empty. They are not authoritative GP_RTOS bridge state and do
not prove an accepted event. Preserve the original RTOS failure evidence;
no worker retry, authority creation, historical re-signing or timing publication
is authorized here. RTOS remains NOT_READY until its separate gates pass.
`;
}
function render() {
  const { command } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac hosted telemetry setup — GP-OPS WI-RTOS-06</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}textarea{width:100%;height:350px;box-sizing:border-box;font:12px/1.5 monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{padding:10px 18px}h1{line-height:1.2}</style>
<h1>Mac hosted telemetry setup</h1><p>GP-OPS-001 · WI-RTOS-06. This is the targeted setup extract from the operator manual, not a replacement installer.</p>
<button id="copy">Copy preparation command</button><span id="copied" role="status"></span>
<textarea id="command" readonly aria-label="Complete Mac Terminal preparation command">${esc(command)}</textarea>
<pre>${esc(instructions())}</pre>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copied").textContent=" Copied"}catch{e.focus();e.select();document.getElementById("copied").textContent=" Selected; use Copy"}};</script></html>`;
}
function renderSettings() {
  const { command } = settingsBuild();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac telemetry — read-only settings check</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}textarea{width:100%;height:350px;box-sizing:border-box;font:12px/1.5 monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{padding:10px 18px}</style>
<h1>Mac telemetry — read-only settings check</h1>
<p>GP-OPS-001 · WI-RTOS-06 targeted extract. Preparation and public-key enrollment are already complete; do not repeat them. This command inspects settings only.</p>
<button id="copy">Copy read-only check</button><span id="copied" role="status"></span>
<textarea id="command" readonly aria-label="Complete read-only Mac Terminal command">${esc(command)}</textarea>
<pre>${esc(settingsInstructions())}</pre>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copied").textContent=" Copied"}catch{e.focus();e.select();document.getElementById("copied").textContent=" Selected; use Copy"}};</script></html>`;
}
function renderKeychain() {
  const { command } = keychainBuild();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac telemetry — read-only identity verification</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}textarea{width:100%;height:350px;box-sizing:border-box;font:12px/1.5 monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{padding:10px 18px}</style>
<h1>Mac telemetry — read-only identity verification</h1>
<p>GP-OPS-001 · WI-RTOS-06 targeted extract. This step reads existing Keychain keys locally to compare their public identity. It does not initialize or activate a publisher.</p>
<button id="copy">Copy identity check</button><span id="copied" role="status"></span>
<textarea id="command" readonly aria-label="Complete read-only Keychain verification command">${esc(command)}</textarea>
<pre>${esc(keychainInstructions())}</pre>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copied").textContent=" Copied"}catch{e.focus();e.select();document.getElementById("copied").textContent=" Selected; use Copy"}};</script></html>`;
}
module.exports = { build, instructions, render, settingsBuild, settingsInstructions, renderSettings,
  keychainBuild, keychainInstructions, renderKeychain };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Hosted-Telemetry-Setup.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
  const settingsDestination = path.join(path.dirname(destination), "Mac-Telemetry-Settings-Readonly.html");
  fs.writeFileSync(settingsDestination, renderSettings(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), settingsDestination));
  const keychainDestination = path.join(path.dirname(destination), "Mac-Telemetry-Identity-Readonly.html");
  fs.writeFileSync(keychainDestination, renderKeychain(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), keychainDestination));
}
