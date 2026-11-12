/**
 * Node 18+; no packages or network.
 * node verify-radiological.mjs evidence.json <independently-obtained-key-fingerprint>
 * Never accept a fingerprint supplied solely by the evidence itself.
 */
import { readFileSync } from "node:fs";
import { createHash, createPublicKey, verify } from "node:crypto";
const canonical = value => value === null || typeof value !== "object" ? JSON.stringify(value)
  : Array.isArray(value) ? `[${value.map(canonical).join(",")}]`
  : `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
const hash = value => createHash("sha256").update(value).digest("hex");
const assert = (ok, message) => { if (!ok) throw Error(message); };
try {
  const [, , file, fingerprint] = process.argv;
  assert(file && /^[a-f0-9]{64}$/.test(fingerprint ?? ""), "Supply evidence.json and a separately obtained key fingerprint.");
  const bytes = readFileSync(file);
  assert(bytes.length <= 256000, "Evidence exceeds the bounded reference size.");
  const envelope = JSON.parse(bytes), run = envelope.run ?? envelope;
  const der = Buffer.from(run.publicKeySpkiBase64, "base64");
  assert(hash(der) === fingerprint && run.keyFingerprint === fingerprint, "Pinned key mismatch.");
  assert(typeof run.payloadJson === "string" && hash(run.payloadJson) === run.payloadHash, "Payload hash mismatch.");
  assert(verify(null, Buffer.from("gp.radiological-demo.run.v1\n" + run.payloadJson),
    createPublicKey({ key: der, format: "der", type: "spki" }), Buffer.from(run.signatureBase64, "base64")), "Invalid Ed25519 signature.");
  const p = JSON.parse(run.payloadJson);
  assert(canonical(p) === run.payloadJson, "Noncanonical payload.");
  assert(p.schema === "gp.radiological-demo.run.v1" && p.mode === "demo-reference" && p.runId === run.runId, "Wrong workflow identity.");
  assert(p.review.status === "PENDING_HUMAN_REVIEW" && p.review.releaseAuthorized === false, "Approval boundary violated.");
  assert(hash(canonical(p.source)) === p.sourceHash, "Source digest mismatch.");
  const context = { sourceHash: p.sourceHash, source: p.source, statistics: p.statistics, qa: p.qa, access: p.access };
  assert(hash(canonical(context)) === p.ai.inputHash, "AI input binding mismatch.");
  assert(hash(canonical({ summary: p.ai.summary, findings: p.ai.findings })) === p.ai.outputHash, "AI output binding mismatch.");
  const ids = new Set([...p.source.reference, ...p.source.survey].map(row => row.recordId));
  assert(p.ai.responseId && p.ai.findings.length >= 2 && p.ai.findings.every(f => f.sourceRecordIds.length
    && f.sourceRecordIds.every(id => ids.has(id))), "AI source citations missing or invalid.");
  assert(p.source.reference.length === 21 && p.source.survey.length === 11 && p.source.rocs.length === 11, "Reference fixture dimensions changed.");
  for (const test of p.statistics) {
    const transform = row => Object.entries(test.levels).reduce((sum, [id, level]) => sum + row.values[id] / level, 0);
    const values = [...p.source.reference.map(row => ({ r: true, v: transform(row) + 1 })),
      ...p.source.survey.map(row => ({ r: false, v: transform(row) }))].sort((a, b) => a.v - b.v);
    let wr = 0, ws = 0, ties = 0;
    for (let i = 0; i < values.length;) {
      let j = i + 1;
      while (j < values.length && values[j].v === values[i].v) j++;
      ties += (j - i) ** 3 - (j - i);
      for (let k = i; k < j; k++) { if (values[k].r) wr += (i + 1 + j) / 2; else ws += (i + 1 + j) / 2; }
      i = j;
    }
    const sigma = Math.sqrt(21 * 11 / 12 * (33 - ties / (32 * 31)));
    const critical = 21 * 33 / 2 + 1.645 * sigma;
    assert(wr === test.referenceRankSum && ws === test.surveyRankSum && wr + ws === 528, "Rank sum disagreement.");
    assert(Math.abs(critical - test.criticalRankSum) < 1e-8, "Critical boundary disagreement.");
    assert(test.screeningNullRejected === (sigma > 0 && wr > critical), "Screening arithmetic disagreement.");
    // Independent midpoint quadrature of the normal density for the p-value.
    const z = (wr - 21 * 33 / 2) / sigma, step = Math.abs(z) / 10000;
    let area = 0;
    for (let i = 0; i < 10000; i++) area += Math.exp(-(((i + 0.5) * step) ** 2) / 2) * step / Math.sqrt(2 * Math.PI);
    const tail = z >= 0 ? 0.5 - area : 0.5 + area;
    assert(Math.abs(tail - test.pValue) < 1e-6, "Normal-approximation p-value disagreement.");
  }
  assert(p.statistics.length === 2, "Expected both reference bases.");
  assert(p.access.length === 3 && p.access.every((row, i) => row.caseId === ["allowed", "denied", "expired"][i]
    && row.decision === row.caseId && row.fixtureReads === (i === 0 ? 1 : 0)
    && row.sourceHash === (i === 0 ? p.sourceHash : null)), "Fixture access evidence failed.");
  const seen = new Set();
  const expectedQa = p.qa.sourceRows.map(row => {
    const codes = [];
    if (seen.has(row.recordId)) codes.push("DUPLICATE_RECORD_ID");
    seen.add(row.recordId);
    if (!row.unit) codes.push("MISSING_UNIT");
    else if (row.unit !== "pCi/g") codes.push("UNSUPPORTED_UNIT");
    if (row.qualifier === "ND") codes.push("NONDETECT_REQUIRES_DISPOSITION");
    else if (!row.value.trim()) codes.push("MISSING_VALUE");
    else if (!Number.isFinite(Number(row.value))) codes.push("INVALID_NUMERIC");
    return { rowId: row.rowId, codes };
  });
  assert(canonical(expectedQa) === canonical(p.qa.findings) && p.qa.rows === 8 && p.qa.validRows === 2
    && p.qa.flaggedRows === 6 && expectedQa.filter(row => row.codes.length).length === 6, "QA benchmark disagreement.");
  console.log(JSON.stringify({ status: "DEMO_SIGNATURE_AND_ARITHMETIC_VERIFIED", runId: run.runId, keyFingerprint: fingerprint,
    approval: "PENDING_HUMAN_REVIEW", scope: "Pinned demo key only. Not calibration, AI accuracy, site approval, production identity or release authority." }, null, 2));
} catch (error) {
  console.error(`NOT_VERIFIED: ${error.message}`);
  process.exitCode = 1;
}
