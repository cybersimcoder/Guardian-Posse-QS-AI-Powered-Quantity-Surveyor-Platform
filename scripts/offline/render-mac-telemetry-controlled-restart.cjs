"use strict";
// Explicitly scoped operator handoff; generating it never runs native controls.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const prior = require("./render-mac-telemetry-reboot-baseline.cjs");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const marker = "GP_MAC_CONTROLLED_RESTART_ONCE";
function build(approval) {
  if (!approval?.expected || !Number.isSafeInteger(approval.issuedAt) || !Number.isSafeInteger(approval.expiresAt))
    throw Error("EXPLICIT_APPROVAL_BINDING_REQUIRED");
  const old = prior.build().command;
  const anchor = "(async()=>{const result=await baseline.exports.collect(";
  if (old.split(anchor).length !== 2) throw Error("BASELINE_LOADER_LAYOUT_CHANGED");
  const manifest = old.match(/collect\(\{lifecycleHashes:(\{[^\n]+?\})\}\)/);
  if (!manifest) throw Error("LIFECYCLE_MANIFEST_MISSING");
  let command = old.slice(0, old.indexOf(anchor)).replaceAll("GP_MAC_REBOOT_BASELINE_READ_ONLY", marker);
  command += "const restart={exports:{}};\n(function(require,module,exports){\n" +
    fs.readFileSync(path.join(__dirname, "mac-telemetry-controlled-restart.cjs"), "utf8") +
    '\n})((name)=>name==="./mac-telemetry-reboot-baseline.cjs"?baseline.exports:' +
    'name==="./mac-telemetry-postedit-readonly.cjs"?postedit.exports:' +
    'name==="./mac-nucleus-publisher-readonly.cjs"?observer.exports:require(name),restart,restart.exports);\n';
  const wrapperHash = crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname, "log-stream.mjs"))).digest("hex");
  const options = { ...approval, lifecycleHashes: JSON.parse(manifest[1]), wrapperHash };
  command += `(async()=>{const result=await restart.exports.execute(${JSON.stringify(options)});` +
    'console.log(JSON.stringify(result));if(result.status!=="LOCAL_RECOVERY_OBSERVED_HOSTED_DELIVERY_NOT_VERIFIED")process.exitCode=1;})()' +
    '.catch(()=>{console.log(JSON.stringify({schema:"gp.mac.telemetry.controlled-restart.v1",status:"UNKNOWN_DO_NOT_RETRY"}));process.exitCode=1;});\n' + marker;
  const program = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n" + marker));
  const launcher = fs.readFileSync(path.join(__dirname, "mac-restart-node-launcher.cjs"), "utf8");
  command = "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH -u NODE_COMPILE_CACHE -u NODE_V8_COVERAGE node --input-type=commonjs <<'" + marker + "'\n" +
    "const selectedRuntime={exports:{}};\n(function(require,module,exports){\n" + launcher +
    "\n})(require,selectedRuntime,selectedRuntime.exports);\n" +
    "const outcome=selectedRuntime.exports.launch(" + JSON.stringify({
      program, issuedAt: approval.issuedAt, expiresAt: approval.expiresAt,
      plistHash: require("./mac-telemetry-postedit-readonly.cjs").PLIST_HASH,
    }) + ");console.log(JSON.stringify(outcome.report));process.exitCode=outcome.exitCode;\n" + marker;
  return { command, sha256: crypto.createHash("sha256").update(command).digest("hex") };
}
function render(approval) {
  const { command, sha256 } = build(approval);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — approved controlled restart — one attempt</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1{line-height:1.2}textarea{width:100%;height:260px;box-sizing:border-box;font:12px/1.5 monospace}button{padding:14px 20px;background:#17324d;color:white;border:0;font:inherit}.notice{padding:16px;border:2px solid #b9770e;background:#fffaf0}code{overflow-wrap:anywhere}#copied{display:block;margin:10px 0;font-weight:600}</style>
<h1>Mac Hub — controlled services restart<br>ONE attempt, not a Mac reboot</h1>
<p>GP-OPS-001 · WI-RTOS-06 · existing signed-in Apple Silicon Mac operator only, without sudo.</p>
<p class="notice">You approved Hub-services restart and confirmed saved, idle work. Run only while that remains true.
This interrupts the Hub API, encoder/decoder and supervised frontends. Normal startup may use existing Keychain identities,
append current state and send configured signed mirror telemetry. No private-key export, source update, counter reset, queue restoration,
writer-lock removal, OS reboot or hosted-outage experiment is authorized. Shared nginx, PostgreSQL, Ollama, Pis and networking are outside scope.</p>
<p>Expires: <strong>${esc(new Date(approval.expiresAt).toISOString())}</strong>. Generating this document has not restarted anything.</p>
<ol><li>Leave the existing Hub running until this command starts. Save work and finish active tasks.</li>
<li>Click Copy, paste the whole phase into Mac Terminal without sudo, and run ONCE.</li>
<li>Terminal Node is used only to select the Node executable named by the checksum-verified retained Hub plist. The actual controller runs under that existing native Node 22 or newer, matching the maintained installer minimum. No tools, PATH or startup settings are changed.</li>
<li>It rechecks the exact baseline, source, retained recovery and startup policy, then writes a private one-use attempt record before stop.</li>
<li>The maintained lifecycle controller stops only the owned Hub group. Only a complete-stop witness permits one bootstrap of the retained Hub registration.</li>
<li>It observes startup for a bounded number of checks. Existing launchd KeepAlive can retry internally; this command never adds another bootstrap.</li>
<li>Keep Terminal open. Do not interrupt, rerun, force-kill or clear locks. A disconnect or missing result is UNKNOWN, not permission to retry.</li>
<li>Keep private records under the existing Telemetry/activation/restart-attempts directory. Return only the final sanitized JSON.</li></ol>
<button id="copy">Copy approved ONE-ATTEMPT restart</button><span id="copied" role="status">One phase only.</span>
<textarea id="command" readonly aria-label="Approved one-attempt Hub restart">${esc(command)}</textarea>
<p>First line: <code>${marker}</code>. Checksum (not a signature): <code>${sha256}</code>.</p>
<p>Expected local result: <code>LOCAL_RECOVERY_OBSERVED_HOSTED_DELIVERY_NOT_VERIFIED</code>.
This is not signing-key, queue-preservation, hosted-delivery, OS-reboot or production acceptance.</p>
<p class="notice">On refusal or incomplete result, stop and return JSON. Earlier stop steps may have completed.
Do not bootstrap, repair, restore source, remove attempt records or repeat the command. Further recovery requires review.</p>
<script>document.getElementById("copy").onclick=async()=>{const e=document.getElementById("command"),s=document.getElementById("copied");if(!e.value.split("\\n")[0].includes("${marker}")){s.textContent="Marker mismatch. Do not run.";return}try{await navigator.clipboard.writeText(e.value);s.textContent="Copied ONE-ATTEMPT restart; run only once"}catch{e.focus();e.select();s.textContent="Command selected. Press Command-C, then paste into Mac Terminal."}};</script></html>`;
}
function instructions() {
  return `#### D4. Approved one-attempt Hub-services restart

This phase is available only as a separately issued Mac-CONTROLLED-RESTART-ONCE.html
handoff bound to a reviewed local baseline, an explicit saved-and-idle confirmation,
and an expiring services-only restart approval. The manual and its historical
review-only phases do not themselves grant execution authority.

Terminal Node 22 or newer may perform read-only selection of the exact Node
executable in the checksum-verified retained startup plist. The selected
executable must itself report native Apple Silicon Node 22 or newer, matching
the maintained installer minimum, before the controller gate is reached.
No tool installation, PATH rewrite or runtime
version fallback is performed.

The handoff rechecks the exact source, private recovery bindings, local publisher
summaries, process births, GUI domain, disabled policy, startup arguments and
selected tools before requesting downtime. It records private, synced, exclusive
attempt phases under the existing Telemetry/activation/restart-attempts directory.
Never delete these records or regenerate a handoff to bypass a consumed attempt.

The maintained lifecycle controller performs the owned Hub stop. A complete-stop
witness and unchanged prerequisites are required before one launchd bootstrap.
No forced kill, lock removal, source installation, credential rotation, old-state
restoration, OS reboot or network outage is included. Shared services and Pis
remain outside scope. Existing launchd KeepAlive may retry automatically.

Normal startup can use retained Keychain identities, append current application
state and send configured signed hosted-mirror metadata. An accepted startup
request is not recovery. Bounded local observation checks new owned process births,
local publishers and an application-health response, not merely bootstrap HTTP 200.
Local availability remains separate from signing-key usability, preserved queues,
owner-scoped retained receiver evidence, reboot acceptance and production readiness.

Run an issued command once in the same Mac GUI session without sudo. Keep Terminal
open and return only its final sanitized JSON. A timeout, disconnect, partial stop
or missing final output is UNKNOWN: preserve records and obtain reviewed recovery
instructions. Never bootstrap again or restore historical queues/counters to make
a test pass. Fixture checks are not physical Mac qualification.
`;
}
module.exports = { build, render, instructions };
// No default CLI: an unbound invocation must never manufacture restart authority.
