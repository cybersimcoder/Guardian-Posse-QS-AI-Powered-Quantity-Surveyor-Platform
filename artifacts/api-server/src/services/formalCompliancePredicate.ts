/**
 * GP-COMPLIANCE-OBSERVATION/v1.  FCPR is deliberately an observation
 * evaluator: submitted labels and receipt type tokens are not evidence.
 */
import { createHash, createHmac, randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import { formalCompliancePredicateReceiptsTable, type FormalCompliancePredicateReceipt } from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";
import { CROSSWALK } from "./evidenceHubCrosswalk.js";

export const GENESIS_FCPR_TAG = "0".repeat(64);
const FCPR_LOCK_KEY = 0x46435052n;
const SHA = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type Framework = "CMMC" | "NIST-800-171";
export type PredicateId = "CMMC-ACCESS-CONTROL" | "NIST-800-171-ACCESS-CONTROL" | "EU-AI-ACT-ART13" | "EU-AI-ACT-ART22" | "NIST-AI-RMF-GOVERN" | "ISO-42001-DESIGN" | "CISA-AI-SECURITY";
export interface PredicateSpec { id: PredicateId; description: string; requirements: { framework: Framework; controlId: string }[]; humanOversightRequired: boolean; }

/** Controls are constrained to the published crosswalk, not caller labels. */
const c = (framework: Framework, controlId: string) => ({ framework, controlId });
export const PREDICATE_LIBRARY: Record<PredicateId, PredicateSpec> = {
  "CMMC-ACCESS-CONTROL": { id: "CMMC-ACCESS-CONTROL", description: "CMMC access-control observations", requirements: [c("CMMC", "AC.2.006"), c("CMMC", "AC.2.007")], humanOversightRequired: true },
  "NIST-800-171-ACCESS-CONTROL": { id: "NIST-800-171-ACCESS-CONTROL", description: "NIST SP 800-171 access-control observations", requirements: [c("NIST-800-171", "3.1.1"), c("NIST-800-171", "3.1.2")], humanOversightRequired: true },
  "EU-AI-ACT-ART13": { id: "EU-AI-ACT-ART13", description: "Evidence-backed transparency predicate", requirements: [c("CMMC", "CA.2.158"), c("NIST-800-171", "3.12.1")], humanOversightRequired: true },
  "EU-AI-ACT-ART22": { id: "EU-AI-ACT-ART22", description: "Evidence-backed human oversight predicate", requirements: [c("CMMC", "AC.2.006"), c("NIST-800-171", "3.3.1")], humanOversightRequired: true },
  "NIST-AI-RMF-GOVERN": { id: "NIST-AI-RMF-GOVERN", description: "Evidence-backed governance predicate", requirements: [c("CMMC", "CA.2.158"), c("NIST-800-171", "3.12.2")], humanOversightRequired: true },
  "ISO-42001-DESIGN": { id: "ISO-42001-DESIGN", description: "Evidence-backed design predicate", requirements: [c("CMMC", "CM.2.061"), c("NIST-800-171", "3.4.1")], humanOversightRequired: true },
  "CISA-AI-SECURITY": { id: "CISA-AI-SECURITY", description: "Evidence-backed security predicate", requirements: [c("CMMC", "SC.3.177"), c("NIST-800-171", "3.13.1")], humanOversightRequired: true },
};
export const PREDICATE_IDS = Object.keys(PREDICATE_LIBRARY) as PredicateId[];
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const r = value as Record<string, unknown>;
  return `{${Object.keys(r).sort().map(k => `${JSON.stringify(k)}:${canonicalJson(r[k])}`).join(",")}}`;
}
const digest = (v: unknown) => createHash("sha256").update(typeof v === "string" ? v : canonicalJson(v)).digest("hex");
export function isCrosswalkControl(framework: Framework, controlId: string): boolean {
  return CROSSWALK.some(row => (row.satisfies[framework] ?? []).includes(controlId));
}
/** Reconstructs the immutable commitment from a database (snake_case) row. */
export function observationCanonicalDigest(row: Record<string, any>): string {
  const immutable: Record<string, unknown> = { contract: "GP-COMPLIANCE-OBSERVATION/v1", id: row.id, ownerActor: row.owner_actor, framework: row.framework, controlId: row.control_id, source: row.source, scope: row.scope, capturedAt: new Date(row.captured_at).toISOString(), expiresAt: new Date(row.expires_at).toISOString(), contentDigest: row.content_digest, evidenceArtifactId: row.evidence_artifact_id, collectionMethod: row.collection_method, status: row.status, governanceRunId: row.governance_run_id, governanceEvidenceDigest: row.governance_evidence_digest };
  return digest(immutable);
}
export function reviewBindingDigest(row: Record<string, any>, terminalHash: string): string {
  return digest({ reviewerId: row.reviewer_id, reviewedAt: new Date(row.reviewed_at).toISOString(), observationDigest: row.canonical_digest, governanceRunId: row.governance_run_id, terminalHash, governanceEvidenceDigest: row.governance_evidence_digest, decision: row.review_state });
}
/** Pure per-row boundary used by the DB resolver and offline/unit tests. */
export function classifyObservation(row: Record<string, any>, owner: string, scope: string, now = Date.now()): string | null {
  if (row.owner_actor !== owner) return "missing";
  if (observationCanonicalDigest(row) !== row.canonical_digest || !SHA.test(row.content_digest ?? "")) return "unverifiable";
  if (row.scope !== scope) return "out_of_scope";
  if (+new Date(row.captured_at) > now || +new Date(row.expires_at) <= now) return "stale";
  if (row.status !== "observed") return "unverifiable";
  if (row.review_state === "pending") return "pending_review";
  if (row.review_state === "rejected") return "rejected";
  if (!row.reviewer_id || !row.reviewed_at) return "unverifiable";
  if (!isCrosswalkControl(row.framework, row.control_id)) return "wrong_control";
  return null;
}
export interface ObservationInput {
  framework: Framework; controlId: string; source: string; scope: string; capturedAt: string; expiresAt: string;
  contentDigest: string; collectionMethod: string; status: "observed" | "not-observed" | "error";
  evidenceArtifactId: string; governanceRunId: string; governanceEvidenceDigest: string;
}
export async function ensureComplianceObservationSchema() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS gp_compliance_observations (
    id UUID PRIMARY KEY, owner_actor TEXT NOT NULL, created_by TEXT NOT NULL, framework TEXT NOT NULL CHECK (framework IN ('CMMC','NIST-800-171')),
    control_id TEXT NOT NULL, source TEXT NOT NULL, scope TEXT NOT NULL, captured_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
    content_digest TEXT NOT NULL, evidence_artifact_id UUID NOT NULL, collection_method TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('observed','not-observed','error')),
    review_state TEXT NOT NULL DEFAULT 'pending' CHECK(review_state IN ('pending','accepted','rejected')), reviewer_id TEXT, reviewed_at TIMESTAMPTZ,
    governance_run_id UUID NOT NULL, governance_evidence_digest TEXT NOT NULL,
    canonical_digest TEXT NOT NULL, review_binding_digest TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  await db.execute(sql`ALTER TABLE gp_compliance_observations ADD COLUMN IF NOT EXISTS created_by TEXT, ADD COLUMN IF NOT EXISTS evidence_artifact_id UUID, ADD COLUMN IF NOT EXISTS review_binding_digest TEXT`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS gp_compliance_observations_owner_idx ON gp_compliance_observations(owner_actor, created_at DESC)`);
  await db.execute(sql`ALTER TABLE formal_compliance_predicate_receipts ADD COLUMN IF NOT EXISTS owner_actor TEXT, ADD COLUMN IF NOT EXISTS observation_ids TEXT, ADD COLUMN IF NOT EXISTS scope TEXT, ADD COLUMN IF NOT EXISTS governance_run_id UUID, ADD COLUMN IF NOT EXISTS governance_evidence_digest TEXT, ADD COLUMN IF NOT EXISTS human_oversight_tag TEXT, ADD COLUMN IF NOT EXISTS witness_json TEXT, ADD COLUMN IF NOT EXISTS reason_json TEXT, ADD COLUMN IF NOT EXISTS receipt_payload_json TEXT`);
}
export async function createObservation(owner: string, input: ObservationInput) {
  await ensureComplianceObservationSchema();
  if (!isCrosswalkControl(input.framework, input.controlId)) throw new Error("wrong_control");
  if (!SHA.test(input.contentDigest) || !SHA.test(input.governanceEvidenceDigest) || !UUID.test(input.governanceRunId) || !UUID.test(input.evidenceArtifactId)) throw new Error("invalid_digest_or_run");
  const captured = new Date(input.capturedAt), expires = new Date(input.expiresAt);
  if (Number.isNaN(+captured) || Number.isNaN(+expires) || expires <= captured || !input.scope.trim() || !input.source.trim()) throw new Error("invalid_observation");
  const artifact = await db.execute(sql`SELECT id, sha256, owner_email, object_path, source_type FROM cmmc_evidence_artifacts WHERE id=${input.evidenceArtifactId} AND owner_email=${owner} LIMIT 1`);
  const a: any = artifact.rows[0];
  if (!a || a.sha256 !== input.contentDigest || (!a.object_path && a.source_type !== "otcomply")) throw new Error("artifact_unverified");
  const id = randomUUID();
  const normalized = { ...input, capturedAt: captured.toISOString(), expiresAt: expires.toISOString() };
  const immutable = { contract: "GP-COMPLIANCE-OBSERVATION/v1", id, ownerActor: owner, ...normalized };
  const canonicalDigest = digest(immutable);
  const result = await db.execute(sql`INSERT INTO gp_compliance_observations
    (id,owner_actor,created_by,framework,control_id,source,scope,captured_at,expires_at,content_digest,evidence_artifact_id,collection_method,status,governance_run_id,governance_evidence_digest,canonical_digest)
    VALUES (${id},${owner},${owner},${input.framework},${input.controlId},${input.source},${input.scope},${normalized.capturedAt},${normalized.expiresAt},${input.contentDigest},${input.evidenceArtifactId},${input.collectionMethod},${input.status},${input.governanceRunId},${input.governanceEvidenceDigest},${canonicalDigest}) RETURNING *`);
  return result.rows[0];
}
export async function reviewObservation(owner: string, id: string, state: "accepted" | "rejected") {
  await ensureComplianceObservationSchema();
  const selected = await db.execute(sql`SELECT * FROM gp_compliance_observations WHERE id=${id} AND review_state='pending' LIMIT 1`);
  const observation: any = selected.rows[0];
  if (!observation) return null;
  if (observation.created_by === owner) throw new Error("reviewer_must_differ_from_creator");
  const artifact = await db.execute(sql`SELECT id FROM cmmc_evidence_artifacts WHERE id=${observation.evidence_artifact_id} AND owner_email=${observation.owner_actor} AND sha256=${observation.content_digest} LIMIT 1`);
  const run = await db.execute(sql`SELECT terminal_hash FROM gpcr_governance_runs WHERE run_id=${observation.governance_run_id} AND owner_actor=${observation.owner_actor} AND status IN ('completed','degraded') AND terminal_verified=true LIMIT 1`);
  const ev = await db.execute(sql`SELECT result FROM gpcr_governance_receipts WHERE run_id=${observation.governance_run_id} AND step_id='evidence' LIMIT 1`);
  if (!artifact.rows[0] || !run.rows[0] || digest((ev.rows[0] as any)?.result) !== observation.governance_evidence_digest) throw new Error("review_prerequisite_unverified");
  const reviewedAt = new Date().toISOString();
  const reviewBinding = reviewBindingDigest({ ...observation, reviewer_id: owner, reviewed_at: reviewedAt, review_state: state }, (run.rows[0] as any).terminal_hash);
  const r = await db.execute(sql`UPDATE gp_compliance_observations SET review_state=${state}, reviewer_id=${owner}, reviewed_at=${reviewedAt}, review_binding_digest=${reviewBinding}
    WHERE id=${id} AND review_state='pending' RETURNING *`);
  return r.rows[0] ?? null;
}
export async function listObservations(owner: string) {
  await ensureComplianceObservationSchema();
  return (await db.execute(sql`SELECT * FROM gp_compliance_observations WHERE owner_actor=${owner} ORDER BY created_at DESC`)).rows;
}
function key() { const k = process.env.COMPLIANCE_RECEIPT_KEY ?? ""; return k.length >= 32 ? Buffer.from(k) : null; }
function tag(k: Buffer, x: string[]) { return createHmac("sha256", k).update(x.join("\0")).digest("hex"); }
export interface PredicateResult { verdict: "SAT" | "UNSAT"; witness: Record<string, unknown> | null; missingSatisfiers: string[]; reasons: Record<string, unknown>[]; }
export async function evaluateStoredPredicate(input: { predicateId: PredicateId; observationIds: string[]; scope: string; governanceRunId?: string }, owner: string): Promise<PredicateResult> {
  await ensureComplianceObservationSchema();
  const spec = PREDICATE_LIBRARY[input.predicateId]; const reasons: Record<string, unknown>[] = [];
  if (new Set(input.observationIds).size !== input.observationIds.length) reasons.push({ category: "replay", detail: "duplicate observation reference" });
  const rows = input.observationIds.length ? (await db.execute(sql`SELECT * FROM gp_compliance_observations WHERE owner_actor=${owner} AND id = ANY(${input.observationIds}::uuid[])`)).rows as any[] : [];
  if (rows.length !== input.observationIds.length) reasons.push({ category: "missing", detail: "unknown or non-owner observation" });
  const now = Date.now(); const usable: any[] = [];
  for (const row of rows) {
    const category = classifyObservation(row, owner, input.scope, now);
    if (category) reasons.push({ category, observationId: row.id }); else usable.push(row);
  }
  const runId = input.governanceRunId ?? usable[0]?.governance_run_id;
  if (usable.some(x => x.governance_run_id !== runId)) reasons.push({ category: "governance_unverified", detail: "mixed governance runs" });
  let run: any;
  if (!runId || !UUID.test(runId)) reasons.push({ category: "governance_unverified" });
  else {
    const q = await db.execute(sql`SELECT * FROM gpcr_governance_runs WHERE run_id=${runId} AND owner_actor=${owner} LIMIT 1`); run = q.rows[0];
    if (!run || !["completed","degraded"].includes(run.status) || !run.terminal_verified || !run.terminal_hash) reasons.push({ category: "governance_unverified", governanceRunId: runId });
  }
  const witness: Record<string, unknown> = {};
  for (const req of spec.requirements) {
    const row = usable.find(x => x.framework === req.framework && x.control_id === req.controlId && x.governance_run_id === runId);
    if (!row) reasons.push({ category: usable.some(x => x.control_id === req.controlId) ? "wrong_framework" : "missing", requirement: req });
    else witness[`${req.framework}:${req.controlId}`] = { observationId: row.id, observationDigest: row.canonical_digest, contentDigest: row.content_digest };
  }
  if (run) {
    const evidence = usable[0]?.governance_evidence_digest;
    if (!evidence || usable.some(x => x.governance_evidence_digest !== evidence)) reasons.push({ category: "governance_unverified", detail: "evidence digest mismatch" });
    else {
      const evidenceRow = await db.execute(sql`SELECT result FROM gpcr_governance_receipts WHERE run_id=${runId} AND step_id='evidence' LIMIT 1`);
      const projected = (evidenceRow.rows[0] as any)?.result;
      if (!projected || digest(projected) !== evidence) reasons.push({ category: "governance_unverified", detail: "evidence projection digest does not bind run" });
    }
    witness.governance = { runId, terminalHash: run.terminal_hash, evidenceDigest: evidence };
    const bindings: string[] = [];
    for (const row of usable) {
      if (row.review_state !== "accepted" || !row.review_binding_digest || reviewBindingDigest(row, run.terminal_hash) !== row.review_binding_digest) reasons.push({ category: "oversight_missing", observationId: row.id });
      else bindings.push(row.review_binding_digest);
    }
    witness.reviewBindings = bindings.sort();
  }
  const missingSatisfiers = reasons.map(r => String(r.category));
  return reasons.length ? { verdict: "UNSAT", witness: null, missingSatisfiers, reasons } : { verdict: "SAT", witness, missingSatisfiers: [], reasons: [] };
}
export async function recordFormalCompliancePredicate(input: { predicateId: PredicateId; observationIds: string[]; scope: string; governanceRunId?: string }, owner: string): Promise<(FormalCompliancePredicateReceipt & { witness?: Record<string, unknown> | null; reasons?: Record<string, unknown>[]; observationIds?: string[]; scope?: string }) | null> {
  const result = await evaluateStoredPredicate(input, owner); const spec = PREDICATE_LIBRARY[input.predicateId]; const issuedAt = new Date().toISOString();
  const predicateHash = digest(spec); const witnessHash = result.witness ? digest(result.witness) : "UNSAT";
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${FCPR_LOCK_KEY})`);
    const prev = await tx.select().from(formalCompliancePredicateReceiptsTable).orderBy(desc(formalCompliancePredicateReceiptsTable.fcprSerial)).limit(1);
    const prevTag = prev[0]?.fcprTag ?? GENESIS_FCPR_TAG, serial = (prev[0]?.fcprSerial ?? 0) + 1, k = key();
    const payload = { contract: "GP-COMPLIANCE-EVIDENCE/v1", predicateId: input.predicateId, predicateHash, observationIds: input.observationIds, scope: input.scope, governanceRunId: input.governanceRunId ?? null, governanceEvidenceDigest: (result.witness as any)?.governance?.evidenceDigest ?? null, reviewBinding: (result.witness as any)?.reviewBindings ?? [], verdict: result.verdict, witness: result.witness, reasons: result.reasons, issuedAt, prevFcprTag: prevTag };
    const payloadJson = canonicalJson(payload);
    const fcprTag = k ? tag(k, [payloadJson]) : null;
    const values: any = { fcprSerial: serial, predicateId: input.predicateId, predicateHash, chainReceiptIds: JSON.stringify(input.observationIds), z3Verdict: result.verdict, witnessHash, missingSatisfiers: JSON.stringify(result.reasons), fcprTag, prevFcprTag: prevTag, keyed: !!k, issuedAt, ownerActor: owner, observationIds: JSON.stringify(input.observationIds), scope: input.scope, governanceRunId: input.governanceRunId ?? null, governanceEvidenceDigest: (result.witness as any)?.governance?.evidenceDigest ?? null, humanOversightTag: ((result.witness as any)?.reviewBindings ?? []).join(","), witnessJson: result.witness ? canonicalJson(result.witness) : null, reasonJson: canonicalJson(result.reasons), receiptPayloadJson: payloadJson };
    const inserted = await (tx.insert(formalCompliancePredicateReceiptsTable).values(values) as any).returning();
    return inserted[0] ? { ...inserted[0], witness: result.witness, reasons: result.reasons, observationIds: input.observationIds, scope: input.scope } : null;
  });
}
export async function getFcprChain(limit = 50): Promise<FormalCompliancePredicateReceipt[]> { return db.select().from(formalCompliancePredicateReceiptsTable).orderBy(desc(formalCompliancePredicateReceiptsTable.fcprSerial)).limit(limit); }