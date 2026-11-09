"use strict";
// Operator review only; never an outage, reboot, recovery or native execution command.
const fs = require("node:fs"), path = require("node:path");
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const sections = [
  {
    title: "What the isolated tests establish",
    text: `The maintained SDK tests run encoder and decoder fixtures in separate real
Node processes using temporary synthetic identities and actual file-backed
encrypted queues, mirror journals, writer locks and durable primary sequence
stores. Every network call is replaced with a test receiver before a publisher
is created. No native Mac, Keychain, live receiver or installed service is used.

The cases cover hosted outage while the local primary commits, both receivers
unavailable with both queues replayed after process exit, acknowledgement loss
after a synthetic receiver commit, full mirror capacity, mirror persistence
failure, and abrupt process exit with a retained writer lock.
The receiver fixture verifies Ed25519 signatures, stream continuity and exact
signed replay bytes. A replay adds no second fixture receiver effect.
Signing-material files, queue keys and saved mirror configuration are compared
before/after reopening. No test reinitializes occupied queues to make it pass.

These are synthetic process-reopen checks, not Mac reboot, Keychain, launchd,
power-loss durability, production receiver idempotency or live source receipts.
Passing source tests never changes native readiness.`,
  },
  {
    title: "Known limits and prerequisite order",
    text: `Physical outage qualification and physical reboot qualification remain
NOT_RUN / NOT_VERIFIED. The last operator-supplied native observation had a
verified saved launcher edit and recovery baseline but both running roles
reported mirroring not configured. That is NOT_READY for a hosted-outage test,
not evidence that local delivery failed.

Preserve the operator's keep-Hub-running decision. Continuing these tasks only
authorizes isolated tests and preparation, not interruption. First obtain
separate approval for the controlled Hub stop/start procedure, qualify local
recovery and actual owner-bound dual delivery, then request a separately bounded
outage experiment. Reboot requires its own maintenance-window approval.
Do not combine these into an implied general activation approval.

Current metadata-only observers intentionally do not expose durable sequence
counters or private queue contents. Sequence-continuity acceptance therefore
requires approved signed source events and receiver records, not silently reading
credential-state or decrypting journals. A missing readback stays UNKNOWN.`,
  },
  {
    title: "Before any physical experiment",
    text: `Confirm exact Mac/user/installation, scope, duration, saved idle work and
explicit approval for the particular experiment. Reverify launcher and startup
registration checksums, private recovery bindings, public role fingerprints,
current owned process birth identities, startup/disabled policy, expected local
ports and primary/mirror metadata without opening private keys or queues.
Retain a private evidence packet outside the immutable recovery baseline.

Record only approved sanitized evidence: observation time; macOS boot identity/
uptime through a reviewed read-only collector; process identities; role public
fingerprints and credential bindings; source/configuration checksums; actual
local and owner-scoped hosted receipt IDs, signatures and accepted per-stream
sequence high-water marks; and mirror summary counts.
Use the D3 read-only reboot-baseline recorder for boot and hashed process-birth
observations. The existing post-edit observer alone does not capture that baseline.

Require two advancing signed heartbeats per role and a reviewed normal-workload
source receipt baseline through independently authorized source operations.
No compression workload is granted by this preparation. Counters from different
receivers are independent; compare source receipt content/IDs for correspondence,
not numeric equality between local and hosted counters.
Missing owner-scoped readback, live signing verification or a counter baseline
blocks continuity acceptance. Do not regenerate keys or reset state to fill gaps.`,
  },
  {
    title: "Physical hosted-outage qualification",
    text: `Approve only a specific reversible mirror-only failure mechanism after it
has been shown not to affect the primary local destination. The exact mechanism,
target, duration, recovery step and observer must be reviewed before execution;
none is supplied or authorized by this document.
Do not unplug the Mac, disable Wi-Fi, change the router/DNS/firewall, edit live
configuration or disrupt the hosted service as an improvised test.

During the approved bounded outage, witness local signed heartbeat/receipt
acceptance continue with increasing primary stream sequences. Observe hosted
delivery errors and pending mirror counts. Retained prior events must not
disappear or advance accepted counters without the actual receiver evidence.
A full or failed mirror journal must remain an explicit delivery gap; primary
commit success is not proof the failed mirror event was admitted.

Restore only the approved failure mechanism, then require actual owner-bound
hosted replay and retained verification. Check that retries preserve the exact
signed envelope, timestamps, sequence and source receipt ID and do not cause
duplicate receiver effects. New events must follow accepted stream high-water
marks without reset or regression. Pending older events may replay with their
original sequences; that is not a sequence reset. Preserve local delivery
evidence independently. A receiver acknowledgement or empty pending count alone
does not establish retained signature/Hub-chain acceptance.

Stop the experiment at the approved time, any local-delivery failure, unsafe
pending growth, changed identity, source drift or missing receiver evidence.
Do not broaden the network failure or clear pending events to obtain success.
Report PASSED only within the exact witnessed scope; otherwise retain
FAILED, INCOMPLETE or UNKNOWN with the source of the gap.`,
  },
  {
    title: "Physical orderly-reboot qualification",
    text: `An approved reboot is a separate outage, not an extension of read-only
checks or application restart approval. Save work, confirm the signed-in account
and Keychain access expectations, and retain the complete before packet.
Confirm the approved native shutdown path closes publishers and releases their
own writer locks. Do not release another process's lock manually.

After the separately approved OS reboot, record changed boot identity, then
verify the retained user LaunchAgent and expected process birth identities after
login. User-session startup is not pre-login boot service acceptance.
Recheck exact saved launcher/configuration/startup bytes and public fingerprints;
require actual post-login signing/delivery to establish usable existing keys.
File presence or a matching public fingerprint alone does not prove Keychain
access. Verify the local API and both role services independently.

Use signed events and accepted high-water marks to witness retained primary and
mirror sequence continuity, exact replay of previously pending events, and new
sequence advancement. Require source/receiver retained readback before calling
the queues preserved. No reenrollment, initialization, counter reset, identity
replacement, source rollback or queue replacement is allowed.

An orderly reboot is not a power-failure or sudden-shutdown test. The fixture
process-reopen tests establish neither one. Record all three scopes separately.`,
  },
  {
    title: "Abrupt shutdown and writer-lock refusal",
    text: `The current file-backed mirror uses an exclusive writer lock. Our abrupt
fixture process exit leaves that lock intact, and a new fixture process refuses
to open it with EEXIST before making any network request. The queued bytes,
encryption key, signing identity and lock remain unchanged.

This is a demonstrated safe refusal, not automatic recovery. Unattended native
recovery after an unclean shutdown is NOT_QUALIFIED.
Do not delete a writer lock simply because a PID is absent: PID reuse, process
identity, boot identity, role/destination bindings and current writer absence
require a separately reviewed stale-lock recovery protocol. This work provides
no stale-lock remover and no permission to create one on the live installation.

If any shutdown/reboot leaves service availability or lock ownership unknown,
retain private diagnostics and the original data and obtain scoped recovery
instructions. Never treat clearing the lock or resetting queues as acceptance.`,
  },
];
function instructions() {
  return `#### D2. Hosted outage and reboot persistence qualification — PREPARED, NATIVE NOT RUN

Host: existing Apple Silicon Mac Hub. Current authority: keep Hub running;
isolated source tests and operator preparation only. No restart, reboot, live
outage, key use, workload, networking change or RTOS execution is authorized.
This review contains no executable command or copy button.

${sections.map((section, index) => `##### ${index + 1}. ${section.title}\n\n${section.text}`).join("\n\n")}
`;
}
function render() {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac — outage and reboot qualification — review only</title>
<style>body{max-width:1000px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui;color:#17324d}h1,h2{line-height:1.25}.notice{padding:18px;border:2px solid #b9770e;background:#fffaf0}section{border-top:1px solid #cbd5df;margin-top:24px;padding-top:8px}h2{font-size:21px}p{overflow-wrap:anywhere}</style>
<h1>Hosted-outage and reboot qualification<br>Isolated checks and physical-test checklist</h1>
<p>GP-OPS-001 · WI-RTOS-06 · existing Mac Hub only.</p>
<p class="notice"><strong>KEEP HUB RUNNING.</strong> Native outage and reboot tests are NOT_RUN / NOT_VERIFIED. This review has no runnable command. No interruption, network change, lock removal or RTOS is authorized.</p>
<p>Synthetic fixtures exercise actual SDK persistence across separate Node processes. They do not use the Mac, Keychain or production receivers.</p>
${sections.map((section, index) => `<section><h2>${index + 1}. ${esc(section.title)}</h2>` +
    section.text.split("\n\n").map(paragraph => `<p>${esc(paragraph).replace(/\n/g, " ")}</p>`).join("") + "</section>").join("")}
<p class="notice">Safe refusal after a stale writer lock is not unattended recovery. Keep physical restart, orderly reboot and abrupt-shutdown qualification separate.</p></html>`;
}
module.exports = { sections, instructions, render };
if (require.main === module) {
  const destination = path.resolve(__dirname, "../../generated-artifacts/guardian-posse-operator-manual/Mac-Outage-Reboot-Qualification-REVIEW-ONLY.html");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, render(), { mode: 0o600 });
  console.log(path.relative(path.resolve(__dirname, "../.."), destination));
}
