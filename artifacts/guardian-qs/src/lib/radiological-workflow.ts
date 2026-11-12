import type { RadiologicalDemoRun, RadiologicalDemoTrust } from "@workspace/api-client-react";
import offlineVerifier from "./radiological-offline-verifier.mjs?raw";

type SurveyRow = { recordId: string; id: string; values: Record<string, number> };
export interface RadiologicalPayload {
  schema: string; runId: string; createdAt: string; mode: string; durationMs: number;
  source: { reference: SurveyRow[]; survey: SurveyRow[]; rocs: { id: string; label: string }[];
    provenance: { source: string; workbook: string; workbookSha256: string; units: string; qualifications: string[] } };
  sourceHash: string;
  statistics: { id: string; basis: { label: string; source: string; units: string; qualification: string };
    levels: Record<string, number>; referenceRankSum: number; surveyRankSum: number; criticalRankSum: number;
    pValue: number; screeningNullRejected: boolean; rankSumCheck: number; method: string; referenceAgreement: boolean }[];
  qa: { rows: number; validRows: number; flaggedRows: number; findings: { rowId: string; codes: string[] }[];
    sourceRows: { rowId: string; recordId: string; value: string; unit: string; qualifier: string }[] };
  access: { caseId: string; decision: string; fixtureReads: number; sourceHash: string | null }[];
  ai: { provider: string; model: string; responseId: string; createdAt: string; summary: string;
    findings: { sourceRecordIds: string[]; observation: string; reviewAction: string }[]; inputHash: string; outputHash: string };
  review: { status: string; releaseAuthorized: boolean }; limits: string[];
}
export interface RadiologicalVerification {
  ok: boolean; checks: { label: string; ok: boolean }[]; payload: RadiologicalPayload | null; error?: string;
}
export function canonicalRadiological(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalRadiological).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalRadiological(record[key])}`).join(",")}}`;
}
const bytes = (base64: string) => Uint8Array.from(atob(base64), char => char.charCodeAt(0));
const hash = async (value: string | Uint8Array<ArrayBuffer>) => {
  const digest = await crypto.subtle.digest("SHA-256", typeof value === "string" ? new TextEncoder().encode(value) : value);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
};
export async function verifyRadiologicalRun(run: RadiologicalDemoRun, trust: RadiologicalDemoTrust): Promise<RadiologicalVerification> {
  const checks: RadiologicalVerification["checks"] = [];
  const check = (label: string, ok: boolean) => { checks.push({ label, ok }); if (!ok) throw Error(label); };
  try {
    check("Bounded evidence packet", typeof run.payloadJson === "string" && run.payloadJson.length <= 200000);
    check("Separate verification key matches", trust.keyFingerprint === run.keyFingerprint &&
      trust.publicKeySpkiBase64 === run.publicKeySpkiBase64 && await hash(bytes(trust.publicKeySpkiBase64)) === trust.keyFingerprint);
    check("Payload SHA-256", await hash(run.payloadJson) === run.payloadHash);
    const key = await crypto.subtle.importKey("spki", bytes(trust.publicKeySpkiBase64), { name: "Ed25519" }, false, ["verify"]);
    check("Ed25519 demonstration signature", await crypto.subtle.verify("Ed25519", key, bytes(run.signatureBase64),
      new TextEncoder().encode("gp.radiological-demo.run.v1\n" + run.payloadJson)));
    const p: RadiologicalPayload = JSON.parse(run.payloadJson);
    check("Canonical reference workflow identity", canonicalRadiological(p) === run.payloadJson &&
      p.schema === "gp.radiological-demo.run.v1" && p.mode === "demo-reference" && p.runId === run.runId);
    check("Source data integrity", await hash(canonicalRadiological(p.source)) === p.sourceHash);
    check("Human review remains pending", p.review.status === "PENDING_HUMAN_REVIEW" && p.review.releaseAuthorized === false);
    check("AI input binding", await hash(canonicalRadiological({
      sourceHash: p.sourceHash, source: p.source, statistics: p.statistics, qa: p.qa, access: p.access,
    })) === p.ai.inputHash);
    check("Recorded AI output binding", await hash(canonicalRadiological({ summary: p.ai.summary, findings: p.ai.findings })) === p.ai.outputHash);
    const ids = new Set([...p.source.reference, ...p.source.survey].map(row => row.recordId));
    check("Every AI finding cites source rows", Boolean(p.ai.responseId) && p.ai.findings.length >= 2 &&
      p.ai.findings.every(f => f.sourceRecordIds.length > 0 && f.sourceRecordIds.every(id => ids.has(id))));
    check("Reference fixture dimensions", p.source.reference.length === 21 && p.source.survey.length === 11 && p.source.rocs.length === 11);
    check("Both independent rank benchmarks", p.statistics.length === 2 && p.statistics.every(test => {
      const transform = (row: SurveyRow) => Object.entries(test.levels).reduce((sum, [id, dcgl]) => sum + row.values[id] / dcgl, 0);
      const ordered = [...p.source.reference.map(row => ({ r: true, v: transform(row) + 1 })),
        ...p.source.survey.map(row => ({ r: false, v: transform(row) }))].sort((a, b) => a.v - b.v);
      let wr = 0, ws = 0, ties = 0;
      for (let i = 0; i < ordered.length;) {
        let j = i + 1;
        while (j < ordered.length && ordered[j].v === ordered[i].v) j++;
        ties += (j - i) ** 3 - (j - i);
        for (let k = i; k < j; k++) { if (ordered[k].r) wr += (i + 1 + j) / 2; else ws += (i + 1 + j) / 2; }
        i = j;
      }
      const sigma = Math.sqrt(21 * 11 / 12 * (33 - ties / (32 * 31)));
      const critical = 346.5 + 1.645 * sigma, z = (wr - 346.5) / sigma, step = Math.abs(z) / 4096;
      let area = 0;
      for (let i = 0; i < 4096; i++) area += Math.exp(-(((i + 0.5) * step) ** 2) / 2) * step / Math.sqrt(2 * Math.PI);
      return wr === test.referenceRankSum && ws === test.surveyRankSum && wr + ws === 528 &&
        test.rankSumCheck === 528 && Math.abs(critical - test.criticalRankSum) < 1e-8 &&
        Math.abs((z >= 0 ? 0.5 - area : 0.5 + area) - test.pValue) < 1e-6 &&
        test.screeningNullRejected === (sigma > 0 && wr > critical) && test.referenceAgreement;
    }));
    const seen = new Set<string>();
    const qaFindings = p.qa.sourceRows.map(row => {
      const codes: string[] = [];
      if (seen.has(row.recordId)) codes.push("DUPLICATE_RECORD_ID");
      seen.add(row.recordId);
      if (!row.unit) codes.push("MISSING_UNIT");
      else if (row.unit !== "pCi/g") codes.push("UNSUPPORTED_UNIT");
      if (row.qualifier === "ND") codes.push("NONDETECT_REQUIRES_DISPOSITION");
      else if (!row.value.trim()) codes.push("MISSING_VALUE");
      else if (!Number.isFinite(Number(row.value))) codes.push("INVALID_NUMERIC");
      return { rowId: row.rowId, codes };
    });
    check("Synthetic QA exceptions independently reproduced", p.qa.rows === 8 && p.qa.sourceRows.length === 8 &&
      p.qa.validRows === 2 && p.qa.flaggedRows === 6 && qaFindings.filter(row => row.codes.length).length === 6 &&
      canonicalRadiological(qaFindings) === canonicalRadiological(p.qa.findings));
    check("Allowed / denied / expired fixture retrievals", p.access.length === 3 && p.access.every((row, i) =>
      row.caseId === ["allowed", "denied", "expired"][i] && row.decision === row.caseId &&
      row.fixtureReads === (i === 0 ? 1 : 0) && row.sourceHash === (i === 0 ? p.sourceHash : null)));
    return { ok: true, checks, payload: p };
  } catch (e) { return { ok: false, checks, payload: null, error: e instanceof Error ? e.message : "Verification unavailable" }; }
}

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function downloadRadiologicalJson(run: RadiologicalDemoRun, trust: RadiologicalDemoTrust) {
  download("radiological-evidence.json", JSON.stringify({ run, trust, note: "Pin the key fingerprint through a separate trusted channel; this JSON cannot bootstrap its own trust." }, null, 2), "application/json");
}
export function downloadRadiologicalCsv(p: RadiologicalPayload) {
  const csv = [
    ["group", "record_id", "location", "declared_unit", ...p.source.rocs.map(roc => roc.id)].join(","),
    ...(["reference", "survey"] as const).flatMap(group => p.source[group].map(row =>
      [group, row.recordId, row.id, "pCi/g", ...p.source.rocs.map(roc => row.values[roc.id])].join(","))),
  ].join("\n") + "\n";
  download("radiological-reference-data.csv", csv, "text/csv");
}
export function downloadRadiologicalVerifier() { download("verify-radiological.mjs", offlineVerifier, "text/javascript"); }
const esc = (value: unknown) => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const base64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), b => String.fromCharCode(b)).join(""));
export async function downloadRadiologicalEvidence(run: RadiologicalDemoRun, trust: RadiologicalDemoTrust, _verification?: RadiologicalVerification) {
  const verified = await verifyRadiologicalRun(run, trust);
  if (!verified.ok || !verified.payload) throw Error("Evidence export refused: verification failed.");
  const p = verified.payload;
  const envelope = JSON.stringify({ run, trust, note: "Use an independently obtained fingerprint, not the embedded trust fields alone." }, null, 2);
  download("radiological-review-package.html", `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Radiological Survey — Review Evidence</title>
<style>body{font:16px/1.6 system-ui;background:#112730;color:#e8f0f1;margin:0}main{max-width:1050px;margin:auto;padding:40px 24px}h1{line-height:1.15;font-size:38px}h2{margin-top:32px;color:#dac58c}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #52656a;padding:8px;text-align:left;vertical-align:top}a{color:#bcebd6}code{overflow-wrap:anywhere}section{padding:20px;border:1px solid #52656a;margin:20px 0}small{color:#c9d2d2}@media print{body{background:white;color:black}a,h2{color:black}main{padding:0}section{break-inside:avoid}}</style><main>
<small>GUARDIAN POSSE · DEMONSTRATION REFERENCE WORKFLOW</small><h1>Radiological survey review evidence</h1>
<p><strong>PENDING HUMAN REVIEW — NOT A RELEASE DECISION.</strong> This demo report is a review-ready evidence package, not an accepted site survey, calibration certificate or regulatory approval.</p>
<p>Run ${esc(p.runId)} · ${esc(p.createdAt)} · recorded AI review ${esc(p.ai.createdAt)}</p>
<section><h2>Offline evidence included</h2><p><a download="radiological-evidence.json" href="data:application/json;base64,${base64(envelope)}">Save signed JSON evidence</a> · <a download="verify-radiological.mjs" href="data:text/javascript;base64,${base64(offlineVerifier)}">Save standalone verifier</a></p>
<p>Node 18+, no packages or network: <code>node verify-radiological.mjs radiological-evidence.json &lt;independently-obtained-key-fingerprint&gt;</code></p>
<p>Displayed demonstration fingerprint: <code>${esc(trust.keyFingerprint)}</code>. Obtain or confirm this through a separate trusted channel. The embedded packet cannot establish its own signer identity. This key is process-scoped and is not a production authority.</p></section>
<h2>Source and custody</h2><p>${esc(p.source.provenance.source)}. ${esc(p.source.provenance.units)}.</p><p>Original workbook SHA-256: <code>${esc(p.source.provenance.workbookSha256)}</code><br>Signed snapshot SHA-256: <code>${esc(p.sourceHash)}</code></p>
<h2>Recorded AI-assisted review</h2><p>${esc(p.ai.summary)}</p><p>${esc(p.ai.provider)} · ${esc(p.ai.model)} · response ${esc(p.ai.responseId)}</p>
${p.ai.findings.map(f => `<section><strong>${esc(f.sourceRecordIds.join(", "))}</strong><p>${esc(f.observation)}</p><p>Review action: ${esc(f.reviewAction)}</p></section>`).join("")}
<h2>Independent screening arithmetic</h2><table><tr><th>Basis</th><th>Reference / survey rank sum</th><th>Critical</th><th>Approximate p</th></tr>${p.statistics.map(t => `<tr><td>${esc(t.basis.label)}<br>${esc(t.basis.qualification)}<br>${esc(t.method)}</td><td>${t.referenceRankSum} / ${t.surveyRankSum}</td><td>${t.criticalRankSum}</td><td>${t.pValue}</td></tr>`).join("")}</table>
<h2>Synthetic QA challenge</h2><p>${p.qa.rows} generated rows; ${p.qa.validRows} valid parsing cases; ${p.qa.flaggedRows} flagged rows. These are separate from the uploaded reference values.</p><table>${p.qa.findings.map(f => `<tr><td>${esc(f.rowId)}</td><td>${esc(f.codes.join(", ") || "Valid parsing case")}</td></tr>`).join("")}</table>
<h2>Fixture access cases</h2><table>${p.access.map(a => `<tr><td>${esc(a.caseId)}</td><td>${esc(a.decision)}</td><td>${a.fixtureReads} fixture retrievals</td></tr>`).join("")}</table>
<h2>Verification checks</h2><ul>${verified.checks.map(c => `<li>${esc(c.label)}: ${c.ok ? "verified" : "not verified"}</li>`).join("")}</ul>
<h2>Original reference observations</h2><table><tr><th>Source record</th><th>Location</th><th>Values (declared pCi/g)</th></tr>${[...p.source.reference, ...p.source.survey].map(row => `<tr><td>${esc(row.recordId)}</td><td>${esc(row.id)}</td><td>${esc(p.source.rocs.map(roc => `${roc.label}: ${row.values[roc.id]}`).join("; "))}</td></tr>`).join("")}</table>
<h2>Scope and unresolved evidence</h2><ul>${p.limits.map(limit => `<li>${esc(limit)}</li>`).join("")}</ul><p>Approval: ${esc(p.review.status)}. Release authorized: NO.</p></main></html>`, "text/html");
}
