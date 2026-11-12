"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function build() {
  const root = path.resolve(__dirname, "../..");
  const lifecycleHashes = Object.fromEntries(LIFECYCLE_FILES.map(file =>
    [file, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex")]));
  let command = "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node --input-type=commonjs <<'GP_MAC_ACTIVATION_PREFLIGHT'\n";
  for (const [variable, file] of [
    ["observer", "mac-nucleus-publisher-readonly.cjs"], ["settings", "mac-nucleus-settings-readonly.cjs"],
    ["preflight", "mac-telemetry-activation-preflight.cjs"],
  ]) command += `const ${variable}={exports:{}};\n(function(require,module,exports){\n` +
    fs.readFileSync(path.join(__dirname, file), "utf8") +
    `\n})((name)=>name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:` +
    `name==="./mac-nucleus-settings-readonly.cjs"?settings.exports:require(name),${variable},${variable}.exports);\n`;
  command += `(async()=>{const result=await preflight.exports.collect({lifecycleHashes:${JSON.stringify(lifecycleHashes)}});` +
    `console.log(JSON.stringify(result));if(result.status!=="READ_ONLY_ACTIVATION_PREFLIGHT"||result.blockers.length)process.exitCode=1;})()` +
    `.catch(()=>{console.log(JSON.stringify({status:"STOPPED_READ_ONLY_PREFLIGHT",filesWritten:false,servicesChanged:false}));process.exitCode=1;});\n` +
    "GP_MAC_ACTIVATION_PREFLIGHT";
  return { command, lifecycleHashes, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function instructions() {
  const { command, sha256 } = build();
  return `### Hosted mirror activation and recovery procedure — PREPARED, NOT EXECUTED

**Host:** existing Mac Hub. This is WI-RTOS-06, not another installer.
**Current boundary:** both journals are initialized; publishers remain unchanged.
Preparation approval does not authorize Mac file edits, shutdown, restart or RTOS.

#### A. Read-only rehearsal — safe before a maintenance window

The Mac-READ-ONLY-Preflight-After-Repair.html one-step extract contains only this
read-only command, with no repair command or other phase's copy instructions.

Run the complete command below in Mac Terminal, without sudo. It checks the
exact observed installed launcher, computes a one-line candidate in memory,
rechecks public mirror bindings and private journal metadata, and verifies all
five installed lifecycle-controller source files before importing its status API.
It returns sanitized supervision/listener counts only, never raw settings,
process commands, source contents or paths. It does not read Keychain, queue keys
or journal contents, create a backup/lock, write the candidate, or stop a service.

\`\`\`sh
${command}
\`\`\`

Command SHA-256: \`${sha256}\` (checksum, not a release signature).

Review every blocker. A source mismatch, writer lock, unowned listener or
unrecognized supervisor blocks cutover. Never resolve one by replacing the
installed controller, removing locks, killing by port/name or guessing a PID.
The five-file controller checksum check is not native lifecycle acceptance.

The observed Mac lsof query includes file-descriptor (f) fields even when p/n
fields are requested. The maintained listener parser now validates that framing
and still requires process/endpoint binding plus global unknown-listener checks.
An older installed parser may stop with LISTENER_OWNERSHIP_PROBE_UNRECOGNIZED;
that is not proof of an unowned listener. A source-only repair of the single
listener-parser file requires separate approval, an exact old-source checksum
guard, a private verified backup, and preserved ownership/mode. It does not
authorize controller replacement, service interruption or telemetry activation.
Re-run the fresh read-only preflight after an approved, verified repair.

${require("./render-mac-listener-parser-repair.cjs").instructions()}

#### B. Separate approvals — backup, launcher edit and downtime are distinct

${require("./render-mac-telemetry-recovery-backup.cjs").instructions()}

#### B2. Later maintenance-window approval — NOT granted by backup approval

Confirm a maintenance window and that jobs, transfers, uploads and local writes
are idle. Allow temporary interruption of the supervised Hub application group:
API, encoder/decoder, frontends and any loaded Hub tray wrapper. Preserve nginx,
PostgreSQL, Ollama, macOS, network configuration, Pi 1/Pi 2 and unrelated services.
A clean read-only preview does not establish that business work is idle.

The separately approved backup-only step creates an exclusive private recovery directory
under Telemetry/activation, outside script and nginx include paths. Retain the
original launcher and the currently owned startup registrations at 0600 inside
0700 storage; verify their checksums and original launcher mode. Keep recovery
material on the Mac. Do not upload service plists or environment files.
If backup creation/verification fails, make no launcher edit and do not stop.

#### C. Minimal launcher change — no change to primary configuration

The candidate adds exactly one export inside the already-reviewed
_nucleus_role_env function: NUCLEUS_TELEMETRY_MIRROR_CONFIG receives the verified
absolute Telemetry/mirrors directory plus the existing role and mirror-config.json.
The absolute prefix is shell-quoted; the role remains encoder or decoder.
Do not set one shared global mirror file in .env.offline.

Preserve the local API at port 18080, codec ports 7340/7341, Keychain backend,
all primary state/queue paths, codebook settings and every other launcher byte.
Before installation, verify the original still matches the captured checksum,
the candidate matches the rehearsal checksum, and bash syntax passes without
executing it. Install atomically, retaining the original ownership and mode.
Do not apply the patch or create the backup with the read-only rehearsal.

${require("./render-mac-telemetry-launcher-edit.cjs").instructions()}

${require("./render-mac-telemetry-postedit-readonly.cjs").instructions()}

#### D. Commissioned stop/start — requires its own explicit downtime approval

Revalidate source, startup registrations, process birth/ownership and selected
listeners immediately before the operation; never reuse preview PIDs. Use only
the verified installed lifecycle controller's data-preserving stop action with
its no-active-work confirmation, not uninstall and not a broad kill command.

Require successful bounded graceful termination and absence of owned processes
and configured listeners before starting a replacement. An incomplete stop is
not restart permission: preserve evidence, keep the result unresolved, and do
not force-kill, clear locks or start a duplicate publisher.

Restart through the retained, revalidated Hub LaunchAgent in the same macOS
user GUI domain. Restore only startup registrations that were loaded before
the stop; do not introduce new tray services or a second foreground start.sh.
No generic kickstart/restart command is supplied before the native rehearsal
and recovery baseline are verified.

${require("./render-mac-telemetry-restart-procedure.cjs").instructions()}

${require("./render-mac-telemetry-resilience-qualification.cjs").instructions()}

${require("./render-mac-telemetry-reboot-baseline.cjs").instructions()}

#### E. Verify actual delivery — configuration is not acceptance

Check local API/codec health and inspect both private mirror statuses. Witness
at least two advancing signed hosted heartbeats per role, owner-scoped hosted
readback and exact credential/fingerprint bindings. A running listener or a
receiver acknowledgement alone does not verify the full path.

Use only a separately approved real compression operation or clearly labeled
test payload through the existing data path. Require genuine signed source
receipts, hosted acceptance and retained signature/Hub-chain verification.
Compare source receipt IDs/content across receivers, not independent sequence
numbers. Do not insert database receipts, infer savings or call an empty journal
live. Local receiver ownership/readback remains a separate evidence requirement.
Outage/reboot qualification and all RTOS execution remain separately gated.

#### F. Recovery — preserve CURRENT evidence and counters

If activation fails, stop and verify the affected owned application group through
the commissioned lifecycle before any source restoration or restart. With explicit
recovery approval, restore only the checksum-verified original launcher atomically,
preserving its mode/ownership, then restart the same previously loaded services.

Never restore old credential-state snapshots, reset sequence counters, copy a
primary queue over a newer queue, regenerate keys, delete pending mirror events
or remove writer locks to force a start. Keep both hosted journals and keys intact
even when reverting to local-only delivery; retained hosted receipts remain history.
If stop, backup identity, source binding, or restart verification is unresolved,
leave the failure explicit and obtain scoped recovery instructions. Do not claim
local-only recovery, live mirroring or production readiness without readback.
`;
}
function render() {
  const { command } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac telemetry — activation and recovery procedure</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}textarea{width:100%;height:350px;box-sizing:border-box;font:12px/1.5 monospace}pre{white-space:pre-wrap;overflow-wrap:anywhere}button{padding:10px 18px}.notice{padding:16px;border:2px solid #b9770e}</style>
<h1>Mac telemetry — activation and recovery procedure</h1>
<p>GP-OPS-001 · WI-RTOS-06 targeted extract.</p>
<p class="notice">Preparation only. The copyable command is a read-only rehearsal: no backup creation, launcher edits, stop/start or activation.</p>
<button id="copy">Copy read-only activation preflight</button><span id="copied" role="status"></span>
<textarea id="command" readonly aria-label="Read-only activation preflight command">${esc(command)}</textarea>
<pre>${esc(instructions())}</pre>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command");try{await navigator.clipboard.writeText(e.value);document.getElementById("copied").textContent=" Copied"}catch{e.focus();e.select();document.getElementById("copied").textContent=" Selected; use Copy"}};</script></html>`;
}
function renderReadOnly() {
  const { command } = build();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — READ-ONLY preflight AFTER repair</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1{line-height:1.2}textarea{width:100%;height:300px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:14px 20px;background:#17324d;color:white;border:0;font:inherit}.notice{padding:16px;border:2px solid #28734d}code{overflow-wrap:anywhere}#copied{display:block;margin:10px 0;font-weight:600}</style>
<h1>READ-ONLY preflight<br>AFTER the completed parser repair</h1>
<p>GP-OPS-001 · WI-RTOS-06 · one-step extract. The repair is complete; do not repeat it.</p>
<p class="notice">This file contains ONE read-only command. No source writes, backup creation, Keychain access, journal-content reads, service restart or activation.</p>
<ol><li>Click the button below.</li><li>Paste the complete command into <strong>Mac Terminal</strong>, without sudo.</li><li>Run it once and share the final JSON.</li></ol>
<p>The first line must contain <code>GP_MAC_ACTIVATION_PREFLIGHT</code>.</p>
<button id="copy">Copy READ-ONLY preflight</button><span id="copied" role="status">Copy this step only.</span>
<textarea id="command" readonly aria-label="One read-only Mac activation preflight command">${esc(command)}</textarea>
<p>Expected output schema: <code>gp.mac.telemetry.activation-preflight.v1</code>.
If the output has a parser-repair schema, a different command was run.</p>
<p>Any blocker means stop and report it. A clean result is NOT restart or activation permission.
Keep the verified recovery copy and all journals unchanged.</p>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command"),s=document.getElementById("copied");if(!e.value.split("\\n")[0].includes("GP_MAC_ACTIVATION_PREFLIGHT")){s.textContent="Command marker mismatch. Do not run.";return}try{await navigator.clipboard.writeText(e.value);s.textContent="Copied READ-ONLY preflight — GP_MAC_ACTIVATION_PREFLIGHT"}catch{e.focus();e.select();s.textContent="READ-ONLY command selected. Press Command-C, then paste into Mac Terminal."}};</script></html>`;
}
module.exports = { build, instructions, render, renderReadOnly };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Telemetry-Activation-Recovery.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
  const readOnlyDestination = path.join(path.dirname(destination), "Mac-READ-ONLY-Preflight-After-Repair.html");
  fs.writeFileSync(readOnlyDestination, renderReadOnly(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), readOnlyDestination));
}
