/**
 * Hash-only bridge from platform tool usage to governed training candidates.
 * It intentionally cannot accept source bodies and never invokes model training.
 */
import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { requireAdmin, requireAuth, getUserEmail } from "../middleware/security.js";
import {
  SHA256_HEX, approvalReceipt, candidateIdFor, datasetManifest, evidenceHash, domainHash, emitGovernedTrainingEvent,
  type UsageEvidence,
} from "../services/governedTrainingBridge.js";

const router: IRouter = Router();
export const governedTrainingRouter = router;

const Hash = z.string().regex(SHA256_HEX, "Must be a lowercase 64-character SHA-256 hex digest");
const EvidenceBody = z.object({
  toolId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9._:/-]+$/, "Invalid tool identifier"),
  runHash: Hash,
  inputHash: Hash,
  outputHash: Hash.nullable().optional(),
  contextHash: Hash.nullable().optional(),
  occurredAt: z.string().datetime().nullable().optional(),
}).strict();
const ReviewBody = z.object({
  decision: z.enum(["approved", "rejected"]),
  rationaleHash: Hash,
}).strict();

let tablesReady: Promise<void> | undefined;
function ensureTables(): Promise<void> {
  const ready = tablesReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS governed_tool_usage_evidence (
      evidence_id TEXT PRIMARY KEY, submitted_by TEXT NOT NULL, idempotency_key TEXT NOT NULL,
      tool_id TEXT NOT NULL, run_hash TEXT NOT NULL, input_hash TEXT NOT NULL,
      output_hash TEXT, context_hash TEXT, occurred_at TIMESTAMPTZ, evidence_hash TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(submitted_by, idempotency_key)
    );
    CREATE TABLE IF NOT EXISTS governed_training_candidates (
      candidate_id TEXT PRIMARY KEY, evidence_id TEXT NOT NULL UNIQUE REFERENCES governed_tool_usage_evidence(evidence_id),
      status TEXT NOT NULL CHECK (status IN ('candidate', 'approved-for-training')),
      review_decision TEXT CHECK (review_decision IN ('approved', 'rejected')),
      rationale_hash TEXT, reviewed_by TEXT, reviewed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS governed_training_dataset_manifests (
      manifest_id TEXT PRIMARY KEY, candidate_id TEXT NOT NULL UNIQUE REFERENCES governed_training_candidates(candidate_id),
      version INTEGER NOT NULL, manifest_json JSONB NOT NULL, manifest_sha256 TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS governed_training_approval_receipts (
      receipt_id TEXT PRIMARY KEY, candidate_id TEXT NOT NULL UNIQUE REFERENCES governed_training_candidates(candidate_id),
      manifest_id TEXT NOT NULL REFERENCES governed_training_dataset_manifests(manifest_id),
      approved_by TEXT NOT NULL, approved_at TIMESTAMPTZ NOT NULL, receipt_json JSONB NOT NULL,
      receipt_sha256 TEXT NOT NULL UNIQUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE OR REPLACE FUNCTION governed_tool_usage_evidence_append_only() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'governed_tool_usage_evidence is append-only'; END;
    $$ LANGUAGE plpgsql;
    DROP TRIGGER IF EXISTS governed_tool_usage_evidence_no_mutation ON governed_tool_usage_evidence;
    CREATE TRIGGER governed_tool_usage_evidence_no_mutation BEFORE UPDATE OR DELETE
      ON governed_tool_usage_evidence FOR EACH ROW EXECUTE FUNCTION governed_tool_usage_evidence_append_only();
  `).then(() => undefined);
  return ready;
}

function id(): string { return randomUUID(); }
function publicCandidate(row: any) {
  return {
    candidateId: row.candidate_id, evidenceId: row.evidence_id, status: row.status,
    review: row.review_decision ? { decision: row.review_decision, rationaleHash: row.rationale_hash, reviewedBy: row.reviewed_by, reviewedAt: row.reviewed_at } : null,
    createdAt: row.created_at, manifestSha256: row.manifest_sha256 ?? null, approvalReceiptSha256: row.receipt_sha256 ?? null,
    statement: "A candidate is not training and does not alter a model.",
  };
}

router.post("/governed-training/usage-evidence", requireAuth, async (req, res): Promise<void> => {
  const parsed = EvidenceBody.safeParse(req.body);
  const key = req.get("x-idempotency-key");
  if (!parsed.success || !key || !SHA256_HEX.test(key)) {
    res.status(400).json({ error: "A valid hash-only body and SHA-256 X-Idempotency-Key are required", issues: parsed.success ? undefined : parsed.error.issues });
    return;
  }
  const submittedBy = getUserEmail(req);
  if (!submittedBy) { res.status(401).json({ error: "Authentication required." }); return; }
  const evidence: UsageEvidence = {
    evidenceId: id(), submittedBy, toolId: parsed.data.toolId, runHash: parsed.data.runHash,
    inputHash: parsed.data.inputHash, outputHash: parsed.data.outputHash ?? null,
    contextHash: parsed.data.contextHash ?? null, occurredAt: parsed.data.occurredAt ?? null, evidenceHash: "",
  };
  evidence.evidenceHash = evidenceHash(evidence);
  try {
    await ensureTables();
    const prior = await pool.query(`SELECT evidence_id, evidence_hash FROM governed_tool_usage_evidence WHERE submitted_by=$1 AND idempotency_key=$2`, [submittedBy, key]);
    if (prior.rows[0]) {
      if (prior.rows[0].evidence_hash !== evidence.evidenceHash) { res.status(409).json({ error: "Idempotency key was already used for different evidence" }); return; }
      const candidate = await pool.query(`SELECT * FROM governed_training_candidates WHERE evidence_id=$1`, [prior.rows[0].evidence_id]);
      res.status(200).json({ evidenceId: prior.rows[0].evidence_id, candidate: publicCandidate(candidate.rows[0]), replayed: true, status: "candidate" });
      return;
    }
    // Semantic replay with a new transport key is still the same hash-only
    // evidence, not a second observation or a second candidate.
    const sameEvidence = await pool.query(`SELECT evidence_id FROM governed_tool_usage_evidence WHERE evidence_hash=$1`, [evidence.evidenceHash]);
    if (sameEvidence.rows[0]) {
      const candidate = await pool.query(`SELECT * FROM governed_training_candidates WHERE evidence_id=$1`, [sameEvidence.rows[0].evidence_id]);
      res.status(200).json({ evidenceId: sameEvidence.rows[0].evidence_id, candidate: publicCandidate(candidate.rows[0]), replayed: true, status: "candidate" });
      return;
    }
    const candidateId = candidateIdFor(evidence.evidenceHash);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`INSERT INTO governed_tool_usage_evidence(evidence_id,submitted_by,idempotency_key,tool_id,run_hash,input_hash,output_hash,context_hash,occurred_at,evidence_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [evidence.evidenceId, submittedBy, key, evidence.toolId, evidence.runHash, evidence.inputHash, evidence.outputHash, evidence.contextHash, evidence.occurredAt, evidence.evidenceHash]);
      await client.query(`INSERT INTO governed_training_candidates(candidate_id,evidence_id,status) VALUES($1,$2,'candidate')`, [candidateId, evidence.evidenceId]);
      await emitGovernedTrainingEvent({
        eventClass: "usage.completed", tenantId: submittedBy, actorId: submittedBy, idempotencyKey: key,
        toolId: evidence.toolId, toolVersion: "legacy-v1", runHash: evidence.runHash, inputHash: evidence.inputHash,
        outputHash: evidence.outputHash, contextHash: evidence.contextHash, correlationHash: evidence.evidenceHash, outcome: "success",
      }, client);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
    res.status(201).json({ evidenceId: evidence.evidenceId, evidenceHash: evidence.evidenceHash, candidate: { candidateId, status: "candidate" }, statement: "Usage evidence created a candidate only; no training occurred and no model changed." });
  } catch { res.status(503).json({ error: "Governed usage evidence is unavailable" }); }
});

router.get("/governed-training/candidates", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  try {
    await ensureTables();
    const result = await pool.query(`SELECT c.*, m.manifest_sha256, r.receipt_sha256 FROM governed_training_candidates c LEFT JOIN governed_training_dataset_manifests m ON m.candidate_id=c.candidate_id LEFT JOIN governed_training_approval_receipts r ON r.candidate_id=c.candidate_id ORDER BY c.created_at DESC LIMIT 200`);
    res.json({ candidates: result.rows.map(publicCandidate), terminology: "Statuses are candidate or approved-for-training. Neither means trained." });
  } catch { res.status(503).json({ error: "Governed training candidates are unavailable" }); }
});

