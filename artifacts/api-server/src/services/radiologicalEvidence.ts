import { randomUUID } from "node:crypto";
import { db, pool, auditLogsTable, radiologicalEvidenceRunsTable } from "@workspace/db";
import type { RadiologicalDemoInput, RadiologicalEvidenceRun, RadiologicalEvidenceStep } from "@workspace/api-zod";
import { recordAuditEventInTransaction } from "./auditTrailReceipt.js";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity.js";
import { auditOwnerScope } from "./auditEvidenceSources.js";
import { signAuditRecord, GENESIS_PREV_MAC } from "../lib/audit-integrity.js";
import { AuditArchiveError } from "./auditEvidenceFileStore.js";

const limitations = [
  "SYNTHETIC DEMONSTRATION: illustrative radiological surface-count calculation; not instrument or site evidence.",
  "Efficiency and sampled area are demonstration assumptions, not verified calibration, geometry or recovery factors.",
  "No MDA, uncertainty, isotope identification, approved limit comparison, compliance determination or release authorization is performed.",
  "SHA-256 linkage and retained-source matching are not signatures, independent timestamps, WORM storage or external head anchors.",
  "Negative net estimates are preserved, not silently clipped; they are not a physical negative activity or a detection decision.",
];
const hash = (value: unknown) => evidenceSha256(canonicalEvidenceJson(value));
const owner = (email: string) => {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 320) throw new AuditArchiveError(401, "Verified account required.");
  return normalized;
};
export function calculateRadiologicalDemo(i: RadiologicalDemoInput): RadiologicalEvidenceRun["output"] {
  const grossCpm = i.grossCounts / i.sampleMinutes, backgroundCpm = i.backgroundCounts / i.backgroundMinutes;
  const netCpm = grossCpm - backgroundCpm, activityDpm = netCpm / i.efficiency;
  return { grossCpm, backgroundCpm, netCpm, activityDpm, activityBq: activityDpm / 60, normalizedDpm100cm2: activityDpm * 100 / i.areaCm2 };
}
type StoredRun = Omit<RadiologicalEvidenceRun, "verification">;
const preimage = (r: Pick<StoredRun, "id">, scope: string, step: Omit<RadiologicalEvidenceStep, "hash" | "auditEventId" | "receiptId" | "receiptSerial">) =>
  ({ runId: r.id, ownerScope: scope, ...step });
const digestFor = (email: string, run: Omit<StoredRun, "digest">) => hash({ ownerScope: auditOwnerScope(email), ...run });

export async function createRadiologicalEvidenceRun(email: string, input: RadiologicalDemoInput): Promise<RadiologicalEvidenceRun> {
  const normalized = owner(email), id = randomUUID(), createdAt = new Date().toISOString();
  await ensureAuditEvidenceSchema();
  const output = calculateRadiologicalDemo(input);
  const events = [
    { eventType: "radiological_demo_inputs", summary: "Synthetic count inputs retained; no customer or instrument data used", details: { ...input, synthetic: true } },
    { eventType: "radiological_demo_rates", summary: "Gross and background counts normalized by their own count durations", details: { grossCpm: output.grossCpm, backgroundCpm: output.backgroundCpm, formula: "counts / count duration (minutes)" } },
    { eventType: "radiological_demo_net", summary: "Background-subtracted net count rate calculated", details: { netCpm: output.netCpm, formula: "grossCpm - backgroundCpm", negativeNet: output.netCpm < 0 } },
    { eventType: "radiological_demo_activity", summary: "Illustrative efficiency and area corrections calculated", details: { ...output, formula: "dpm = netCpm / efficiency; Bq = dpm / 60; dpm/100cm² = dpm × 100 / areaCm²" } },
    { eventType: "radiological_demo_review", summary: "Result retained for human engineering review; not release authorization", details: { synthetic: true, reviewRequired: true, releaseAuthorized: false, calibrationVerified: false } },
  ];
  await db.transaction(async tx => {
    const steps: RadiologicalEvidenceStep[] = [];
    let previousHash = "0".repeat(64), prevMac = GENESIS_PREV_MAC;
    for (const [index, event] of events.entries()) {
      const base = { sequence: index + 1, ...event, recordedAt: new Date().toISOString(), previousHash };
      const stepHash = hash(preimage({ id }, auditOwnerScope(normalized), base));
      const metadata = { demonstration: true, runId: id, sequence: base.sequence, stepHash,
        details: base.details, chain: { stream: `radiological-demo:${id}`, schemaVersion: 1 } };
      const record = { eventType: event.eventType, userEmail: normalized, ipAddress: null,
        method: "POST", path: "/api/audit-evidence/radiological-demo", statusCode: 201, metadata };
      const integrity = await signAuditRecord(record, undefined, { prevMac });
      const [audit] = await tx.insert(auditLogsTable).values({ ...record, latencyMs: 0, metadata: { ...metadata, integrity } }).returning({ id: auditLogsTable.id });
      if (!audit) throw new Error("Audit event was not retained");
      const receipt = await recordAuditEventInTransaction(tx, { eventType: "data_access", actor: normalized,
        resourceId: id, actionSummaryHash: stepHash, outcome: "success" });
      if (!receipt) throw new Error("Receipt was not retained");
      steps.push({ ...base, hash: stepHash, auditEventId: audit.id, receiptId: receipt.id, receiptSerial: receipt.aurSerial });
      previousHash = stepHash; prevMac = integrity.mac ?? GENESIS_PREV_MAC;
    }
    const base = { id, createdAt, demonstration: true as const, input, output, steps, limitations };
    const digest = digestFor(normalized, base);
    await tx.insert(radiologicalEvidenceRunsTable).values({ id, ownerEmail: normalized, digest, run: { ...base, digest }, createdAt: new Date(createdAt) });
  });
  return readRadiologicalEvidenceRun(normalized, id);
}

