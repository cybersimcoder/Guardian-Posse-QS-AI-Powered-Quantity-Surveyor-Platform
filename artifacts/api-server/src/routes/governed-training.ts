/**
 * Hash-only bridge from platform tool usage to governed training candidates.
 * It intentionally cannot accept source bodies and never invokes model training.
 */
import { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { createHash, createPublicKey } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { requireAdmin, requireAuth, getUserEmail } from "../middleware/security.js";
import { verifiedApprovedCorpusBytes } from "../lib/cbsCorpusVerifier.js";
import { canonicalTargetReceiptBytes, issueChallenge, verifyTargetReceiptSignature } from "../services/governedTrainingTargetReceipt.js";
import {
  SHA256_HEX, approvalReceipt, candidateIdFor, canonical, datasetManifest, evidenceHash, domainHash, emitGovernedTrainingEvent,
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
const PromoteBody = z.object({ corpusId: z.string().uuid() }).strict();
const JobBody = z.object({
  candidateId: z.string().min(1).max(128),
  corpusId: z.string().uuid(),
  targetId: z.string().min(1).max(128),
  baseModelHash: Hash,
  hyperparameters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
}).strict();
const PinTargetBody = z.object({ publicKeyPem: z.string().min(40).max(4000) }).strict();
const TargetReceiptBody = z.object({ payload: z.record(z.string(), z.unknown()), canonicalBytesBase64: z.string().min(1), signatureBase64: z.string().min(1) }).strict();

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
    CREATE TABLE IF NOT EXISTS governed_training_target_receipts (
      target_id TEXT PRIMARY KEY, platform TEXT NOT NULL, architecture TEXT NOT NULL,
      mlx_receipt_hash TEXT NOT NULL, sandbox_policy_hash TEXT NOT NULL DEFAULT '', verified_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ
    );
    ALTER TABLE governed_training_target_receipts ADD COLUMN IF NOT EXISTS sandbox_policy_hash TEXT NOT NULL DEFAULT '';
    CREATE TABLE IF NOT EXISTS governed_training_target_keys (
      target_id TEXT PRIMARY KEY, public_key_pem TEXT NOT NULL, key_fingerprint TEXT NOT NULL,
      pinned_by TEXT NOT NULL, pinned_at TIMESTAMPTZ NOT NULL DEFAULT now(), revoked_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS governed_training_target_challenges (
      challenge_hash TEXT PRIMARY KEY, target_id TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS governed_training_target_capability_receipts (
      receipt_hash TEXT PRIMARY KEY, target_id TEXT NOT NULL, receipt_version INTEGER NOT NULL,
      payload JSONB NOT NULL, canonical_bytes TEXT NOT NULL, signature TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL, revoked BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE(target_id, receipt_version)
    );
    CREATE TABLE IF NOT EXISTS governed_training_jobs (
      job_id TEXT PRIMARY KEY, target_id TEXT NOT NULL, candidate_id TEXT NOT NULL,
      corpus_id UUID NOT NULL, state TEXT NOT NULL CHECK(state IN ('queued','running','succeeded','failed','cancelled')),
      failure_class TEXT CHECK(failure_class IS NULL OR failure_class IN ('approval','integrity','target','timeout','cancelled','output','execution')),
      request_snapshot JSONB NOT NULL, request_hash TEXT NOT NULL, corpus_manifest_hash TEXT NOT NULL,
      corpus_source_hash TEXT NOT NULL, hyperparameters_hash TEXT NOT NULL, base_model_hash TEXT NOT NULL,
      corpus_content_type TEXT NOT NULL DEFAULT '', transformation_id TEXT NOT NULL DEFAULT 'cbs-jsonl', transformation_version TEXT NOT NULL DEFAULT 'v1',
      staged_train_hash TEXT, staged_validation_hash TEXT, derived_dataset_hash TEXT,
      adapter_object_path TEXT, adapter_generation TEXT, adapter_hash TEXT, tcr_serial BIGINT,
      certification_state TEXT NOT NULL DEFAULT 'not-issued' CHECK(certification_state IN ('not-issued','pending','issued','failed')),
      lease_token TEXT, lease_owner TEXT, lease_expires_at TIMESTAMPTZ, log_hash TEXT,
      cancel_requested BOOLEAN NOT NULL DEFAULT FALSE, created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(), started_at TIMESTAMPTZ, finished_at TIMESTAMPTZ
    );
    ALTER TABLE governed_training_jobs ADD COLUMN IF NOT EXISTS certification_state TEXT NOT NULL DEFAULT 'not-issued';
    ALTER TABLE governed_training_jobs ADD COLUMN IF NOT EXISTS corpus_content_type TEXT NOT NULL DEFAULT '';
    ALTER TABLE governed_training_jobs ADD COLUMN IF NOT EXISTS transformation_id TEXT NOT NULL DEFAULT 'cbs-jsonl';
    ALTER TABLE governed_training_jobs ADD COLUMN IF NOT EXISTS transformation_version TEXT NOT NULL DEFAULT 'v1';
    ALTER TABLE governed_training_jobs ADD COLUMN IF NOT EXISTS staged_train_hash TEXT, ADD COLUMN IF NOT EXISTS staged_validation_hash TEXT, ADD COLUMN IF NOT EXISTS derived_dataset_hash TEXT, ADD COLUMN IF NOT EXISTS lease_token TEXT, ADD COLUMN IF NOT EXISTS lease_owner TEXT, ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS log_hash TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS governed_training_one_active_target
      ON governed_training_jobs(target_id) WHERE state IN ('queued','running');
    CREATE INDEX IF NOT EXISTS governed_training_jobs_created_idx ON governed_training_jobs(created_at DESC);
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
function publicJob(row: any) {
  return {
    jobId: row.job_id, targetId: row.target_id, candidateId: row.candidate_id, corpusId: row.corpus_id,
    state: row.state, failureClass: row.failure_class ?? null, requestHash: row.request_hash,
    corpusManifestHash: row.corpus_manifest_hash, corpusSourceHash: row.corpus_source_hash,
    corpusContentType: row.corpus_content_type, transformation: { id: row.transformation_id, version: row.transformation_version },
    stagedTrainHash: row.staged_train_hash ?? null, stagedValidationHash: row.staged_validation_hash ?? null, derivedDatasetHash: row.derived_dataset_hash ?? null,
    hyperparametersHash: row.hyperparameters_hash, baseModelHash: row.base_model_hash,
    adapterHash: row.adapter_hash ?? null, tcrSerial: row.tcr_serial ?? null, certificationState: row.certification_state ?? "not-issued",
    cancelRequested: row.cancel_requested === true, createdAt: row.created_at, startedAt: row.started_at, finishedAt: row.finished_at,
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

router.post("/governed-training/targets/:targetId/challenge", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const parsed = PinTargetBody.safeParse(req.body), targetId = String(req.params.targetId);
  if (!parsed.success || !/^[A-Za-z0-9._-]{1,128}$/.test(targetId)) { res.status(400).json({ error: "Invalid Ed25519 target key request" }); return; }
  try {
    await ensureTables();
    const key = createPublicKey(parsed.data.publicKeyPem);
    if (key.asymmetricKeyType !== "ed25519") { res.status(400).json({ error: "An Ed25519 public key is required" }); return; }
    const der = key.export({ type: "spki", format: "der" }), fingerprint = createHash("sha256").update(der).digest("hex");
    const challenge = issueChallenge(), expiresAt = new Date(Date.now() + 5 * 60_000).toISOString(), actor = getUserEmail(req)!;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`INSERT INTO governed_training_target_keys(target_id,public_key_pem,key_fingerprint,pinned_by)
        VALUES($1,$2,$3,$4) ON CONFLICT(target_id) DO UPDATE SET public_key_pem=excluded.public_key_pem,key_fingerprint=excluded.key_fingerprint,pinned_by=excluded.pinned_by,pinned_at=now(),revoked_at=NULL`,
        [targetId, parsed.data.publicKeyPem, fingerprint, actor]);
      await client.query(`UPDATE governed_training_target_challenges SET consumed_at=now() WHERE target_id=$1 AND consumed_at IS NULL`, [targetId]);
      await client.query(`INSERT INTO governed_training_target_challenges(challenge_hash,target_id,expires_at) VALUES($1,$2,$3)`, [challenge.challengeHash, targetId, expiresAt]);
      await client.query("COMMIT");
    } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
    res.status(201).json({ targetId, keyFingerprint: fingerprint, challenge: challenge.nonce, challengeHash: challenge.challengeHash, expiresAt });
  } catch { res.status(409).json({ error: "Target key/challenge could not be issued" }); }
});

router.post("/governed-training/targets/:targetId/capability", requireAuth, async (req, res): Promise<void> => {
  const parsed = TargetReceiptBody.safeParse(req.body), targetId = String(req.params.targetId);
  if (!parsed.success) { res.status(400).json({ error: "Invalid signed capability response" }); return; }
  const client = await pool.connect();
  try {
    await ensureTables(); await client.query("BEGIN");
    const key = await client.query(`SELECT * FROM governed_training_target_keys WHERE target_id=$1 AND revoked_at IS NULL FOR SHARE`, [targetId]);
    if (!key.rows[0]) throw new Error("target_key_not_pinned");
    const receipt = verifyTargetReceiptSignature(parsed.data.payload, parsed.data.canonicalBytesBase64, parsed.data.signatureBase64, key.rows[0].public_key_pem);
    if (receipt.targetId !== targetId) throw new Error("wrong_target");
    const challenge = await client.query(`UPDATE governed_training_target_challenges SET consumed_at=now()
      WHERE challenge_hash=$1 AND target_id=$2 AND consumed_at IS NULL AND expires_at>now() RETURNING challenge_hash`, [receipt.challengeHash, targetId]);
    if (!challenge.rows[0]) throw new Error("challenge_replayed_or_expired");
    const latest = await client.query(`SELECT COALESCE(MAX(receipt_version),0) AS version FROM governed_training_target_capability_receipts WHERE target_id=$1`, [targetId]);
    if (receipt.receiptVersion !== Number(latest.rows[0].version) + 1) throw new Error("nonmonotonic_receipt");
    const raw = canonicalTargetReceiptBytes(receipt), receiptHash = createHash("sha256").update(raw).digest("hex");
    await client.query(`INSERT INTO governed_training_target_capability_receipts(receipt_hash,target_id,receipt_version,payload,canonical_bytes,signature,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,$7)`, [receiptHash,targetId,receipt.receiptVersion,JSON.stringify(receipt),raw.toString("base64"),parsed.data.signatureBase64,receipt.expiresAt]);
    await client.query("COMMIT"); res.status(201).json({ targetId, receiptHash, receiptVersion: receipt.receiptVersion, expiresAt: receipt.expiresAt });
  } catch { await client.query("ROLLBACK"); res.status(409).json({ error: "Signed capability receipt rejected" }); } finally { client.release(); }
});

router.get("/governed-training/targets", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  try { await ensureTables(); const r = await pool.query(`SELECT k.target_id,k.key_fingerprint,k.pinned_at,k.revoked_at,c.receipt_hash,c.receipt_version,c.expires_at,c.revoked FROM governed_training_target_keys k LEFT JOIN LATERAL (SELECT * FROM governed_training_target_capability_receipts WHERE target_id=k.target_id ORDER BY receipt_version DESC LIMIT 1)c ON true ORDER BY k.pinned_at DESC`); res.json({ targets: r.rows }); }
  catch { res.status(503).json({ error: "Target registry unavailable" }); }
});
router.post("/governed-training/targets/:targetId/revoke", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try { await ensureTables(); await pool.query(`UPDATE governed_training_target_keys SET revoked_at=now() WHERE target_id=$1`, [req.params.targetId]); await pool.query(`UPDATE governed_training_target_capability_receipts SET revoked=TRUE WHERE target_id=$1`, [req.params.targetId]); res.json({ revoked: true, targetId: req.params.targetId }); }
  catch { res.status(503).json({ error: "Target revocation unavailable" }); }
});

// Creation is intentionally separate from execution.  A Linux hub cannot
// claim MLX capability: only a currently enrolled macOS/aarch64 target receipt
// may make a queued job executable by an out-of-process target worker.
router.post("/governed-training/jobs", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const parsed = JobBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid governed training job", issues: parsed.error.issues }); return; }
  try {
    await ensureTables();
    const actor = getUserEmail(req);
    if (!actor) { res.status(401).json({ error: "Authentication required." }); return; }
    const candidate = await pool.query(`
      SELECT c.status,m.manifest_json,m.manifest_sha256,r.receipt_sha256
      FROM governed_training_candidates c
      JOIN governed_training_dataset_manifests m ON m.candidate_id=c.candidate_id
      JOIN governed_training_approval_receipts r ON r.candidate_id=c.candidate_id AND r.manifest_id=m.manifest_id
      WHERE c.candidate_id=$1`, [parsed.data.candidateId]);
    const approved = candidate.rows[0];
    const manifest = approved?.manifest_json;
    if (approved?.status !== "approved-for-training" || !approved.receipt_sha256 ||
      manifest?.custody !== "cbs-approved-corpus" || manifest?.corpus?.corpusId !== parsed.data.corpusId) {
      res.status(409).json({ error: "Approved candidate is not proven bound to this CBS corpus" }); return;
    }
    const corpusResult = await pool.query(`SELECT * FROM cbs_corpus_profiles WHERE corpus_id=$1::uuid`, [parsed.data.corpusId]);
    const corpus = corpusResult.rows[0];
    try { await verifiedApprovedCorpusBytes(corpus); } catch { res.status(409).json({ error: "CBS corpus approval, retention, generation, or integrity verification failed" }); return; }
    if (manifest.corpus.manifestSha256 !== corpus.manifest_sha256 || manifest.corpus.sourceSha256 !== corpus.source_sha256 ||
        manifest.corpus.sourceGeneration !== corpus.source_generation) {
      res.status(409).json({ error: "Candidate CBS binding no longer matches immutable corpus generation" }); return;
    }
    const target = await pool.query(`SELECT r.*,k.public_key_pem FROM governed_training_target_capability_receipts r
      JOIN governed_training_target_keys k ON k.target_id=r.target_id AND k.revoked_at IS NULL
      JOIN sovereign_model_targets t ON t.target_id=r.target_id AND t.status='ACTIVE'
      WHERE r.target_id=$1 AND r.revoked=FALSE AND r.expires_at>now() ORDER BY r.receipt_version DESC LIMIT 1`, [parsed.data.targetId]);
    let verifiedTarget: any;
    try { const tr = target.rows[0]; verifiedTarget = tr && verifyTargetReceiptSignature(tr.payload, tr.canonical_bytes, tr.signature, tr.public_key_pem); } catch { verifiedTarget = null; }
    if (!verifiedTarget) {
      res.status(409).json({ error: "Target is not a verified enrolled Apple Silicon MLX target; job remains not-ready" }); return;
    }
    const hyperparametersHash = domainHash("governed-training/hyperparameters/v1", canonical(parsed.data.hyperparameters));
    const snapshot = { schema: "governed-training.job-request.v1", ...parsed.data, manifestSha256: approved.manifest_sha256, targetReceiptHash: target.rows[0].receipt_hash,
      mlxReceiptHash: verifiedTarget.mlxSha256, sandboxPolicyHash: verifiedTarget.sandboxPolicySha256 };
    const requestHash = domainHash("governed-training/job-request/v1", canonical(snapshot));
    const jobId = id();
    const inserted = await pool.query(`INSERT INTO governed_training_jobs
      (job_id,target_id,candidate_id,corpus_id,state,request_snapshot,request_hash,corpus_manifest_hash,corpus_source_hash,corpus_content_type,transformation_id,transformation_version,hyperparameters_hash,base_model_hash,created_by)
      VALUES($1,$2,$3,$4,'queued',$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [jobId, parsed.data.targetId, parsed.data.candidateId, parsed.data.corpusId, JSON.stringify(snapshot), requestHash,
        corpus.manifest_sha256, corpus.source_sha256, corpus.content_type, "cbs-jsonl", "v1", hyperparametersHash, parsed.data.baseModelHash, actor]);
    res.status(201).json({ job: publicJob(inserted.rows[0]), execution: "queued-for-verified-Apple-Silicon-target" });
  } catch (error: any) {
    if (error?.code === "23505") { res.status(409).json({ error: "A governed training job is already active for this target" }); return; }
    res.status(503).json({ error: "Governed training job creation is unavailable" });
  }
});

router.get("/governed-training/jobs", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  try { await ensureTables(); const result = await pool.query(`SELECT * FROM governed_training_jobs ORDER BY created_at DESC LIMIT 200`); res.json({ jobs: result.rows.map(publicJob) }); }
  catch { res.status(503).json({ error: "Governed training jobs are unavailable" }); }
});
router.get("/governed-training/jobs/:jobId", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try { await ensureTables(); const result = await pool.query(`SELECT * FROM governed_training_jobs WHERE job_id=$1`, [req.params.jobId]); if (!result.rows[0]) { res.status(404).json({ error: "Job not found" }); return; } res.json({ job: publicJob(result.rows[0]) }); }
  catch { res.status(503).json({ error: "Governed training job is unavailable" }); }
});
router.post("/governed-training/jobs/:jobId/cancel", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  try {
    await ensureTables();
    const result = await pool.query(`UPDATE governed_training_jobs SET cancel_requested=TRUE,
      state=CASE WHEN state='queued' THEN 'cancelled' ELSE state END,
      failure_class=CASE WHEN state='queued' THEN 'cancelled' ELSE failure_class END,
      finished_at=CASE WHEN state='queued' THEN now() ELSE finished_at END
      WHERE job_id=$1 AND state IN ('queued','running') RETURNING *`, [req.params.jobId]);
    if (!result.rows[0]) { res.status(409).json({ error: "Job is not cancellable" }); return; }
    res.json({ job: publicJob(result.rows[0]) });
  } catch { res.status(503).json({ error: "Governed training job cancellation is unavailable" }); }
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
  const promotion = PromoteBody.safeParse(req.body);
  if (!promotion.success) { res.status(400).json({ error: "An approved CBS corpusId is required", issues: promotion.error.issues }); return; }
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
      const corpusResult = await client.query(`SELECT * FROM cbs_corpus_profiles WHERE corpus_id=$1::uuid FOR SHARE`, [promotion.data.corpusId]);
      const corpus = corpusResult.rows[0];
      if (!corpus) { await client.query("ROLLBACK"); res.status(404).json({ error: "CBS corpus not found" }); return; }
      try { await verifiedApprovedCorpusBytes(corpus); } catch { await client.query("ROLLBACK"); res.status(409).json({ error: "CBS corpus approval or custody verification failed" }); return; }
      const manifestId = id(), receiptId = id(), approvedAt = new Date().toISOString(), approvedBy = getUserEmail(req)!;
      const { manifest } = datasetManifest(row.candidate_id, evidence);
      const boundManifest = { ...manifest, custody: "cbs-approved-corpus", corpus: {
        corpusId: corpus.corpus_id, manifestSha256: corpus.manifest_sha256,
        sourceSha256: corpus.source_sha256, sourceBytes: Number(corpus.source_bytes),
        sourceGeneration: corpus.source_generation,
      }};
      const boundManifestSha256 = domainHash("governed-training/cbs-manifest/v1", JSON.stringify(boundManifest));
      await client.query(`INSERT INTO governed_training_dataset_manifests(manifest_id,candidate_id,version,manifest_json,manifest_sha256) VALUES($1,$2,1,$3,$4)`, [manifestId, row.candidate_id, JSON.stringify(boundManifest), boundManifestSha256]);
      const boundReceipt = approvalReceipt({ receiptId, candidateId: row.candidate_id, manifestId, manifestSha256: boundManifestSha256, approvedBy, approvedAt });
      await client.query(`INSERT INTO governed_training_approval_receipts(receipt_id,candidate_id,manifest_id,approved_by,approved_at,receipt_json,receipt_sha256) VALUES($1,$2,$3,$4,$5,$6,$7)`, [receiptId, row.candidate_id, manifestId, approvedBy, approvedAt, JSON.stringify(boundReceipt.receipt), boundReceipt.receiptSha256]);
      const transitioned = await client.query(`UPDATE governed_training_candidates SET status='approved-for-training' WHERE candidate_id=$1 AND status='candidate' AND review_decision='approved' RETURNING candidate_id`, [row.candidate_id]);
      if (!transitioned.rows[0]) throw new Error("Candidate transition conflict");
      await emitGovernedTrainingEvent({
        eventClass: "outcome.recorded", tenantId: approvedBy, actorId: approvedBy, idempotencyKey: domainHash("governed-training/promotion-idempotency/v1", row.candidate_id),
        toolId: "governed-training-promotion", toolVersion: "v1", runHash: row.run_hash, inputHash: row.input_hash,
        outputHash: boundManifestSha256, contextHash: boundReceipt.receiptSha256, correlationHash: row.evidence_hash, outcome: "accepted",
      }, client);
      await client.query("COMMIT");
      res.status(201).json({ status: "approved-for-training", manifest: { ...boundManifest, manifestSha256: boundManifestSha256 }, receipt: { ...boundReceipt.receipt, receiptSha256: boundReceipt.receiptSha256 }, statement: "Approved for a future CBS-custodied training step only. No training or certification occurred." });
      return;
    } catch (error) { await client.query("ROLLBACK"); throw error; } finally { client.release(); }
  } catch { res.status(503).json({ error: "Candidate promotion is unavailable" }); }
});

export default router;