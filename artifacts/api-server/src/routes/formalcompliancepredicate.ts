/** Evidence-backed FCPR administration.  Request bodies never select an actor. */
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { createHash } from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAdmin } from "../middleware/security.js";
import { PREDICATE_IDS, PREDICATE_LIBRARY, createObservation, reviewObservation, listObservations, evaluateStoredPredicate, recordFormalCompliancePredicate, getFcprChain } from "../services/formalCompliancePredicate.js";
const router: IRouter = Router();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const uuid = z.string().uuid();
const observation = z.object({
  framework: z.enum(["CMMC", "NIST-800-171"]), controlId: z.string().min(1).max(64),
  source: z.string().min(1).max(500), scope: z.string().min(1).max(500),
  capturedAt: z.string().datetime(), expiresAt: z.string().datetime(), contentDigest: digest,
  collectionMethod: z.string().min(1).max(160), status: z.enum(["observed", "not-observed", "error"]),
  evidenceArtifactId: uuid, governanceRunId: uuid, governanceEvidenceDigest: digest,
});
const predicate = z.object({ predicateId: z.enum(PREDICATE_IDS as [string, ...string[]]), observationIds: z.array(uuid).min(1).max(100), scope: z.string().min(1).max(500), governanceRunId: uuid.optional() });
function actor(req: any) { const a = req.verifiedEmail; return typeof a === "string" && a ? a : null; }
function invalid(res: any, parsed: any) { return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues }); }

router.post("/observations", requireAdmin, async (req, res) => {
  const parsed = observation.safeParse(req.body); const owner = actor(req); if (!owner) return res.status(401).json({ error: "verified_email_required" }); if (!parsed.success) return invalid(res, parsed);
  try { return res.status(201).json({ observation: await createObservation(owner, parsed.data) }); }
  catch (e) { return res.status(422).json({ error: e instanceof Error ? e.message : "observation_rejected" }); }
});
router.post("/observations/:id/review", requireAdmin, async (req, res) => {
  const parsed = z.object({ reviewState: z.enum(["accepted", "rejected"]) }).safeParse(req.body); const owner = actor(req);
  if (!owner) return res.status(401).json({ error: "verified_email_required" }); if (!parsed.success || !uuid.safeParse(req.params.id).success) return res.status(400).json({ error: "Invalid request" });
  try { const row = await reviewObservation(owner, String(req.params.id), parsed.data.reviewState); return row ? res.json({ observation: row }) : res.status(409).json({ error: "observation_not_pending_or_not_found" }); }
  catch (e) { return res.status(422).json({ error: e instanceof Error ? e.message : "review_rejected" }); }
});
router.get("/observations", requireAdmin, async (req, res) => { const owner = actor(req); if (!owner) return res.status(401).json({ error: "verified_email_required" }); const rows = await listObservations(owner); return res.json({ observations: rows, count: rows.length }); });
router.post("/dry-run", requireAdmin, async (req, res) => {
  const parsed = predicate.safeParse(req.body); const owner = actor(req); if (!owner) return res.status(401).json({ error: "verified_email_required" }); if (!parsed.success) return invalid(res, parsed);
  return res.json({ predicateId: parsed.data.predicateId, spec: PREDICATE_LIBRARY[parsed.data.predicateId], result: await evaluateStoredPredicate(parsed.data as any, owner) });
});
router.post("/", requireAdmin, async (req, res) => {
  const parsed = predicate.safeParse(req.body); const owner = actor(req); if (!owner) return res.status(401).json({ error: "verified_email_required" }); if (!parsed.success) return invalid(res, parsed);
  const receipt = await recordFormalCompliancePredicate(parsed.data as any, owner); return receipt ? res.status(201).json({ receipt, message: `FCPR-${receipt.fcprSerial}: evidence-backed ${receipt.z3Verdict}` }) : res.status(500).json({ error: "failed_to_record_fcpr" });
});
router.get("/receipts/:serial/export", requireAdmin, async (req, res) => {
  const owner = actor(req); const serial = Number(req.params.serial);
  if (!owner) return res.status(401).json({ error: "verified_email_required" });
  if (!Number.isSafeInteger(serial) || serial < 1) return res.status(400).json({ error: "invalid_receipt_serial" });
  const receipt = (await db.execute(sql`SELECT * FROM formal_compliance_predicate_receipts WHERE fcpr_serial=${serial} AND owner_actor=${owner} LIMIT 1`)).rows[0] as any;
  if (!receipt) return res.status(404).json({ error: "receipt_not_found" });
  const ids = JSON.parse(receipt.observation_ids ?? "[]");
  const observations = ids.length ? (await db.execute(sql`SELECT * FROM gp_compliance_observations WHERE owner_actor=${owner} AND id=ANY(${ids}::uuid[]) ORDER BY created_at`)).rows : [];
  const governance = receipt.governance_run_id ? (await db.execute(sql`SELECT run_id,status,terminal_hash,terminal_verified FROM gpcr_governance_runs WHERE run_id=${receipt.governance_run_id} AND owner_actor=${owner}`)).rows[0] : null;
  if (governance) (governance as any).evidence_projection = (await db.execute(sql`SELECT result FROM gpcr_governance_receipts WHERE run_id=${receipt.governance_run_id} AND step_id='evidence' LIMIT 1`)).rows[0] ? ((await db.execute(sql`SELECT result FROM gpcr_governance_receipts WHERE run_id=${receipt.governance_run_id} AND step_id='evidence' LIMIT 1`)).rows[0] as any).result : null;
  const exported: any = { contract: "GP-COMPLIANCE-EVIDENCE/v1", receipt, observations, governance, crosswalkVersion: "CROSSWALK/v1", trustBoundaries: { structuralOnly: true, artifactBytesAuthenticatedOffline: false, signerAuthenticatedOffline: false, complianceCertification: false }, warnings: ["Artifact bytes and signers are not authenticated by this portable structural export.", "This is not a compliance certification."] };
  const canonical = (v: any): string => v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(canonical).join(",")}]` : `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  return res.json({ ...exported, exportDigest: createHash("sha256").update(canonical(exported)).digest("hex") });
});
router.get("/chain", requireAdmin, async (_req, res) => res.json({ chain: await getFcprChain(100) }));
router.get("/library", requireAdmin, (_req, res) => res.json({ predicates: Object.values(PREDICATE_LIBRARY), contract: "GP-COMPLIANCE-OBSERVATION/v1" }));
export default router;