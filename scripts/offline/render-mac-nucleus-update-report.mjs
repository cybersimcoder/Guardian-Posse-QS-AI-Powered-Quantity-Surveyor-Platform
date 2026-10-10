#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function render(report, runbook) {
  if (report.schema !== "gp.mac-nucleus.update-review.v1" ||
      !/^[a-f0-9]{40}$/.test(report.reviewCommit ?? "") ||
      !Array.isArray(report.files) || !report.files.length ||
      !/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(report.repositoryUrl ?? "")) {
    throw Error("Invalid independently recorded review-source metadata");
  }
  // These inputs describe SOURCE custody only. They cannot promote hardware,
  // receiver acceptance, transport measurements or a VeriGate verdict.
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mac Nucleus controlled update — source review</title><style>
body{font:16px/1.6 system-ui,sans-serif;max-width:1100px;margin:36px auto;padding:0 24px;background:#f5f7fa;color:#152535}
section{background:white;padding:22px;border:1px solid #cbd5df;border-radius:10px;margin:20px 0}
h1{line-height:1.2}.warning{border-left:5px solid #aa6100;background:#fff4de;padding:16px}
code,pre{overflow-wrap:anywhere}pre{white-space:pre-wrap;font:13px/1.6 ui-monospace,monospace}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{text-align:left;padding:9px;border-bottom:1px solid #d9e1e8;overflow-wrap:anywhere}
@media print{body{margin:0;background:white}.warning{border:1px solid #aa6100}}
</style><h1>Mac Nucleus controlled update</h1>
<p class="warning"><strong>NOT_READY — SOURCE REVIEW ONLY.</strong> The Mac was not updated or restarted.
The candidate is not a signed release. Recovery, isolated native acceptance, receiver evidence and controlled cutover remain required.</p>
<section><h2>Verified review source</h2><p>Private repository: <a href="${esc(report.repositoryUrl)}">${esc(report.repositoryUrl)}</a></p>
<p>Review commit: <code>${esc(report.reviewCommit)}</code><br>Verified base: <code>${esc(report.baseCommit)}</code></p>
<p>Production platform destination: <code>${esc(report.productionUrl)}</code>. This does not change the primary local Hub destination or enable mirroring.</p>
<p>Source-transfer state: ${esc(report.sourceTransferState)}. A Git pin and checksums identify source bytes; they are not release signatures.</p>
<p>Verified clone URL: <code>${esc(report.repositoryUrl)}.git</code>. Do not clone over an occupied fresh checkout.</p>
<p>After the fresh checkout is independently confirmed clean and at this exact commit, this command performs source inspection only:</p>
<pre>node "$HOME/GuardianPosseHub-fresh/scripts/offline/build-isolated-mac-hub.cjs" --plan --source "$HOME/GuardianPosseHub-fresh" --expected-commit ${esc(report.reviewCommit)}</pre>
<p>The plan does not fetch source, install dependencies, compile, start services or update the Mac. A different source pin is a stop.</p>
<table><thead><tr><th>Reviewed source path</th><th>SHA-256</th></tr></thead><tbody>${report.files.map(f => `<tr><td>${esc(f.path)}</td><td><code>${esc(f.sha256)}</code></td></tr>`).join("")}</tbody></table></section>
<section><h2>Evidence dimensions</h2><table><tr><th>Dimension</th><th>Native production status</th></tr>
<tr><td>Primary local receiver and optional mirror acceptance</td><td>NOT_VERIFIED</td></tr>
<tr><td>Fresh repeated exact-byte restoration</td><td>NOT_VERIFIED_ON_MAC</td></tr>
<tr><td>Codeword reduction</td><td>NOT_A_NET_BANDWIDTH_MEASUREMENT</td></tr>
<tr><td>Net application-payload savings</td><td>Measure full serialized payload; expansion remains negative</td></tr>
<tr><td>Net attributable bandwidth savings</td><td>UNMEASURED</td></tr>
<tr><td>Independent VeriGate acceptance</td><td>NOT_ESTABLISHED</td></tr></table>
<p>Software validation: ${esc(report.softwareValidation)}. Curated review-tree API/UI compatibility: ${esc(report.curatedCompatibility)}.</p>
<p>No caller-supplied READY flags can change the native production statuses in this source report.</p></section>
<section><h2>Controlled procedure and stop conditions</h2><pre>${esc(runbook)}</pre></section></html>`;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [metadata, destination] = process.argv.slice(2);
  if (!metadata || !destination) throw Error("Usage: render-mac-nucleus-update-report.mjs METADATA_JSON NEW_REPORT_HTML");
  const runbook = fs.readFileSync(new URL("./mac-nucleus-controlled-update.md", import.meta.url), "utf8");
  fs.writeFileSync(destination, render(JSON.parse(fs.readFileSync(metadata, "utf8")), runbook), { flag: "wx", mode: 0o600 });
}
