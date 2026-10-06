import { Router } from "express";
import { pool } from "@workspace/db";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { clerkClient } from "@clerk/express";
import { requireAuth } from "../middleware/security.js";
import { buildStagedPosturePack, makeCandidate, reviewCandidate, type LearningCandidate } from "../services/governedLearning.js";
import { canonicalJson } from "../lib/sovereignPackage.js";
import { sovereignPackageManifest } from "../lib/sovereignPackage.js";
import { runGovernedCompressionTrial } from "../services/governedCompression.js";
import { z } from "zod";
import { isolatedLocalHubSession, requireEvidenceAdministrator, canReviewHubEvidence } from "../middleware/localHubSession.js";
import { readHubAgentEvents, verifyHubAgentEvent } from "../services/hubAgentEvidence.js";
import { appendLearningLedger } from "../services/hubLearningLedger.js";

export const governedLearningRouter = Router();
const learningHandlers = Router();
governedLearningRouter.use("/governed-learning", requireAuth, learningHandlers);
governedLearningRouter.use("/platform/hub-governor/learning", isolatedLocalHubSession, (req, res, next) => {
  if (req.path.endsWith("/import-preparation")) return res.status(404).json({ error: "Native preparation import is not enabled by this update" });
  next();
}, learningHandlers);
const execFileAsync = promisify(execFile);
let censusCache: { expiresAt: number; value: Record<string, unknown> } | null = null;
let ready: Promise<void> | undefined;
function ensureTables() {
  ready ??= pool.query(`CREATE TABLE IF NOT EXISTS governed_learning_candidates (
    candidate_id TEXT PRIMARY KEY, owner_scope TEXT NOT NULL, source_class TEXT NOT NULL, source_type TEXT NOT NULL, source_id TEXT NOT NULL,
    evidence_refs JSONB NOT NULL, evidence_status TEXT NOT NULL DEFAULT 'hash-recorded',
    data_hash TEXT, config_hash TEXT, model_hash TEXT, source_digest TEXT NOT NULL, disposition TEXT NOT NULL,
    review_record JSONB, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
    ALTER TABLE governed_learning_candidates ADD COLUMN IF NOT EXISTS evidence_status TEXT NOT NULL DEFAULT 'hash-recorded';
    CREATE INDEX IF NOT EXISTS governed_learning_candidates_owner_idx ON governed_learning_candidates(owner_scope, updated_at DESC);
    CREATE TABLE IF NOT EXISTS governed_learning_posture_packs (
    pack_id TEXT PRIMARY KEY, owner_scope TEXT NOT NULL, candidate_id TEXT NOT NULL, target_id TEXT NOT NULL, manifest_json JSONB NOT NULL,
    linked_preparation_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS governed_learning_posture_packs_owner_idx ON governed_learning_posture_packs(owner_scope, created_at DESC);
    CREATE TABLE IF NOT EXISTS governed_compression_trials (
    trial_id TEXT PRIMARY KEY, owner_scope TEXT NOT NULL, pack_id TEXT NOT NULL, report_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now());
     CREATE INDEX IF NOT EXISTS governed_compression_trials_owner_idx ON governed_compression_trials(owner_scope, created_at DESC);`).then(() => undefined)
       .catch(error => { ready = undefined; throw error; });
  return ready;
}
const owner = (req: any) => {
  if (req.platformUserId) return `platform:${req.platformUserId}`;
  if (typeof req.verifiedEmail !== "string" || !req.verifiedEmail) throw new Error("Verified owner identity is required");
  return req.verifiedEmail;
};
async function legalPrincipalScopes(ownerScope: string): Promise<string[]> {
  const principals = new Set([ownerScope]);
  if (ownerScope.startsWith("platform:")) return [...principals];
  try {
    const users = await clerkClient.users.getUserList({ emailAddress: [ownerScope], limit: 20 });
    for (const user of users.data) principals.add(user.id);
  } catch {
    // Clerk is optional in offline/customer deployments; the verified email remains canonical there.
  }
  return [...principals].sort();
}
async function readBundleCensus(): Promise<Record<string, unknown>> {
  if (censusCache && censusCache.expiresAt > Date.now()) return censusCache.value;
  const candidates = [
    resolve(process.cwd(), "scripts/bundle-census.mjs"),
    resolve(process.cwd(), "../../scripts/bundle-census.mjs"),
  ];
  const script = candidates.find(existsSync);
  if (!script) {
    return { state: "unavailable", observedAt: null, reason: "The read-only bundle census command is not present on this host." };
  }
  try {
    const workspace = resolve(script, "../..");
    const roots = [
      "artifacts/guardian-qs/dist",
      "artifacts/api-server/dist",
      "artifacts/lsoa-desktop-agent/dist",
      "deploy/airgap/dist",
      "scripts/offline",
      "scripts/spiderclaw-pi/dist",
    ];
    const { stdout } = await execFileAsync(
      process.execPath,
      [script, ...roots.flatMap(root => ["--root", root])],
      { cwd: workspace, timeout: 30_000, maxBuffer: 4 * 1024 * 1024 },
    );
    const value = {
      state: "observed",
      observedAt: new Date().toISOString(),
      report: JSON.parse(stdout),
    };
    censusCache = { expiresAt: Date.now() + 5 * 60_000, value };
    return value;
  } catch {
    return { state: "unavailable", observedAt: null, reason: "The read-only bundle census could not be completed on this host." };
  }
}
function publicCandidate(row: any): LearningCandidate {
  const candidate = makeCandidate({ ownerScope: row.owner_scope, sourceClass: row.source_class, sourceType: row.source_type, sourceId: row.source_id,
    evidenceStatus: row.evidence_status ?? "hash-recorded",
    evidenceRefs: row.evidence_refs ?? [], dataHash: row.data_hash, configHash: row.config_hash, modelHash: row.model_hash,
    disposition: row.disposition, reviewRecord: row.review_record });
  return { ...candidate, candidateId: row.candidate_id, sourceDigest: row.source_digest };
}
async function derive(ownerScope: string) {
  const legalPrincipals = await legalPrincipalScopes(ownerScope);
  const sources: Array<{ source: string; state: "available" | "unavailable" }> = [];
  const read = async (source: string, sql: string, params: unknown[]) => {
    try {
      const result = await pool.query(sql, params);
      sources.push({ source, state: "available" });
      return result;
    } catch {
      sources.push({ source, state: "unavailable" });
      return { rows: [] as any[] };
    }
  };
  const [runs, feedback, governance, packages, preparations] = await Promise.all([
     read("legal-verify", `SELECT run_id, input_hash, output_hash, grounding_hash, bundle_root FROM legal_verify_runs WHERE created_by=ANY($1::text[])`, [legalPrincipals]),
     read("feedback", `SELECT fbr_serial, run_id, feedback_summary_hash, fbr_tag, keyed FROM feedback_binding_receipts WHERE submitted_by=$1`, [ownerScope]),
     read("governance", `SELECT r.run_id, r.terminal_hash, r.terminal_verified, gr.receipt_id, gr.input_hash, gr.output_hash
      FROM gpcr_governance_runs r LEFT JOIN gpcr_governance_receipts gr ON gr.run_id=r.run_id
      WHERE r.owner_actor=$1 ORDER BY r.run_id, gr.step_index`, [ownerScope]),
     read("package-runs", `SELECT run_id, scope_digest, receipt_json FROM sovereign_package_runs WHERE owner_scope=$1`, [ownerScope]),
     read("model-preparations", `SELECT preparation_id, request_json, receipt_json FROM sovereign_model_preparations WHERE owner_scope=$1`, [ownerScope]),
  ]);
  const governanceByRun = new Map<string, any[]>();
  for (const row of governance.rows) {
    const grouped = governanceByRun.get(String(row.run_id)) ?? [];
    grouped.push(row);
    governanceByRun.set(String(row.run_id), grouped);
  }
  let hubEvents: any[] = [];
  if (ownerScope.startsWith("platform:")) {
    try { hubEvents = await readHubAgentEvents(ownerScope); sources.push({ source: "hub-diagnostics", state: "available" }); }
    catch { sources.push({ source: "hub-diagnostics", state: "unavailable" }); }
  }
  const latest = new Set<string>();
  const hubCandidates = hubEvents.flatMap(event => {
    const agentId = event.metadata?.agentId;
    if (typeof agentId !== "string" || latest.has(agentId)) return [];
    latest.add(agentId);
    const check = verifyHubAgentEvent(event);
    if (!check || check.status !== "passed") return [];
    return [makeCandidate({
      ownerScope, sourceClass: "hub-diagnostic", sourceType: "hivemind_bounded_check",
      sourceId: `${check.runId}:${check.agentId}`, evidenceStatus: "receipt-recorded",
      evidenceRefs: [event.metadata.receiptId], dataHash: check.inputDigest,
      configHash: null, modelHash: null,
    })];
  });
  const candidates = [
    ...hubCandidates,
    ...runs.rows.map((r: any) => makeCandidate({ ownerScope, sourceClass: "verified-run", sourceType: "legal_verify_run", sourceId: r.run_id, evidenceStatus: "hash-recorded", evidenceRefs: [r.bundle_root, r.output_hash].filter(Boolean), dataHash: r.input_hash ?? null, configHash: r.grounding_hash ?? null, modelHash: null })),
    ...feedback.rows.map((r: any) => makeCandidate({ ownerScope, sourceClass: "feedback-receipt", sourceType: "feedback_binding_receipt", sourceId: String(r.fbr_serial), evidenceStatus: "receipt-recorded", evidenceRefs: [r.fbr_tag, r.run_id].filter(Boolean), dataHash: r.feedback_summary_hash ?? null, configHash: null, modelHash: null })),
    ...[...governanceByRun.entries()].map(([runId, rows]) => makeCandidate({
      ownerScope,
      sourceClass: "governance-run",
      sourceType: "gpcr_governance_run",
      sourceId: runId,
      evidenceStatus: rows[0]?.terminal_verified === true ? "cryptographically-verified" : "receipt-recorded",
      evidenceRefs: rows.flatMap(row => [row.terminal_hash, row.receipt_id, row.output_hash]).filter(Boolean),
      dataHash: rows[0]?.input_hash ?? null,
      configHash: rows[0]?.terminal_hash ?? null,
      modelHash: null,
    })),
    ...packages.rows.map((r: any) => makeCandidate({ ownerScope, sourceClass: "package-run", sourceType: "sovereign_package_run", sourceId: r.run_id, evidenceStatus: "receipt-recorded", evidenceRefs: [r.scope_digest].filter(Boolean), dataHash: null, configHash: r.scope_digest ?? null, modelHash: r.receipt_json?.modelSha256 ?? null })),
    ...preparations.rows.map((r: any) => makeCandidate({ ownerScope, sourceClass: "model-preparation", sourceType: "sovereign_model_preparation", sourceId: r.preparation_id, evidenceStatus: r.receipt_json?.integrity?.status === "verified" ? "cryptographically-verified" : "receipt-recorded", evidenceRefs: [r.receipt_json?.receiptDigest].filter(Boolean), dataHash: r.request_json?.corpusApproval?.corpusSha256 ?? null, configHash: r.request_json?.sourceScopeDigest ?? null, modelHash: r.receipt_json?.modelSha256 ?? r.receipt_json?.runtimeDigest ?? null })),
    ...sovereignPackageManifest.regulationPacks.map(pack => makeCandidate({ ownerScope, sourceClass: "curated-reference", sourceType: "regulation_pack_manifest", sourceId: pack.id, evidenceStatus: "curated-reference", evidenceRefs: [pack.metadataSha256, "contentSha256" in pack ? pack.contentSha256 : null].filter((v): v is string => !!v), dataHash: ("contentSha256" in pack ? pack.contentSha256 : null) ?? null, configHash: pack.metadataSha256, modelHash: null })),
  ];
  return { candidates, sources: sources.sort((a, b) => a.source.localeCompare(b.source)) };
}
learningHandlers.get("/candidates", async (req, res) => {
  try {
    await ensureTables(); const { candidates, sources } = await derive(owner(req));
    for (const c of candidates) await pool.query(`INSERT INTO governed_learning_candidates (candidate_id,owner_scope,source_class,source_type,source_id,evidence_refs,evidence_status,data_hash,config_hash,model_hash,source_digest,disposition,review_record)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(candidate_id) DO NOTHING`,
    [c.candidateId,c.ownerScope,c.sourceClass,c.sourceType,c.sourceId,JSON.stringify(c.evidenceRefs),c.evidenceStatus,c.dataHash,c.configHash,c.modelHash,c.sourceDigest,c.disposition,c.reviewRecord ? JSON.stringify(c.reviewRecord) : null]);
    const stored = await pool.query(`SELECT * FROM governed_learning_candidates WHERE owner_scope=$1 ORDER BY updated_at DESC LIMIT 100`, [owner(req)]);
    return res.json({ candidates: stored.rows.map(publicCandidate), sources });
  } catch { return res.status(503).json({ error: "Governed learning evidence is unavailable" }); }
});
learningHandlers.get("/posture-packs", async (req, res) => {
  try {
    await ensureTables();
    const result = await pool.query(
       `SELECT p.pack_id,p.candidate_id,p.target_id,p.manifest_json,p.linked_preparation_id,p.created_at,
          c.disposition AS current_candidate_disposition
        FROM governed_learning_posture_packs p LEFT JOIN governed_learning_candidates c
          ON c.candidate_id=p.candidate_id AND c.owner_scope=p.owner_scope
        WHERE p.owner_scope=$1 ORDER BY p.created_at DESC LIMIT 50`,
      [owner(req)],
    );
    return res.json({ packs: result.rows.map((row: any) => ({
      packId: row.pack_id,
      candidateId: row.candidate_id,
      targetId: row.target_id,
      linkedPreparationId: row.linked_preparation_id ?? null,
      createdAt: row.created_at,
      ...row.manifest_json,
       receiptState: "STAGED",
       currentCandidateDisposition: row.current_candidate_disposition ?? "unavailable",
       integrity: packIntegrity(row.manifest_json),
    })) });
  } catch {
    return res.status(503).json({ error: "Governed posture-pack evidence is unavailable" });
  }
});
learningHandlers.get("/compression-trials", async (req, res) => {
  try {
    await ensureTables();
    const result = await pool.query(
      `SELECT trial_id, pack_id, report_json, created_at
       FROM governed_compression_trials WHERE owner_scope=$1 ORDER BY created_at DESC LIMIT 50`,
      [owner(req)],
    );
    return res.json({ trials: result.rows.map((row: any) => ({
      trialId: row.trial_id,
      packId: row.pack_id,
      createdAt: row.created_at,
      ...row.report_json,
    })) });
  } catch {
    return res.status(503).json({ error: "Compression trial evidence is unavailable" });
  }
});
learningHandlers.get("/bundle-census", requireEvidenceAdministrator, async (_req, res) => {
  return res.json(await readBundleCensus());
});
learningHandlers.get("/targets", async (req, res) => {
  const permissions = { canReview: canReviewHubEvidence(req), canStage: canReviewHubEvidence(req) };
  try {
    const result = await pool.query(
      `SELECT target_id,key_fingerprint,status FROM sovereign_model_targets WHERE owner_scope=$1 AND status='ACTIVE' ORDER BY target_id LIMIT 100`,
      [owner(req)],
    );
    return res.json({ targets: result.rows.map(row => ({
      id: row.target_id, name: row.target_id, fingerprint: row.key_fingerprint, status: row.status,
    })), permissions, state: "available" });
  } catch {
    return res.json({ targets: [], permissions, state: "unavailable",
      reason: "Owner-bound target registry is unavailable. No target enrollment is inferred from Hub connection." });
  }
});
learningHandlers.post("/candidates/:id/review", requireEvidenceAdministrator, async (req, res) => {
  const input = z.object({
    disposition: z.enum(["approved-for-preparation", "rejected"]),
    reason: z.string().trim().max(1000).optional(),
    expectedDisposition: z.enum(["awaiting-review", "approved-for-preparation", "rejected", "not-evidence-of-correctness"]).optional(),
  }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "A valid review decision and optional bounded reason are required" });
  let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
  try {
    await ensureTables();
    client = await pool.connect();
    await client.query("BEGIN");
    const found = await client.query(`SELECT * FROM governed_learning_candidates WHERE candidate_id=$1 AND owner_scope=$2 FOR UPDATE`, [req.params.id, owner(req)]);
    if (!found.rows[0]) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Candidate not found" }); }
    if (input.data.expectedDisposition && found.rows[0].disposition !== input.data.expectedDisposition) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Candidate review changed. Refresh before deciding." });
    }
    const reviewed = reviewCandidate(publicCandidate(found.rows[0]), input.data.disposition, owner(req));
    reviewed.reviewRecord = { ...reviewed.reviewRecord, reviewedAt: new Date().toISOString(), reason: input.data.reason ?? null };
    await client.query(`UPDATE governed_learning_candidates SET disposition=$1, review_record=$2, updated_at=now() WHERE candidate_id=$3 AND owner_scope=$4`, [reviewed.disposition, JSON.stringify(reviewed.reviewRecord), req.params.id, owner(req)]);
    await appendLearningLedger(client, owner(req), "candidate_review", {
      candidateId: reviewed.candidateId, sourceDigest: reviewed.sourceDigest,
      previousDisposition: found.rows[0].disposition, review: reviewed.reviewRecord,
    });
    await client.query("COMMIT");
    return res.json({ candidate: reviewed });
  } catch {
    if (client) await client.query("ROLLBACK");
    return res.status(503).json({ error: "Review could not be saved with its workflow record" });
  } finally { client?.release(); }
});
learningHandlers.post("/posture-packs", requireEvidenceAdministrator, async (req, res) => {
  const input = z.object({ candidateId: z.string().min(1).max(160), targetId: z.string().min(1).max(160) }).strict().safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Select a candidate and an owner-bound target" });
  let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
  try {
    await ensureTables(); const scope = owner(req);
    client = await pool.connect(); await client.query("BEGIN");
    const candidate = await client.query(`SELECT * FROM governed_learning_candidates WHERE candidate_id=$1 AND owner_scope=$2 FOR UPDATE`, [input.data.candidateId, scope]);
    const target = await client.query(`SELECT target_id,owner_scope,key_fingerprint,status FROM sovereign_model_targets WHERE target_id=$1 AND owner_scope=$2 FOR SHARE`, [input.data.targetId, scope]);
    if (!candidate.rows[0] || !target.rows[0]) {
      await client.query("ROLLBACK"); return res.status(404).json({ error: "Candidate or owner-bound target not found" });
    }
    if (candidate.rows[0].disposition !== "approved-for-preparation" || target.rows[0].status !== "ACTIVE") {
      await client.query("ROLLBACK"); return res.status(409).json({ error: "Current preparation approval and an active enrolled target are required" });
    }
    const manifest = buildStagedPosturePack(publicCandidate(candidate.rows[0]), target.rows[0]);
    const packId = `glp_${manifest.canonicalStagedBytesHash.slice(0, 32)}`;
    const inserted = await client.query(`INSERT INTO governed_learning_posture_packs(pack_id,owner_scope,candidate_id,target_id,manifest_json) VALUES($1,$2,$3,$4,$5) ON CONFLICT(pack_id) DO NOTHING RETURNING pack_id`, [packId,scope,manifest.candidateId,manifest.targetId,JSON.stringify(manifest)]);
    if (inserted.rows.length) await appendLearningLedger(client, scope, "posture_pack_staged", { packId, manifest });
    const storedPack = await client.query(`SELECT manifest_json FROM governed_learning_posture_packs WHERE pack_id=$1 AND owner_scope=$2`, [packId, scope]);
    if (!storedPack.rows[0]) throw new Error("Staged pack readback failed");
    await client.query("COMMIT");
    return res.status(inserted.rows.length ? 201 : 200).json({ pack: { packId, ...storedPack.rows[0].manifest_json }, created: inserted.rows.length > 0 });
  } catch {
    if (client) await client.query("ROLLBACK");
    return res.status(503).json({ error: "Pack could not be staged with its workflow record" });
  } finally { client?.release(); }
});
learningHandlers.post("/posture-packs/:id/import-preparation", requireEvidenceAdministrator, async (req, res) => {
  try {
    await ensureTables(); const scope = owner(req);
    const pack = await pool.query(`SELECT * FROM governed_learning_posture_packs WHERE pack_id=$1 AND owner_scope=$2`, [req.params.id, scope]);
    if (!pack.rows[0]) return res.status(404).json({ error: "Posture pack not found" });
    const prep = await pool.query(`SELECT * FROM sovereign_model_preparations WHERE preparation_id=$1 AND owner_scope=$2 AND status = ANY($3::text[])`, [req.body?.preparationId, scope, ["CUSTOMIZED","TRAINED","ACTIVE"]]);
    const row = prep.rows[0]; const targetId = pack.rows[0].target_id;
    if (!row || row.request_json?.targetId !== targetId || row.receipt_json?.targetId !== targetId || row.receipt_json?.integrity?.status !== "verified") return res.status(400).json({ error: "A same-owner, same-target stored verified preparation receipt is required" });
    const candidate = await pool.query(`SELECT * FROM governed_learning_candidates WHERE candidate_id=$1 AND owner_scope=$2`, [pack.rows[0].candidate_id, scope]);
    const target = await pool.query(`SELECT target_id,owner_scope,key_fingerprint,status FROM sovereign_model_targets WHERE target_id=$1 AND owner_scope=$2`, [targetId, scope]);
    const receipt = row.receipt_json;
    const linkedEvidence = {
      receiptDigest: receipt.receiptDigest,
      modelOrRuntimeDigest: receipt.modelSha256 ?? receipt.runtimeDigest,
      receiptKeyFingerprint: receipt.receiptSignature.keyFingerprint,
      receiptSignatureSha256: createHash("sha256")
        .update(Buffer.from(receipt.receiptSignature.signature, "base64"))
        .digest("hex"),
    };
    const manifest = buildStagedPosturePack(
      publicCandidate(candidate.rows[0]),
      target.rows[0],
      { ...row, linkedEvidence },
    );
    await pool.query(`UPDATE governed_learning_posture_packs SET linked_preparation_id=$1, manifest_json=$2 WHERE pack_id=$3 AND owner_scope=$4`, [row.preparation_id,JSON.stringify(manifest),req.params.id,scope]);
    return res.json({ pack: { packId: req.params.id, ...manifest } });
  } catch (e) { return res.status(400).json({ error: e instanceof Error ? e.message : "Import failed" }); }
});
function packIntegrity(manifest: any): "checksum-verified" | "unverifiable" {
  if (!manifest || typeof manifest.canonicalStagedBytesHash !== "string") return "unverifiable";
  const { canonicalStagedBytesHash, ...staged } = manifest;
  return createHash("sha256").update(canonicalJson(staged)).digest("hex") === canonicalStagedBytesHash
    ? "checksum-verified" : "unverifiable";
}
learningHandlers.post("/posture-packs/:id/compression-trials", requireEvidenceAdministrator, async (req, res) => {
  let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
  try {
    await ensureTables();
    const scope = owner(req);
    client = await pool.connect(); await client.query("BEGIN");
    const located = await client.query(
       `SELECT pack_id,manifest_json,candidate_id FROM governed_learning_posture_packs
        WHERE pack_id=$1 AND owner_scope=$2`,
      [req.params.id, scope],
    );
    if (!located.rows[0]) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Posture pack not found" }); }
    // Match staging lock order: candidate before pack. Re-read the exact pack
    // under lock so a concurrent preparation update cannot change trial bytes.
    const approved = await client.query(
      `SELECT disposition FROM governed_learning_candidates WHERE candidate_id=$1 AND owner_scope=$2 FOR SHARE`,
      [located.rows[0].candidate_id, scope],
    );
    const pack = await client.query(
      `SELECT pack_id,manifest_json,candidate_id FROM governed_learning_posture_packs
       WHERE pack_id=$1 AND owner_scope=$2 FOR SHARE`, [req.params.id, scope],
    );
    if (!pack.rows[0] || pack.rows[0].candidate_id !== located.rows[0].candidate_id
        || approved.rows[0]?.disposition !== "approved-for-preparation"
        || packIntegrity(pack.rows[0].manifest_json) !== "checksum-verified") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Current preparation approval and intact staged-pack bytes are required" });
    }
    const report = runGovernedCompressionTrial({
      payloadClass: "gp-owned-posture-pack",
      canonicalPayload: canonicalJson(pack.rows[0].manifest_json),
    });
    if (report.roundTrip !== "passed" || !report.trialReceipt) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Nucleus compression round trip failed; no trial receipt was issued", report });
    }
    const inserted = await client.query(
      `INSERT INTO governed_compression_trials(trial_id, owner_scope, pack_id, report_json)
        VALUES($1,$2,$3,$4) ON CONFLICT(trial_id) DO NOTHING RETURNING trial_id`,
      [report.trialId, scope, pack.rows[0].pack_id, JSON.stringify(report)],
    );
    if (inserted.rows.length) await appendLearningLedger(client, scope, "posture_pack_compression_trial", {
      packId: pack.rows[0].pack_id, trialId: report.trialId,
      originalSha256: report.originalSha256, compressedSha256: report.compressedSha256,
      roundTrip: report.roundTrip, deliveryStatus: "NOT_DELIVERED",
    });
    await client.query("COMMIT");
    return res.status(201).json({ trial: { packId: pack.rows[0].pack_id, ...report } });
  } catch {
    if (client) await client.query("ROLLBACK");
    return res.status(503).json({ error: "Compression trial could not be saved with its workflow record" });
  } finally { client?.release(); }
});