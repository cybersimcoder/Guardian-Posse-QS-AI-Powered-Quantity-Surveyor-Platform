#!/usr/bin/env node
/** Self-contained review document; archive links download bytes, never execute. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const [rootArg, destination] = process.argv.slice(2);
if (!rootArg || !destination) throw Error("Usage: <sealed-review-directory> <new-report.html>");
const root = path.resolve(rootArg);
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json")));
const validation = JSON.parse(fs.readFileSync(path.join(root, "validation.json")));
const automatic = manifest.automaticGovernance;
const title = automatic ? "Automatic governance verification review" : "Reconciled governance source review";
const bytes = fs.readFileSync(root + ".tar.gz");
const digest = crypto.createHash("sha256").update(bytes).digest("hex");
const checksum = fs.readFileSync(root + ".tar.gz.sha256", "utf8");
if (checksum.split(/\s+/)[0] !== digest || validation.status !== "SOURCE_CHECKS_PASSED")
  throw Error("Sealed archive checksum or source validation mismatch");
const escape = text => String(text).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const patchRows = manifest.patches.map(row =>
  `<tr><td>${escape(row.target)}</td><td>${row.target.endsWith("/src/app.ts")
    ? "Preserves both Mac readiness exceptions; adds local Governor gateway."
    : row.target.endsWith("/App.tsx") ? "Adds HubGovernance import and /hub-governance route."
    : row.target.includes("/routes/") ? "Adds owner-scoped local Governor router before protected routes."
    : "Adds local Governor schema export; SQL is not executed."}</td></tr>`).join("");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Hub — Reconciled Governance Source Review</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5f7;color:#182735;font:16px/1.55 system-ui,sans-serif}
main{max-width:960px;margin:32px auto;padding:32px;background:white;border:1px solid #d9e1e7;border-radius:12px}
h1{font-size:30px;line-height:1.2;margin:12px 0}h2{font-size:21px;margin-top:30px}
.label{font-size:13px;font-weight:700;letter-spacing:.06em;color:#344e64}
.notice{padding:16px;background:#fff5df;border-left:4px solid #a97112}
.downloads{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0}
a.button{padding:12px 16px;background:#163e5e;color:white;text-decoration:none;border-radius:6px;font-weight:600}
a.secondary{background:#e8eef3;color:#163e5e}
code,pre{font-family:ui-monospace,monospace;font-size:13px;overflow-wrap:anywhere}
pre{white-space:pre-wrap;padding:16px;background:#edf2f6;border-radius:6px}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:left;vertical-align:top;padding:12px;border-bottom:1px solid #d9e1e7}
td:first-child{width:47%;overflow-wrap:anywhere}li{margin:7px 0}
@media(max-width:650px){main{margin:0;padding:20px;border:0;border-radius:0}h1{font-size:25px}td,th{padding:8px}}
@media print{body{background:white}main{border:0;margin:0}.downloads{display:none}}
</style></head><body><main>
<div class="label">GUARDIAN POSSE · MAC HUB · SOURCE REVIEW ONLY</div>
<h1>${title}</h1>
<p>Prepared for baseline <code>${escape(manifest.baseline)}</code>, with the operator-reported local API changes preserved.</p>
<div class="notice"><strong>Not an installer. Nothing has been applied to the Mac.</strong>
Unsigned source review only. Native build, target-source verification and native acceptance have not run.
Production readiness remains <strong>false</strong>. No mission is active.</div>
<div class="downloads">
<a class="button" download="${escape(path.basename(root))}.tar.gz" href="data:application/octet-stream;base64,${bytes.toString("base64")}">Download source-review archive</a>
<a class="button secondary" download="${escape(path.basename(root))}.tar.gz.sha256" href="data:text/plain;base64,${Buffer.from(checksum).toString("base64")}">Download checksum</a>
</div>
<p><strong>Archive SHA-256</strong><br><code>${digest}</code></p>
<p>A checksum detects changed bytes; it is not a release signature or independent trust anchor.</p>
<h2>What was reconciled</h2>
<p>The supplied GET-only readiness exception was inserted at both original Clerk fallthroughs.
The reconstructed API before-snapshot exactly matches the Mac's reported Git blob
<code>${escape(manifest.reconciliation.macApiPreimageBlob)}</code>.
Both exceptions remain byte-for-byte in the candidate.</p>
<p>${automatic
  ? `The original archive is unchanged. Four frontend payload files are updated and six new source files are included; all four reconciled patches are unchanged.`
  : `The original review is unchanged. All ${manifest.payload.length} retained payload files and the other three patches remain byte-for-byte unchanged.`}
This is a bounded review, not the latest complete SpiderClaw release or an all-product governance activation.</p>
${automatic ? `<h2>Approved automatic verification</h2><p>Authenticated GET-only evidence reads, schema and owner-scope checks,
SHA-256 hashing and receipt-chain verification are automatic. System changes still require human approval.
The operator view offers a hash-only report. The native-review directory includes an unsigned Node 22+ Mac monitor
that can repeat checks while its process runs, independently of a browser tab.</p>
<p><strong>No credentials, target configuration or launchd supervision are provisioned.</strong>
The monitor reads only existing operator-selected Keychain credentials. Offline targets stay on loopback; online
targets require HTTPS. There is no fallback, account joining, tool dispatch, automatic approval or policy activation.</p>` : ""}
<h2>Four reviewed source changes</h2>
<table><thead><tr><th>Source target</th><th>Candidate change</th></tr></thead><tbody>${patchRows}</tbody></table>
<p>The backend and additive schema are included for review only. This is <strong>not a route-only patch</strong>.
Local project registration receipts do not prove execution, approval, enforcement, signing or compliance.</p>
<h2>Preserved local changes</h2>
<p>These reported changed paths are outside every patch and payload target. Their actual bytes were not collected or validated.</p>
<ul>${manifest.reconciliation.preservedChangedPaths.map(p => `<li><code>${escape(p)}</code></li>`).join("")}</ul>
<p>Untracked runtime directories, backups, keys, models, accounts, receipts, journals and power supervision must also remain intact.</p>
<h2>Workspace verification</h2>
<ul><li>${validation.packagingTests.passed} focused packaging tests passed, including target mismatch, occupied-path and immutable-output rejection.</li>
<li>${automatic ? "Full online frontend typecheck and production build passed; 32 focused UI tests passed. The Node monitor was bundled and nine monitor tests passed."
  : "Four candidate integrations parsed successfully without executing application code."}</li>
<li>API patch applicability and exact candidate bytes were checked on a synthetic reconstructed source, not the physical Mac.</li>
<li>${automatic ? "All four reconciled patches are unchanged; the updated payload is hash-inventoried." : "Payload and unchanged-patch equality verified against the retained review."}</li>
<li>${automatic ? "Prior backend feature validation is retained separately as historical evidence; backend feature checks were not rerun."
  : "Prior feature validation is retained separately as historical evidence; those feature checks were not rerun here."}</li></ul>
<p>${automatic ? "The online frontend production build passed; no full native Mac installation/build acceptance is claimed."
  : "No complete application build is claimed."}
No new database test, signed-in UI verification, native SDK test or hardware acceptance is claimed.
The prior full API typecheck timed out.</p>
<h2>Read-only target check after separately authorized private transfer</h2>
<p>First compare the archive checksum. After inspecting and extracting the archive into a new private review directory,
the included checker supports these read-only checks from that directory:</p>
<pre>node verify-sources.cjs
node verify-sources.cjs --target-source /Users/kojie/GuardianPosseHub</pre>
<p>The target check verifies source preimages and new-file absence only. A mismatch means stop and reconcile,
not overwrite. It does not prove database, startup, model or live-UI compatibility.</p>
<h2>Still required before cutover</h2>
<ol><li>Preserve dirty source, state and recovery materials; complete the exact-target source check.</li>
<li>Review the changed readiness probe, startup and lockfile privately.</li>
<li>Review the actual database catalog, additive SQL and recovery backup. SQL execution requires separate approval.</li>
<li>Stage off the live directory and complete the native build with the Mac's working toolchain and dependencies.</li>
<li>Separately approve exact publication and bounded restart with a verified recovery path.</li>
<li>Verify existing login, ownership boundaries, Nucleus visibility, probes and source/UI freshness on the Mac.</li></ol>
<p><strong>The installed browser 404 is not yet fixed.</strong> No pull, reset, clean, reinstall, dependency prune,
schema execution, account migration, GitHub push or service restart was performed.</p>
</main></body></html>`;
fs.writeFileSync(destination, html, { flag: "wx", mode: 0o600 });
console.log(JSON.stringify({ report: destination, archiveSha256: digest, productionReady: false }, null, 2));