export async function readRadiologicalEvidenceRun(email: string, id: string): Promise<RadiologicalEvidenceRun> {
  const normalized = owner(email);
  await ensureAuditEvidenceSchema();
  const result = await pool.query("SELECT run,digest FROM gp_radiological_evidence_runs WHERE id=$1 AND owner_email=$2", [id, normalized]);
  if (!result.rows[0]) throw new AuditArchiveError(404, "Demonstration run not found.");
  const run = result.rows[0].run as StoredRun;
  const { digest, ...base } = run;
  let valid = run.id === id && digestFor(normalized, base) === digest && digest === result.rows[0].digest
    && run.demonstration === true && hash(calculateRadiologicalDemo(run.input)) === hash(run.output) && run.steps.length === 5;
  const audit = await pool.query("SELECT id,event_type,user_email,method,path,status_code,metadata FROM qs_audit_logs WHERE id=ANY($1::integer[]) AND lower(user_email)=$2", [run.steps.map(s => s.auditEventId), normalized]);
  const receipts = await pool.query("SELECT id,aur_serial,resource_id,action_summary_hash,outcome FROM audit_trail_receipts WHERE id=ANY($1::integer[]) AND lower(actor)=$2", [run.steps.map(s => s.receiptId), normalized]);
  let previousHash = "0".repeat(64), count = 0;
  for (const [index, step] of run.steps.entries()) {
    const { hash: stepHash, auditEventId, receiptId, receiptSerial, ...stepBase } = step;
    const a = audit.rows.find(r => r.id === auditEventId), r = receipts.rows.find(r => r.id === receiptId);
    const matches = step.sequence === index + 1 && step.previousHash === previousHash
      && hash(preimage(run, auditOwnerScope(normalized), stepBase)) === stepHash
      && a?.event_type === step.eventType && a?.metadata?.runId === id && a?.metadata?.stepHash === stepHash
      && a?.metadata?.sequence === step.sequence && hash(a?.metadata?.details) === hash(step.details)
      && a?.method === "POST" && a?.status_code === 201 && a?.path === "/api/audit-evidence/radiological-demo"
      && r?.aur_serial === receiptSerial && r?.resource_id === id && r?.action_summary_hash === stepHash && r?.outcome === "success";
    if (matches) count++; else valid = false;
    previousHash = stepHash;
  }
  return { ...run, verification: { valid: valid && count === 5 && audit.rows.length === 5 && receipts.rows.length === 5,
    count, signatureVerified: false,
    scope: "Five retained calculation steps, full run digest and exact owner-bound audit/AUR references checked against PostgreSQL. SHA-256 integrity only, not independent authenticity, time synchronization or a complete global AUR HMAC-chain check." } };
}
export async function listRadiologicalEvidenceRuns(email: string) {
  const normalized = owner(email);
  await ensureAuditEvidenceSchema();
  const result = await pool.query("SELECT id FROM gp_radiological_evidence_runs WHERE owner_email=$1 ORDER BY created_at DESC,id DESC LIMIT 20", [normalized]);
  return { runs: await Promise.all(result.rows.map(r => readRadiologicalEvidenceRun(normalized, r.id))) };
}
