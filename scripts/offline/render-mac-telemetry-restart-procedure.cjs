"use strict";
// Review document only. This module never imports or invokes a native controller.
const fs = require("node:fs"), path = require("node:path");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const sections = [
  {
    title: "Approval and maintenance window",
    body: `Preparation is approved; downtime and execution are NOT approved.
Before issuing an executable handoff, obtain explicit approval for one controlled
stop/start attempt of the existing Hub application group, including loading the
saved hosted-mirror configuration. The operator must confirm that jobs,
compression work, transfers, uploads and local writes have finished, all work
is saved, and the maintenance window is open. A running service or clean status
report cannot establish business-work quiescence.

Expect temporary loss of the Hub API, encoder/decoder and supervised frontends.
Duration is not guaranteed; an incomplete stop or failed start can extend the
outage until separately reviewed recovery. This is a first native qualification
attempt, not previously demonstrated restart or reboot acceptance.`,
  },
  {
    title: "Revalidate before causing downtime",
    body: `Use the existing Apple Silicon Mac Hub, the same signed-in non-root user
and the same macOS GUI domain. Recheck the complete post-edit read-only gate
immediately before stopping: exact edited launcher, 755 mode/ownership, retained
private recovery bindings, both role identities/configurations, current settings
and the five-file lifecycle source graph. Re-inventory owned supervisors,
process birth identities, startup registrations and selected listeners; never
execute cached PIDs or infer ownership from a port alone.

Only com.guardianposse.hub was reported loaded in the reviewed baseline; no tray
service is to be introduced. Revalidate that exact retained plist and its loaded
state. Inspect the current GUI domain, disabled-policy state and startup policy
(including RunAtLoad, KeepAlive and any ExitTimeOut), and validate availability
and ownership of its configured launcher, wrapper and selected toolchain paths.
These restart-specific native values are not established by the earlier HTTP
status result. Missing or unrecognized prerequisites must refuse BEFORE stop;
do not enable a disabled service, change paths or install a tool to bypass them.

An existing lifecycle operation or an unexplained journal writer lock is a
review gate, never permission to remove locks. The earlier Keychain/public-key
correspondence observation is not proof of current post-login unlock/access.
Do not read or export private keys merely to make the preparation look complete.`,
  },
  {
    title: "Preserve recovery and record the attempt",
    body: `Reverify, do not recreate or overwrite, the existing private recovery
baseline under Telemetry/activation/hosted-mirror-launcher-baseline. The original
launcher checksum is
e39cc40dba22c6cedbea67fb2bef1611ad1bcaf9a98a874f701044d5a223e8b6;
the edited launcher checksum is
eef8f36806321439733f3b071ecf9bd3780b39d661aa987a21673949d0db9c6a.
The retained Hub plist checksum is
1651b8a527f8fb5bdceea20181b7cd6dfa42c527e09f8c2b342a400d5941ffb4.
These are reviewed byte checksums, not release signatures.

An approved execution handoff must retain a private, exclusive local attempt
record outside the immutable recovery baseline before requesting a stop. Record
phase transitions and sanitized outcomes; consume one-attempt authority before
side effects. A Terminal disconnect, timeout or missing final output is UNKNOWN,
not permission to rerun. Preserve partial records and inspect before recovery.
The existing controller also creates its own scoped operation lock and stop
record; these control writes must be disclosed as part of restart approval.
Keep raw local configuration, service plists and logs off chat/cloud.`,
  },
  {
    title: "Request the maintained data-preserving stop",
    body: `Only after all checks and explicit downtime/no-active-work approval:
use the checksum-verified installed lifecycle controller's stop action with
apply and confirm-no-active-work enabled. Do not use uninstall, kill by port or
name, guessed PIDs, a second foreground launcher, or a generic kickstart.

The reviewed controller re-inventories under its own exclusive lifecycle lock,
rechecks startup configuration and process identities, unloads only owned loaded
Hub registrations, and waits for its same-owner/same-birth SIGTERM targets.
It does not implement a SIGKILL escalation. macOS launchd also participates in
unloading its jobs; its shutdown policy must be reviewed, not represented as a
guarantee that every child receives only graceful treatment.

The stop operation preserves the installation and retained data. The startup
plist remains on disk, while the loaded job is temporarily removed from the GUI
domain. Do not stop nginx, PostgreSQL, Ollama, macOS, Pi 1/Pi 2 or networking.
Normal publisher shutdown may flush current state; do not snapshot and later
restore old counters or queue contents.`,
  },
  {
    title: "Require complete stop before allowing start",
    body: `The stop must return STOPPED successfully. Confirm no remaining owned
Hub process tree, no selected configured listeners, and no owned Hub job still
loaded. Revalidate the retained startup configuration and launcher again.
A successful signal request, bootout response, empty PID hint or elapsed timeout
is not a complete-stop witness.

If the controller refuses, times out, returns incomplete, or evidence is missing,
report the actual phase and whether earlier unload/stop steps may have completed.
Do not bootstrap, force-kill, clear locks, retry, restore source, or claim the Hub
is still available. Obtain scoped recovery instructions. A recovery-approved
source restoration is a separate action, not an automatic error handler.`,
  },
  {
    title: "Start only the same retained Hub registration",
    body: `Only after the successful stop witness and revalidation: make one
bootstrap request for the exact retained com.guardianposse.hub plist in the same
user GUI domain. Restore only the job that was loaded before the stop; introduce
no tray job and do not launch start.sh separately. Do not rewrite the plist,
enable services, change ports, or modify the gateway, database, models or Pis.

One bootstrap request is not a guarantee of one process execution: launchd's
existing KeepAlive policy may perform automatic retries. Do not add a second
manual attempt if startup is unresolved. A successful bootstrap means only that
the startup request was accepted, not that the API, frontends or publishers work.

Normal Hub startup can read its retained Keychain identities and current saved
state, initialize normal application/database components, and append current
publisher counters/queues/journals. With the edited launcher, it may generate and
send signed metadata to the configured hosted mirror as well as the primary
local destination. Restart approval must cover these normal startup effects;
there is no private-key export, credential reset or old-state restoration.`,
  },
  {
    title: "Verify local recovery, then evaluate delivery separately",
    body: `Use bounded post-start observation, not an unbounded wait or a silent
retry loop. Require the same owned Hub registration and one recognized
supervisor, no unowned configured listeners, local API availability on its
reviewed port 18080, and encoder/decoder health/status on 7340/7341. Use only
already-established local API health routes; do not guess a new endpoint or
change authentication to get a green response. Capture the actual startup
outcome, source checksum and any explicit unavailable/degraded result.

The existing post-edit observer validates current sources and role summaries
without reading queue or journal contents. Report both roles independently.
A configured mirror, writer lock, HTTP 200 or acknowledgement alone does not
prove the running signing key or retained hosted delivery.

Require separate owner-scoped hosted readback, exact credential/fingerprint
bindings, at least two advancing signed hosted heartbeats per role, and retained
signature/Hub-chain verification before claiming live mirrored telemetry. Local
receiver ownership/readback is separately required. No real compression job or
synthetic payload is authorized merely by restart approval. No injected database
receipts, invented savings, RTOS work, reboot or outage test is included.`,
  },
  {
    title: "Failure and recovery boundaries",
    body: `A failed or uncertain start must remain explicit. Retain private attempt
records and bounded local diagnostics; do not upload raw logs or configuration.
If any owned process remains, do not start a duplicate or overwrite its source.
Any further stop, rollback or retry requires review and separately scoped
authority; this preparation document grants none.

With separate recovery approval, and only after a verified safe stop, restore
only checksum-verified original launcher bytes atomically with original
ownership/mode, then use a separately approved same-registration start. Never
restore credential-state snapshots, reset sequence counters, replace newer
queues, regenerate keys, delete pending mirror events or remove writer locks
to force startup. Historical hosted receipts and current journals stay intact.
If recovery identity, stop or readback is unresolved, do not claim recovery.

Restart qualification does not prove login/reboot recovery, hardware RTOS
acceptance, or production readiness. Those remain separate evidence gates.`,
  },
];
function instructions() {
  return `#### D1. Controlled Hub restart — PREPARATION ONLY, NOT EXECUTED

Host: existing Apple Silicon Mac Hub. This is a review of WI-RTOS-06, not an
installer, a restart command, or permission to interrupt the working Hub.
The latest operator-supplied post-edit observation had no blockers, one owned
supervisor, 65 owned processes, HTTP 200 from both roles, and both mirrors
reported not configured. That observation is historical, not an execution lease.

No executable command or copy button is included. Nothing in this document
creates an attempt record, unloads a service or starts a process. An executable
handoff must be built and tested separately after explicit scoped approval.

${sections.map((section, index) => `##### ${index + 1}. ${section.title}\n\n${section.body}`).join("\n\n")}
`;
}
function render() {
  const notice = "REVIEW ONLY. Preparation is approved; downtime, stop/start execution and RTOS are not. No command to copy or run is included.";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — controlled restart procedure — review only</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1,h2{line-height:1.25}.notice{padding:18px;border:2px solid #b9770e;background:#fffaf0}section{border-top:1px solid #cbd5df;margin-top:24px;padding-top:8px}h2{font-size:21px}p{overflow-wrap:anywhere}.lead{font-weight:600}</style>
<h1>Controlled Hub restart<br>Preparation review — do not execute</h1>
<p>GP-OPS-001 · WI-RTOS-06 · existing Mac Hub only.</p>
<p class="notice">${esc(notice)}</p>
<p class="lead">The whole supervised Hub group may be temporarily unavailable. A failed stop/start may extend that outage. Starting the edited launcher can begin hosted mirror telemetry.</p>
<p>Preserve keys, current counters, queues, journals and the verified recovery backup. Shared nginx/PostgreSQL/Ollama services, Pis and networking remain outside the stop scope.</p>
${sections.map((section, index) => `<section><h2>${index + 1}. ${esc(section.title)}</h2>` +
    section.body.split("\n\n").map(paragraph => `<p>${esc(paragraph).replace(/\n/g, " ")}</p>`).join("") + "</section>").join("")}
<p class="notice">Next gate: explicit maintenance-window, no-active-work and restart/startup-effects approval. This document reports no execution or physical-host acceptance.</p></html>`;
}
module.exports = { sections, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Controlled-Restart-REVIEW-ONLY.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
