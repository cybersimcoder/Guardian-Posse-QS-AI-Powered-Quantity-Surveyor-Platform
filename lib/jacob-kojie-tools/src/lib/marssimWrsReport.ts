import type { MarssimLocation, MarssimRoc, MultiRocMarssimResult } from "./marssimWrs";

export interface MarssimWrsReportMetadata {
  facility: string;
  surveyUnit: string;
  preparedBy: string;
  reviewedBy: string;
  reportDate: string;
}

export interface MarssimWrsReportInput {
  metadata: MarssimWrsReportMetadata;
  datasetLabel: string;
  datasetProvenance: string;
  dcglBasis: string;
  dcglQualification: string;
  units: string;
  radionuclides: MarssimRoc[];
  reference: MarssimLocation[];
  survey: MarssimLocation[];
  result: MultiRocMarssimResult;
}

const esc = (value: unknown) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

const fmt = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toPrecision(8).replace(/0+$/, "").replace(/\.$/, "");

export function buildMarssimWrsReportHtml(input: MarssimWrsReportInput): string {
  const { result } = input;
  const verdict = result.wrs.rejectNull
    ? "REJECT H₀ — WRS STATISTICAL CRITERION MET"
    : "DO NOT REJECT H₀ — WRS STATISTICAL CRITERION NOT MET";
  const verdictClass = result.wrs.rejectNull ? "pass" : "fail";
  const measurementRows = ([
    ...input.reference.map((location, index) => ({ type: "R" as const, location, t: result.referenceT[index] })),
    ...input.survey.map((location, index) => ({ type: "S" as const, location, t: result.surveyT[index] })),
  ]).flatMap(({ type, location, t }) => {
    return input.radionuclides.map((roc, index) => `<tr>
      <td>${type === "R" ? "Reference" : "Survey"}</td>
      <td>${esc(location.id)}</td>
      <td>${esc(roc.label)}</td>
      <td class="num">${fmt(location.values[roc.id])}</td>
      <td class="num">${fmt(roc.dcgl)}</td>
      <td class="num">${fmt(t?.fractions[roc.id] ?? NaN)}</td>
      ${index === 0 ? `<td class="num" rowspan="${input.radionuclides.length}">${fmt(t?.value ?? NaN)}</td>` : ""}
    </tr>`);
  }).join("");
  const tRows = [
    ...result.referenceT.map((row) => ({ source: "Reference", ...row, ranked: row.value + 1 })),
    ...result.surveyT.map((row) => ({ source: "Survey", ...row, ranked: row.value })),
  ].map((row) => `<tr><td>${row.source}</td><td>${esc(row.id)}</td><td class="num">${fmt(row.value)}</td><td class="num">${fmt(row.ranked)}</td></tr>`).join("");
  const rankRows = result.wrs.ranked.map((row) =>
    `<tr><td class="num">${fmt(row.rank)}</td><td>${row.type === "R" ? "Adjusted reference" : "Survey"}</td><td>${esc(row.id)}</td><td class="num">${fmt(row.value)}</td></tr>`,
  ).join("");
  const dcglRows = input.radionuclides.map((roc) =>
    `<tr><td>${esc(roc.label)}</td><td class="num">${fmt(roc.dcgl)}</td><td>${esc(input.units)}</td></tr>`,
  ).join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>MARSSIM Multi-RoC WRS Audit Report — ${esc(input.metadata.surveyUnit || "Survey Unit")}</title>
<style>
*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111;margin:0;font-size:9pt}.page{max-width:8.5in;margin:auto;padding:.55in}
h1{font-size:16pt;margin:0 0 4px}h2{font-size:11pt;border-bottom:1.5px solid #222;padding-bottom:4px;margin:20px 0 8px}
p{line-height:1.45}.meta{display:grid;grid-template-columns:1fr 1fr;border:1px solid #999;margin:14px 0}.meta div{padding:6px 9px;border-bottom:1px solid #ddd}.label{font-size:7.5pt;color:#555;text-transform:uppercase;display:block}
.notice{border:1px solid #d97706;background:#fffbeb;padding:9px;margin:12px 0}.verdict{border:3px solid #555;padding:12px;text-align:center;font-size:13pt;font-weight:bold}.pass{border-color:#15803d;color:#15803d}.fail{border-color:#b91c1c;color:#b91c1c}
table{width:100%;border-collapse:collapse;margin:8px 0 14px}th{background:#1e293b;color:white;text-align:left;padding:5px}td{border-bottom:1px solid #ddd;padding:4px 5px;vertical-align:top}.num{font-family:monospace;text-align:right}
.break{break-before:page}.footer{margin-top:20px;border-top:1px solid #aaa;padding-top:6px;font-size:7.5pt;color:#555}
@media print{.page{padding:.35in}.no-print{display:none}thead{display:table-header-group}tr{break-inside:avoid}}
</style></head><body><div class="page">
<h1>MARSSIM Multi-Radionuclide WRS Audit Report</h1>
<p>Location-level unity-rule method · NUREG-1575 Revision 2 · α = 0.05</p>
<div class="meta">
<div><span class="label">Facility / Site</span>${esc(input.metadata.facility || "—")}</div>
<div><span class="label">Survey Unit</span>${esc(input.metadata.surveyUnit || "—")}</div>
<div><span class="label">Prepared By</span>${esc(input.metadata.preparedBy || "—")}</div>
<div><span class="label">Reviewed By</span>${esc(input.metadata.reviewedBy || "—")}</div>
<div><span class="label">Report Date</span>${esc(input.metadata.reportDate)}</div>
<div><span class="label">Reference Dataset</span>${esc(input.datasetLabel)}</div>
</div>
<div class="notice"><strong>Basis limitation:</strong> ${esc(input.dcglQualification)} This statistical report supports qualified review; it is not release authorization.</div>
<div class="verdict ${verdictClass}">${verdict}</div>
<h2>1. Decision audit</h2>
<table><tbody>
<tr><td>Observed W<sub>r</sub></td><td class="num">${fmt(result.wrs.W_r)}</td></tr>
<tr><td>Observed W<sub>s</sub></td><td class="num">${fmt(result.wrs.W_s)}</td></tr>
<tr><td>W<sub>crit</sub></td><td class="num">${fmt(result.wrs.W_critical)}</td></tr>
<tr><td>Decision rule</td><td>Reject H₀ only when W<sub>r</sub> &gt; W<sub>crit</sub></td></tr>
<tr><td>Critical-value source</td><td>${esc(result.wrs.criticalSource)}</td></tr>
<tr><td>Rank-sum consistency</td><td class="num">${fmt(result.wrs.rankSumCheck)} (expected ${fmt(result.wrs.expectedRankSum)})</td></tr>
<tr><td>Tie groups</td><td>${result.wrs.tieGroupSizes.length ? result.wrs.tieGroupSizes.join(", ") : "None"}</td></tr>
</tbody></table>
<h2>2. DCGL basis</h2>
<p><strong>${esc(input.dcglBasis)}</strong></p>
<table><thead><tr><th>RoC</th><th>DCGL</th><th>Unit</th></tr></thead><tbody>${dcglRows}</tbody></table>
<h2>3. Reference provenance</h2>
<p>${esc(input.datasetProvenance)}</p>
<h2>4. Location T values</h2>
<table><thead><tr><th>Source</th><th>Location</th><th>Raw T</th><th>Ranked value</th></tr></thead><tbody>${tRows}</tbody></table>
<h2>5. Combined midranks</h2>
<table><thead><tr><th>Rank</th><th>Source</th><th>Location</th><th>Value</th></tr></thead><tbody>${rankRows}</tbody></table>
<h2 class="break">6. Raw measurements and unity fractions</h2>
<table><thead><tr><th>Source</th><th>Location</th><th>RoC</th><th>Concentration</th><th>DCGL</th><th>C/DCGL</th><th>T</th></tr></thead><tbody>${measurementRows}</tbody></table>
<div class="footer">Generated by Kojie Tools. Negative and zero analytical results are retained. Reference T values receive +1.0 only for the ranked comparison.</div>
<script>window.onload=()=>window.print()</script>
</div></body></html>`;
}