router.post("/governed-training/candidates/:candidateId/review", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const parsed = ReviewBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid review", issues: parsed.error.issues }); return; }
  try {
    await ensureTables();
    const reviewer = getUserEmail(req)!;
    const client = await pool.connect();
    let result: { rows: any[] };
    try {
      await client.query("BEGIN");
      result = await client.query(`UPDATE governed_training_candidates SET review_decision=$1,rationale_hash=$2,reviewed_by=$3,reviewed_at=now() WHERE candidate_id=$4 AND status='candidate' RETURNING *`, [parsed.data.decision, parsed.data.rationaleHash, reviewer, req.params.candidateId]);
      if (!result.rows[0]) { await client.query("ROLLBACK"); res.status(404).json({ error: "Candidate not found or no longer reviewable" }); return; }
      await emitGovernedTrainingEvent({
        eventClass: "approval.reviewed", tenantId: reviewer, actorId: reviewer, idempotencyKey: domainHash("governed-training/review-idempotency/v1", `${req.params.candidateId}:${parsed.data.decision}`),
        toolId: "governed-training-review", toolVersion: "v1", runHash: domainHash("governed-training/candidate/v1", result.rows[0].evidence_id),
        inputHash: parsed.data.rationaleHash, outcome: parsed.data.decision === "approved" ? "accepted" : "rejected",
      }, client);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
    res.json({ candidate: publicCandidate(result.rows[0]), statement: "Review does not train or alter a model." });
  } catch { res.status(503).json({ error: "Candidate review is unavailable" }); }
});

