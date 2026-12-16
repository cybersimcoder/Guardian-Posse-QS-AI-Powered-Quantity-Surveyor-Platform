import { Router } from "express";
import { randomUUID, createPublicKey } from "node:crypto";
import { pool } from "@workspace/db";
import { requireAdmin, requireAuth, getUserEmail } from "../middleware/security.js";
import { DOGFOOD_ROLES, advanceLesson, buildSignedEvidence, canonicalJson, ensureDogfoodingSchema, evaluateRelease, sanitizeLearningRecord, sha256, verifyInstallerAttestation, verifySignedReview, verifyTrainingApproval } from "../services/sovereignDogfoodingGate.js";
import { resolveSovereignReleaseBinding } from "../lib/sovereignPackage.js";
import { resolveTrainingPackBinding } from "../services/fpeTrainingPackBinding.js";

export const sovereignDogfoodingRouter = Router();
// This router is composed unscoped before customer project routes.
sovereignDogfoodingRouter.use("/sovereign-dogfooding", requireAuth, requireAdmin);
const actor = (req: any) => getUserEmail(req) ?? "";
const id = () => randomUUID();
const validDigest = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
const keyExpiry = (value: unknown) => {
  if (typeof value !== "string") throw new Error("A bounded future key expiresAt is required");
  const expires = new Date(value), now = Date.now();
  if (!Number.isFinite(expires.getTime()) || expires.getTime() <= now || expires.getTime() > now + 366 * 24 * 60 * 60 * 1000) throw new Error("Key expiresAt must be in the future and no more than 366 days away");
  return expires;
};
const route = (fn: any) => async (req: any, res: any) => { try { await ensureDogfoodingSchema(); await fn(req, res); } catch (e: any) { res.status(400).json({ error: e.message ?? "Gate request failed" }); } };

