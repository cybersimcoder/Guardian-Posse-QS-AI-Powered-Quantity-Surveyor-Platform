#!/usr/bin/env node
/**
 * Offline Governor receipt verifier.  Exit 0 = valid, 1 = chain/hash failure,
 * 2 = malformed export. This verifies only the self-contained hash chain; it
 * does not provide signatures, nonrepudiation, certification, or anchoring.
 */
import fs from "node:fs";
import crypto from "node:crypto";

function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
}
const file = process.argv.slice(2).find((arg) => arg !== "--");
if (!file) process.exit(2);
let doc;
try { doc = JSON.parse(fs.readFileSync(file, "utf8")); } catch { process.exit(2); }
if (!doc || doc.exportFormat !== "guardian-governor-v1" || !Number.isInteger(doc.projectId) ||
    !Array.isArray(doc.receipts)) process.exit(2);
const hex = /^[a-f0-9]{64}$/;
for (const key of ["agents", "tools", "policies", "proposals", "approvals"]) {
  if (!Array.isArray(doc[key])) process.exit(2);
  for (const row of doc[key]) if (row?.projectId !== doc.projectId) process.exit(1);
}
const proposals = new Map();
for (const p of doc.proposals) {
  if (!p || !["pending","executing","executed","denied","expired","invalidated","failed","unknown"].includes(p.state) ||
      typeof p.payloadHash !== "string" || !hex.test(p.payloadHash) ||
      crypto.createHash("sha256").update(canonical(p.payload)).digest("hex") !== p.payloadHash) process.exit(1);
  proposals.set(p.proposalId, p);
}
for (const a of doc.approvals) {
  const p = proposals.get(a.proposalId);
  if (!p || a.agentId !== p.agentId || a.toolId !== p.toolId || a.action !== p.action ||
      a.payloadHash !== p.payloadHash || a.policyVersion !== p.policyVersion || a.policyDigest !== p.policyDigest) process.exit(1);
}
let prior = "0".repeat(64);
for (let i = 0; i < doc.receipts.length; i++) {
  const r = doc.receipts[i];
  if (!r || typeof r !== "object" || r.projectId !== doc.projectId || r.sequence !== i + 1 ||
      r.predecessorHash !== prior || !hex.test(r.receiptHash) || !hex.test(r.predecessorHash) ||
      typeof r.eventType !== "string" || !r.eventType || typeof r.outcome !== "string" || !r.outcome ||
      typeof r.actor !== "string" || !r.actor) process.exit(1);
  const preimage = {
    projectId: r.projectId, sequence: r.sequence, eventType: r.eventType,
    outcome: r.outcome, proposalId: r.proposalId ?? null, agentId: r.agentId ?? null,
    toolId: r.toolId ?? null, action: r.action ?? null, payloadHash: r.payloadHash ?? null,
    policyVersion: r.policyVersion ?? null, policyDigest: r.policyDigest ?? null,
    actor: r.actor, detail: r.detail, predecessorHash: r.predecessorHash,
  };
  const hash = crypto.createHash("sha256").update(canonical(preimage)).digest("hex");
  if (hash !== r.receiptHash) process.exit(1);
  prior = r.receiptHash;
}
if (!hex.test(doc.chainHead) || doc.chainHead !== prior) process.exit(1);
const receipts = new Map();
for (const r of doc.receipts) {
  if (receipts.has(r.id)) process.exit(1);
  receipts.set(r.id, r);
}
for (const p of doc.proposals) if (["executed", "failed", "unknown"].includes(p.state)) {
  const r = receipts.get(p.executionReceiptId);
  if (!r || p.executionReceiptHash !== r.receiptHash || r.projectId !== p.projectId ||
      r.proposalId !== p.proposalId || r.agentId !== p.agentId || r.toolId !== p.toolId ||
      r.action !== p.action || r.payloadHash !== p.payloadHash || r.policyVersion !== p.policyVersion ||
      r.policyDigest !== p.policyDigest || r.outcome !== p.state ||
      r.eventType !== (p.state === "unknown" ? "execution.recovery" : "execution")) process.exit(1);
  if (p.state === "executed" && (!Object.prototype.hasOwnProperty.call(p, "resultJson") ||
      !r.detail || !Object.prototype.hasOwnProperty.call(r.detail, "result") ||
      canonical(p.resultJson) !== canonical(r.detail.result))) process.exit(1);
  if (p.state === "unknown" && (r.detail?.reasonCode !== "stale_execution_unresolved" ||
      r.detail.automaticRetry !== false || typeof p.leaseId !== "string" || !p.leaseId ||
      r.detail.leaseId !== p.leaseId || typeof p.executingAt !== "string" ||
      !Number.isFinite(Date.parse(p.executingAt)) || r.detail.executingAt !== p.executingAt)) process.exit(1);
}
process.exit(0);