router.post("/governed-training/candidates/:candidateId/promote", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    await ensureTables();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const candidate = await client.query(`SELECT c.*, e.* FROM governed_training_candidates c JOIN governed_tool_usage_evidence e ON e.evidence_id=c.evidence_id WHERE c.candidate_id=$1 FOR UPDATE OF c`, [req.params.candidateId]);
      const row = candidate.rows[0];
      if (!row) { await client.query("ROLLBACK"); res.status(404).json({ error: "Candidate not found" }); return; }
      if (row.status === "approved-for-training") {
        const prior = await client.query(`SELECT * FROM governed_training_dataset_manifests m JOIN governed_training_approval_receipts r ON r.manifest_id=m.manifest_id WHERE m.candidate_id=$1`, [row.candidate_id]);
        await client.query("COMMIT");
        res.status(200).json({ status: "approved-for-training", manifest: prior.rows[0]?.manifest_json, receipt: prior.rows[0]?.receipt_json, replayed: true });
        return;
      }
      if (row.review_decision !== "approved") { await client.query("ROLLBACK"); res.status(409).json({ error: "An explicit admin approval review is required before promotion" }); return; }
      const evidence: UsageEvidence = { evidenceId: row.evidence_id, submittedBy: row.submitted_by, toolId: row.tool_id, runHash: row.run_hash, inputHash: row.input_hash, outputHash: row.output_hash, contextHash: row.context_hash, occurredAt: row.occurred_at?.toISOString?.() ?? row.occurred_at ?? null, evidenceHash: row.evidence_hash };
      const manifestId = id(), receiptId = id(), approvedAt = new Date().toISOString(), approvedBy = getUserEmail(req)!;
      const { manifest, manifestSha256 } = datasetManifest(row.candidate_id, evidence);
      const { receipt, receiptSha256 } = approvalReceipt({ receiptId, candidateId: row.candidate_id, manifestId, manifestSha256, approvedBy, approvedAt });
      await client.query(`INSERT INTO governed_training_dataset_manifests(manifest_id,candidate_id,version,manifest_json,manifest_sha256) VALUES($1,$2,1,$3,$4)`, [manifestId, row.candidate_id, JSON.stringify(manifest), manifestSha256]);
      await client.query(`INSERT INTO governed_training_approval_receipts(receipt_id,candidate_id,manifest_id,approved_by,approved_at,receipt_json,receipt_sha256) VALUES($1,$2,$3,$4,$5,$6,$7)`, [receiptId, row.candidate_id, manifestId, approvedBy, approvedAt, JSON.stringify(receipt), receiptSha256]);
      const transitioned = await client.query(`UPDATE governed_training_candidates SET status='approved-for-training' WHERE candidate_id=$1 AND status='candidate' AND review_decision='approved' RETURNING candidate_id`, [row.candidate_id]);
      if (!transitioned.rows[0]) throw new Error("Candidate transition conflict");
      await emitGovernedTrainingEvent({
        eventClass: "outcome.recorded", tenantId: approvedBy, actorId: approvedBy, idempotencyKey: domainHash("governed-training/promotion-idempotency/v1", row.candidate_id),
        toolId: "governed-training-promotion", toolVersion: "v1", runHash: row.run_hash, inputHash: row.input_hash,
        outputHash: manifestSha256, contextHash: receiptSha256, correlationHash: row.evidence_hash, outcome: "accepted",
      }, client);
      await client.query("COMMIT");
      res.status(201).json({ status: "approved-for-training", manifest: { ...manifest, manifestSha256 }, receipt: { ...receipt, receiptSha256 }, statement: "Approved for a future training step only. No training, model alteration, or Training Configuration Receipt certification occurred." });
      return;
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  } catch { res.status(503).json({ error: "Candidate promotion is unavailable" }); }
});

export default router;