sovereignDogfoodingRouter.get("/sovereign-dogfooding/releases", route(async (_req: any, res: any) => {
  res.json((await pool.query("SELECT * FROM sovereign_dogfood_releases ORDER BY created_at DESC")).rows);
}));
sovereignDogfoodingRouter.post("/sovereign-dogfooding/releases", route(async (req: any, res: any) => {
  const { packageId, componentId, version } = req.body ?? {};
  if (![packageId, componentId, version].every((v: unknown) => typeof v === "string" && v.length <= 160)) throw new Error("packageId, componentId, and version selector are required; caller digests are not accepted");
  const binding = resolveSovereignReleaseBinding(packageId, componentId, version);
  const releaseId = id();
  await pool.query("INSERT INTO sovereign_dogfood_releases(release_id,owner_email,package_id,component_id,version,artifact_digest,manifest_digest,source_descriptor) VALUES($1,$2,$3,$4,$5,$6,$7,$8)", [releaseId, actor(req), binding.packageId, binding.componentId, binding.version, binding.artifactDigest, binding.manifestDigest, binding.sourceDescriptor]);
  res.status(201).json({ releaseId, status: "NOT_READY", state: "OBSERVED" });
}));
sovereignDogfoodingRouter.get("/sovereign-dogfooding/releases/:releaseId", route(async (req: any, res: any) => {
  const status = await evaluateRelease(req.params.releaseId);
  res.json(status);
}));
sovereignDogfoodingRouter.post("/sovereign-dogfooding/releases/:releaseId/runs", route(async (req: any, res: any) => {
  const { runId, payload, signature, keyId } = req.body ?? {};
  if (typeof runId !== "string" || typeof signature !== "string" || typeof keyId !== "string") throw new Error("Existing run id and signed installer attestation are required");
  const client = await pool.connect();
  try {
    await client.query("BEGIN"); await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [req.params.releaseId]);
    const release = (await client.query<any>("SELECT * FROM sovereign_dogfood_releases WHERE release_id=$1 FOR UPDATE", [req.params.releaseId])).rows[0];
    if (!release) throw new Error("Release not found");
    const run = (await client.query<any>("SELECT * FROM sovereign_package_runs WHERE run_id=$1 AND owner_scope=$2 FOR UPDATE", [runId, actor(req)])).rows[0];
    if (!run || run.state !== "completed" || !run.receipt_json || !Array.isArray(run.included_component_ids) || !run.included_component_ids.includes(release.component_id)) throw new Error("Run must be an existing same-owner completed package/component run with a receipt");
    const key = (await client.query<any>("SELECT public_key,expires_at FROM sovereign_dogfood_installer_keys WHERE actor=$1 AND key_id=$2 AND revoked_at IS NULL AND expires_at>now()", [actor(req), keyId])).rows[0];
    if (!key) throw new Error("Installer key is not registered, belongs to another actor, or is revoked");
    const checked = verifyInstallerAttestation({ payload, signature, publicKey: key.public_key, actor: actor(req), keyId, release, run });
    if (new Date(payload.expiresAt) > new Date(key.expires_at)) throw new Error("Installer attestation expiry cannot outlive installer key");
    await client.query("INSERT INTO sovereign_dogfood_runs(release_id,run_id,receipt_digest,signed_receipt,installed_by,plan_digest,receipt_json,canonical_payload,signature,key_id,expires_at) VALUES($1,$2,$3,true,$4,$5,$6,$7,$8,$9,$10)", [req.params.releaseId, runId, checked.receiptDigest, actor(req), run.scope_digest, run.receipt_json, payload, signature, keyId, payload.expiresAt]);
    await client.query("COMMIT"); res.status(201).json({ linked: true, countsTowardReady: true });
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
}));
sovereignDogfoodingRouter.post("/sovereign-dogfooding/releases/:releaseId/observations", route(async (req: any, res: any) => {
  const record = sanitizeLearningRecord(req.body?.record);
  const digest = sha256(JSON.stringify(record));
  await pool.query("INSERT INTO sovereign_dogfood_observations(observation_id,release_id,record,record_digest,actor) VALUES($1,$2,$3,$4,$5)", [id(), req.params.releaseId, record, digest, actor(req)]);
  res.status(201).json({ state: "OBSERVED", recordDigest: digest });
}));
for (const [path, state] of [["reproduce", "REPRODUCED"], ["validate", "VALIDATED"], ["approve-training-lessons", "TRAINING_APPROVED"]] as const) {
  sovereignDogfoodingRouter.post(`/sovereign-dogfooding/releases/:releaseId/${path}`, route(async (req: any, res: any) => res.json(await advanceLesson(req.params.releaseId, actor(req), state))));
}
sovereignDogfoodingRouter.post("/sovereign-dogfooding/releases/:releaseId/reviews", route(async (req: any, res: any) => {
  const { payload, signature, keyId } = req.body ?? {};
  if (!keyId || typeof signature !== "string") throw new Error("Canonical signed review payload, signature, and registered key id are required");
  const release = (await pool.query<any>("SELECT * FROM sovereign_dogfood_releases WHERE release_id=$1", [req.params.releaseId])).rows[0];
  if (!release) throw new Error("Release not found");
  if (release.owner_email === actor(req)) throw new Error("Release owner cannot approve a role");
  if ((await pool.query("SELECT 1 FROM sovereign_dogfood_training WHERE release_id=$1 AND approval_actor=$2", [req.params.releaseId, actor(req)])).rowCount) throw new Error("Training approver cannot also satisfy a role");
  const key = (await pool.query<any>("SELECT public_key,expires_at FROM sovereign_dogfood_reviewer_keys WHERE actor=$1 AND key_id=$2 AND revoked_at IS NULL AND expires_at>now()", [actor(req), keyId])).rows[0];
  if (!key) throw new Error("Reviewer key is not registered, belongs to another actor, or is revoked");
  const checked = verifySignedReview({ payload, signature, publicKey: key.public_key, actor: actor(req), release });
  if (new Date(payload.expiresAt) > new Date(key.expires_at)) throw new Error("Review payload expiry cannot outlive reviewer key");
  const training = (await pool.query<any>("SELECT content_digest,model_identity,adapter_identity FROM sovereign_dogfood_training WHERE release_id=$1", [req.params.releaseId])).rows[0];
  const runs = (await pool.query<any>("SELECT receipt_digest FROM sovereign_dogfood_runs WHERE release_id=$1", [req.params.releaseId])).rows.map((r: any) => r.receipt_digest).sort();
  if (!training || payload.trainingContentDigest !== training.content_digest || payload.modelIdentity !== training.model_identity || payload.adapterIdentity !== training.adapter_identity ||
    !Array.isArray(payload.runDigests) || payload.runDigests.length !== runs.length || new Set(payload.runDigests).size !== runs.length || !payload.runDigests.every((d: string) => runs.includes(d))) throw new Error("Review digest bindings do not exactly match current run/training/model binding");
  const collision = await pool.query("SELECT role FROM sovereign_dogfood_reviews WHERE release_id=$1 AND actor=$2", [req.params.releaseId, actor(req)]);
  if (collision.rowCount) throw new Error("One actor may satisfy only one release role");
  await pool.query("INSERT INTO sovereign_dogfood_reviews(release_id,role,actor,approved,signature_valid,expires_at,review_digest,canonical_payload,signature,key_id) VALUES($1,$2,$3,$4,true,$5,$6,$7,$8,$9)",
    [req.params.releaseId, payload.role, actor(req), payload.verdict, payload.expiresAt, checked.digest, payload, signature, keyId]);
  res.status(201).json({ accepted: true });
}));
sovereignDogfoodingRouter.post("/sovereign-dogfooding/reviewer-keys", route(async (req: any, res: any) => {
  const { keyId, publicKey, expiresAt } = req.body ?? {};
  if (typeof keyId !== "string" || !/^[A-Za-z0-9._:-]{1,120}$/.test(keyId) || typeof publicKey !== "string") throw new Error("Valid reviewer key id and PEM public key required");
  const key = createPublicKey(publicKey); if (key.asymmetricKeyType !== "ed25519") throw new Error("Reviewer key must be Ed25519");
  const expires = keyExpiry(expiresAt);
  await pool.query("INSERT INTO sovereign_dogfood_reviewer_keys(actor,key_id,public_key,expires_at) VALUES($1,$2,$3,$4)", [actor(req), keyId, key.export({ type: "spki", format: "pem" }).toString(), expires]);
  res.status(201).json({ registered: true, keyId, expiresAt: expires.toISOString() });
}));
sovereignDogfoodingRouter.post("/sovereign-dogfooding/installer-keys", route(async (req: any, res: any) => {
  const { keyId, publicKey, expiresAt } = req.body ?? {};
  if (typeof keyId !== "string" || !/^[A-Za-z0-9._:-]{1,120}$/.test(keyId) || typeof publicKey !== "string") throw new Error("Valid installer key id and PEM public key required");
  const key = createPublicKey(publicKey); if (key.asymmetricKeyType !== "ed25519") throw new Error("Installer key must be Ed25519");
  const expires = keyExpiry(expiresAt);
  await pool.query("INSERT INTO sovereign_dogfood_installer_keys(actor,key_id,public_key,expires_at) VALUES($1,$2,$3,$4)", [actor(req), keyId, key.export({ type: "spki", format: "pem" }).toString(), expires]);
  res.status(201).json({ registered: true, keyId, expiresAt: expires.toISOString() });
}));
for (const kind of ["reviewer", "installer"] as const) sovereignDogfoodingRouter.post(`/sovereign-dogfooding/${kind}-keys/:keyId/revoke`, route(async (req: any, res: any) => {
  const client = await pool.connect(); let result;
  try {
    await client.query("BEGIN");
    const table = `sovereign_dogfood_${kind}_keys`;
    result = await client.query(`UPDATE ${table} SET revoked_at=now() WHERE actor=$1 AND key_id=$2 AND revoked_at IS NULL RETURNING key_id`, [actor(req), req.params.keyId]);
    if (!result.rowCount) throw new Error("Active key not found");
    const dependent = kind === "installer"
      ? await client.query("SELECT DISTINCT release_id FROM sovereign_dogfood_runs WHERE key_id=$1 ORDER BY release_id", [req.params.keyId])
      : await client.query("SELECT DISTINCT release_id FROM (SELECT release_id FROM sovereign_dogfood_reviews WHERE key_id=$1 UNION SELECT release_id FROM sovereign_dogfood_training WHERE key_id=$1) dependencies ORDER BY release_id", [req.params.keyId]);
    for (const row of dependent.rows) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [row.release_id]);
      await client.query("UPDATE sovereign_dogfood_releases SET status='BLOCKED',drift_reason=COALESCE(drift_reason,'Evidence signing key revoked'),updated_at=now() WHERE release_id=$1", [row.release_id]);
      await client.query("DELETE FROM sovereign_dogfood_bundles WHERE release_id=$1", [row.release_id]);
    }
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
  res.json({ revoked: true });
}));
sovereignDogfoodingRouter.post("/sovereign-dogfooding/releases/:releaseId/training", route(async (req: any, res: any) => {
  const { packId, modelIdentity, adapterIdentity = null, payload, signature, keyId } = req.body ?? {};
  if (typeof packId !== "string" || typeof modelIdentity !== "string" || modelIdentity.length > 160 || (adapterIdentity !== null && (typeof adapterIdentity !== "string" || adapterIdentity.length > 160)) || typeof signature !== "string" || typeof keyId !== "string") throw new Error("Pack id, bounded model/adapter identity, and signed independent approval are required");
  const release = (await pool.query<any>("SELECT * FROM sovereign_dogfood_releases WHERE release_id=$1", [req.params.releaseId])).rows[0];
  if (!release) throw new Error("Release not found"); if (release.owner_email === actor(req)) throw new Error("Release owner cannot approve training");
  if ((await pool.query("SELECT 1 FROM sovereign_dogfood_reviews WHERE release_id=$1 AND actor=$2", [req.params.releaseId, actor(req)])).rowCount) throw new Error("Role reviewer cannot also approve training");
  const pack = await resolveTrainingPackBinding(packId);
  const runDigests = (await pool.query<any>("SELECT receipt_digest FROM sovereign_dogfood_runs WHERE release_id=$1", [req.params.releaseId])).rows.map((r: any) => r.receipt_digest).sort();
  const candidate = { pack_id: pack.packId, pack_version: pack.packVersion, content_digest: pack.contentSha256, model_identity: modelIdentity, adapter_identity: adapterIdentity };
  const key = (await pool.query<any>("SELECT public_key,expires_at FROM sovereign_dogfood_reviewer_keys WHERE actor=$1 AND key_id=$2 AND revoked_at IS NULL AND expires_at>now()", [actor(req), keyId])).rows[0];
  if (!key) throw new Error("Training approver key is not registered, belongs to another actor, or is revoked");
  verifyTrainingApproval({ payload, signature, publicKey: key.public_key, actor: actor(req), release, training: candidate, runDigests });
  if (new Date(payload.expiresAt) > new Date(key.expires_at)) throw new Error("Training approval expiry cannot outlive approver key");
  await pool.query(`INSERT INTO sovereign_dogfood_training(release_id,pack_id,pack_version,content_digest,model_identity,adapter_identity,approved_by,approved_at,canonical_payload,signature,key_id,approval_actor,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,now(),$8,$9,$10,$7,$11) ON CONFLICT(release_id) DO UPDATE SET pack_id=$2,pack_version=$3,content_digest=$4,model_identity=$5,adapter_identity=$6,approved_by=$7,approved_at=now(),canonical_payload=$8,signature=$9,key_id=$10,approval_actor=$7,expires_at=$11`,
    [req.params.releaseId, pack.packId, pack.packVersion, pack.contentSha256, modelIdentity, adapterIdentity, actor(req), payload, signature, keyId, payload.expiresAt]);
  res.status(201).json({ bound: true, approved: true, packVersion: pack.packVersion, contentSha256: pack.contentSha256 });
}));
sovereignDogfoodingRouter.post("/sovereign-dogfooding/releases/:releaseId/drift", route(async (req: any, res: any) => {
  const reason = String(req.body?.reason ?? "").trim();
  if (!reason) throw new Error("A drift reason is required");
  await pool.query("UPDATE sovereign_dogfood_releases SET drift_reason=$2,status='BLOCKED',updated_at=now() WHERE release_id=$1", [req.params.releaseId, reason]);
  res.json({ status: "BLOCKED", reason });
}));
sovereignDogfoodingRouter.get("/sovereign-dogfooding/releases/:releaseId/evidence", route(async (req: any, res: any) => res.json(await buildSignedEvidence(req.params.releaseId))));