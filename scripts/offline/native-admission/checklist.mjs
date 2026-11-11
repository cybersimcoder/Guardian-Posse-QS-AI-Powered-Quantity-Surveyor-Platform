import { hash } from "./common.mjs";
import { validateJob } from "./pcm.mjs";

const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Printable human authority, not automatic authorization or an unsigned pass. */
export function checklistHtml(job) {
  validateJob(job);
  const rows = Object.entries({ "Exact job digest": hash(job), "Job ID": job.id,
    "Workspace": job.workspace, "Node / Linux sandbox": job.node, "Authorized operation": job.operation,
    "Input SHA-256": job.inputDigest, "Maximum input bytes": job.inputBytes,
    "Signed LSOA observation": job.observationDigest, "Signed SpiderClaw request": job.requestDigest,
    "Native binary SHA-256": job.binaryDigest, "Policy SHA-256": job.policyDigest,
    "Authority begins (UTC)": new Date(job.issuedAt * 1000).toISOString(),
    "Authority expires (UTC)": new Date(job.expiresAt * 1000).toISOString() });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Printed authority checklist</title>
<style>body{font:14px system-ui,sans-serif;max-width:900px;margin:28px auto;color:#111;padding:16px}
h1{font-size:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:7px;text-align:left;overflow-wrap:anywhere}
th{width:27%}.line{margin-top:32px;border-bottom:1px solid #111;min-height:20px}.note{border:1px solid #777;padding:12px}
@media print{body{margin:0;padding:0;font-size:11px}h1{font-size:20px}.line{margin-top:25px}tr{break-inside:avoid}}</style>
<h1>Guardian Posse — printed authority checklist</h1>
<p><strong>Signature required. This unsigned form grants no authority.</strong></p>
<table>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>
<h2>Scope approved by signature</h2>
<p>One execution of the exact bounded NC2 encode/decode job above on the selected Linux sandbox,
followed by delivery-only retry to the separately pinned VeriGate receiver.
No arbitrary commands, scans, remediation, installation, service cutover, key rotation or production promotion.</p>
<p>☐ I verified the target, source/binary identity, policy, input custody and observation/request references.</p>
<p>☐ I approve this single operation during the stated window. Revocation or expiry stops new dispatch.
An interrupted or uncertain execution must not be retried under this approval.</p>
<p>☐ I approve local retention of this signed form and its hash-bound evidence.
No raw operational data or signed scan may be publicly exported by this approval.</p>
<div class="line">Authorized signer's printed name / role:</div>
<div class="line">Signature:</div><div class="line">Date / time (with timezone):</div>
<div class="line">Statement of Work / authority record reference:</div>
<p class="note">The signed printed checklist is the human authority record. The runtime's service seal binds
the reviewed scan to the exact job; it is not another required human signature and does not recognize handwriting.
An authorized local operator must inspect the actual signature and scope before registration.
Linux POSIX qualification only. Windows, Mac, hardware timing, Isabelle, generated-codebook CRTA
and installation READY are not granted or established by this form.</p></html>`;
}
