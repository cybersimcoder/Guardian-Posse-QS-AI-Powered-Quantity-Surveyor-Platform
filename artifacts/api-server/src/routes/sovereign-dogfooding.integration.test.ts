/**
 * PostgreSQL-backed trust-boundary test.  The ephemeral DB script is mandatory:
 * this suite never touches a developer/customer ledger.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

process.env.SESSION_SECRET = "dogfood-integration-only";
process.env.SOVEREIGN_CANONICAL_WORKSPACE_ROOT = resolve(process.cwd(), "../..");
process.env.SOVEREIGN_DOGFOOD_TEST_ALLOW_UNSIGNED_FIXTURE = "1";
const authority = generateKeyPairSync("ed25519");
process.env.SOVEREIGN_DOGFOOD_SIGNING_PRIVATE_KEY = authority.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
process.env.SOVEREIGN_DOGFOOD_SIGNING_KEY_ID = "test-export-key";

const componentId = "calculator-runtime", version = "1.0.0";
const owner = "owner@example.test", model = "model:test-v1", adapter = "adapter:test-v1";
let server: http.Server, base = "", token: (email: string) => string, canonical: (x: unknown) => string, sha: (x: string) => string;
let pool: any, releaseId = "", receiptDigest = "", artifactDigest = "", manifestDigest = "";
const installer = generateKeyPairSync("ed25519"), trainingApprover = generateKeyPairSync("ed25519");
const reviewKeys = new Map<string, ReturnType<typeof generateKeyPairSync>>();
const roles = ["BUILDER", "INSTALLER", "ADVERSARIAL", "EVIDENCE", "PRODUCT_BOUNDARY", "PLATFORM"];
const future = () => new Date(Date.now() + 3_600_000).toISOString();
const keyFuture = () => new Date(Date.now() + 7_200_000).toISOString();
async function call(path: string, method = "GET", body?: unknown, email = owner) {
  const response = await fetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${token(email)}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}
const pem = (pair: ReturnType<typeof generateKeyPairSync>) => pair.publicKey.export({ type: "spki", format: "pem" }).toString();
const signed = (payload: any, pair: ReturnType<typeof generateKeyPairSync>) => sign(null, Buffer.from(canonical(payload)), pair.privateKey).toString("base64");
async function deniedExport(id = releaseId) { expect((await call(`/sovereign-dogfooding/releases/${id}/evidence`)).status).toBe(400); }

beforeAll(async () => {
  if (!process.env.EPHEMERAL_DATABASE_TESTS) throw new Error("Run with scripts/test-with-ephemeral-db.sh");
  ({ pool } = await import("@workspace/db"));
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sovereign_package_runs(
      run_id TEXT PRIMARY KEY, owner_scope TEXT NOT NULL, state TEXT NOT NULL, mode TEXT NOT NULL,
      platform TEXT NOT NULL, architecture TEXT NOT NULL, requested_component_ids JSONB NOT NULL,
      included_component_ids JSONB NOT NULL, scope_digest TEXT NOT NULL, receipt_json JSONB
    );
    INSERT INTO fpe_regulation_packs(pack_id,domain,name,description,version,model_recommended,is_installed)
      VALUES('dogfood-test-pack','test','Dogfood Test','canonical fixture','1.0.0','model:test-v1',true)
      ON CONFLICT(pack_id) DO UPDATE SET version='1.0.0';
    DELETE FROM fpe_regulation_corpus WHERE pack_id='dogfood-test-pack';
    INSERT INTO fpe_regulation_corpus(pack_id,framework,section,title,content,domain,keywords)
      VALUES('dogfood-test-pack','TEST','1','Bounded evidence','Complete canonical training content','test','["bounded"]');
  `);
  const security = await import("../middleware/security.js"); token = email => security.generateToken(email, true);
  const service = await import("../services/sovereignDogfoodingGate.js"); canonical = service.canonicalJson; sha = service.sha256;
  const { sovereignDogfoodingRouter } = await import("./sovereign-dogfooding.js");
  const app = express(); app.use(express.json()); app.use(sovereignDogfoodingRouter);
  await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(async () => { if (server) await new Promise<void>(resolve => server.close(() => resolve())); });

describe("Sovereign dogfood gate - server-derived evidence", () => {
  it("rejects legacy caller assertions and invalid source/run evidence", async () => {
    expect((await call("/sovereign-dogfooding/releases", "POST", { packageId: componentId, artifactDigest: "a".repeat(64), manifestDigest: "b".repeat(64) })).status).toBe(400);
    const created = await call("/sovereign-dogfooding/releases", "POST", { packageId: componentId, componentId, version });
    expect(created.status).toBe(201); releaseId = created.body.releaseId;
    const release = (await pool.query("SELECT * FROM sovereign_dogfood_releases WHERE release_id=$1", [releaseId])).rows[0];
    artifactDigest = release.artifact_digest; manifestDigest = release.manifest_digest;
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/runs`, "POST", { runId: "missing", signedReceipt: true, receiptDigest: "a".repeat(64) })).status).toBe(400);
    for (const [runId, runOwner, state, included] of [
      ["wrong-owner", "other@example.test", "completed", [componentId]],
      ["nonterminal", owner, "running", [componentId]],
      ["wrong-component", owner, "completed", ["kojie-tools-calculator-library"]],
    ] as const) await pool.query("INSERT INTO sovereign_package_runs(run_id,owner_scope,state,mode,platform,architecture,requested_component_ids,included_component_ids,scope_digest,receipt_json) VALUES($1,$2,$3,'offline','linux','x86_64',$4,$4,$5,$6)", [runId, runOwner, state, JSON.stringify(included), sha(runId), { runId, state }]);
    for (const runId of ["wrong-owner", "nonterminal", "wrong-component"]) expect((await call(`/sovereign-dogfooding/releases/${releaseId}/runs`, "POST", { runId, payload: {}, signature: "bad", keyId: "none" })).status).toBe(400);
  });

  it("uses a real completed run, signed training approval and independent reviews to reach READY", async () => {
    const runId = "completed-real-run", planDigest = sha("real-plan"), receipt = { schema: "gp.sovereign-package-execution.receipt.v1", runId, state: "completed", componentResults: [{ componentId, status: "installed" }] };
    receiptDigest = sha(canonical(receipt));
    await pool.query("INSERT INTO sovereign_package_runs(run_id,owner_scope,state,mode,platform,architecture,requested_component_ids,included_component_ids,scope_digest,receipt_json) VALUES($1,$2,'completed','offline','linux','x86_64',$3,$3,$4,$5)", [runId, owner, JSON.stringify([componentId]), planDigest, receipt]);
    expect((await call("/sovereign-dogfooding/installer-keys", "POST", { keyId: "installer-key", publicKey: pem(installer), expiresAt: keyFuture() })).status).toBe(201);
    const attestation = { runId, planDigest, receiptDigest, packageId: componentId, componentId, manifestDigest, artifactDigest, actor: owner, keyId: "installer-key", issuedAt: new Date().toISOString(), expiresAt: future() };
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/runs`, "POST", { runId, payload: { ...attestation, receiptDigest: "f".repeat(64) }, signature: signed(attestation, installer), keyId: "installer-key" })).status).toBe(400);
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/runs`, "POST", { runId, payload: attestation, signature: signed(attestation, installer), keyId: "installer-key" })).status).toBe(201);
    await expect(call(`/sovereign-dogfooding/releases/${releaseId}/reproduce`, "POST", {})).resolves.toMatchObject({ status: 400 });
    const record = { scenarioId: "install", failureClass: "none", expectedBehavior: "bounded", observedBehavior: "bounded", boundedCause: "none", remediation: "retain", regressionTest: "integration", productBoundary: "component", evidenceRefs: [`sha256:${receiptDigest}`] };
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/observations`, "POST", { record })).status).toBe(201);
    for (const action of ["reproduce", "validate", "approve-training-lessons"]) expect((await call(`/sovereign-dogfooding/releases/${releaseId}/${action}`, "POST", {})).status).toBe(200);
    for (const bad of [{ ...record, prompt: "raw" }, { ...record, observedBehavior: "Bearer abcdefghijklmnopqrstuvwxyz" }, { ...record, evidenceRefs: ["url:https://u:p@x"] }]) expect((await call(`/sovereign-dogfooding/releases/${releaseId}/observations`, "POST", { record: bad })).status).toBe(400);
    expect((await call("/sovereign-dogfooding/reviewer-keys", "POST", { keyId: "training-key", publicKey: pem(trainingApprover), expiresAt: keyFuture() }, "trainer@example.test")).status).toBe(201);
    const binding = await (await import("../services/fpeTrainingPackBinding.js")).resolveTrainingPackBinding("dogfood-test-pack");
    const trainingPayload = { releaseId, actor: "trainer@example.test", verdict: true, packId: binding.packId, packVersion: binding.packVersion, contentDigest: binding.contentSha256, modelIdentity: model, adapterIdentity: adapter, artifactDigest, manifestDigest, runDigests: [receiptDigest], expiresAt: future() };
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/training`, "POST", { packId: binding.packId, modelIdentity: model, adapterIdentity: adapter, payload: trainingPayload, signature: signed(trainingPayload, trainingApprover), keyId: "training-key" }, owner)).status).toBe(400);
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/training`, "POST", { packId: binding.packId, modelIdentity: model, adapterIdentity: adapter, payload: trainingPayload, signature: signed(trainingPayload, trainingApprover), keyId: "training-key" }, "trainer@example.test")).status).toBe(201);
    for (const role of roles) {
      const email = `${role.toLowerCase()}@example.test`, pair = generateKeyPairSync("ed25519"); reviewKeys.set(role, pair);
      await call("/sovereign-dogfooding/reviewer-keys", "POST", { keyId: `review-${role}`, publicKey: pem(pair), expiresAt: keyFuture() }, email);
      const payload = { releaseId, actor: email, role, verdict: true, expiresAt: future(), artifactDigest, manifestDigest, trainingContentDigest: binding.contentSha256, modelIdentity: model, adapterIdentity: adapter, runDigests: [receiptDigest] };
      expect((await call(`/sovereign-dogfooding/releases/${releaseId}/reviews`, "POST", { payload, signature: signed(payload, pair), keyId: `review-${role}` }, email)).status).toBe(201);
    }
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}`)).body.status).toBe("READY");
    const evidence = await call(`/sovereign-dogfooding/releases/${releaseId}/evidence`); expect(evidence.status).toBe(200); expect(evidence.body.algorithm).toBe("Ed25519");
    await Promise.all([
      call(`/sovereign-dogfooding/releases/${releaseId}/evidence`),
      pool.query("UPDATE fpe_regulation_corpus SET content=content||' concurrent-drift' WHERE pack_id='dogfood-test-pack'"),
    ]);
    expect((await pool.query("SELECT status FROM sovereign_dogfood_releases WHERE release_id=$1", [releaseId])).rows[0].status).toBe("BLOCKED");
    expect((await pool.query("SELECT 1 FROM sovereign_dogfood_bundles WHERE release_id=$1", [releaseId])).rowCount).toBe(0);
    await pool.query("UPDATE fpe_regulation_corpus SET content='Complete canonical training content' WHERE pack_id='dogfood-test-pack'");
    await pool.query("UPDATE sovereign_dogfood_releases SET drift_reason=NULL,status='NOT_READY' WHERE release_id=$1", [releaseId]);
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}`)).body.status).toBe("READY");
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/evidence`)).status).toBe(200);
  });

  it("revalidates persisted evidence and blocks tampering, revocation, expiry, drift and unsigned sources", async () => {
    const checks: Array<[string, string, any[], string]> = [
      ["UPDATE sovereign_dogfood_runs SET signature='AAAA' WHERE release_id=$1", [releaseId] as any, [], "run"],
    ] as any;
    void checks;
    await pool.query("UPDATE sovereign_dogfood_reviews SET canonical_payload=jsonb_set(canonical_payload,'{modelIdentity}','\"tampered\"') WHERE release_id=$1 AND role='BUILDER'", [releaseId]);
    await deniedExport();
    await pool.query("UPDATE sovereign_dogfood_reviews SET canonical_payload=jsonb_set(canonical_payload,'{modelIdentity}','\"model:test-v1\"') WHERE release_id=$1 AND role='BUILDER'", [releaseId]);
    // Signature still authentic only for the original payload after exact restoration.
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}`)).body.status).toBe("READY");
    await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET revoked_at=now() WHERE key_id='review-BUILDER'");
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET revoked_at=NULL WHERE key_id='review-BUILDER'");
    await pool.query("UPDATE sovereign_dogfood_installer_keys SET revoked_at=now() WHERE key_id='installer-key'");
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_installer_keys SET revoked_at=NULL WHERE key_id='installer-key'");
    await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET revoked_at=now() WHERE key_id='training-key'");
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET revoked_at=NULL WHERE key_id='training-key'");
    await pool.query("UPDATE sovereign_dogfood_installer_keys SET expires_at=now()-interval '1 second' WHERE key_id='installer-key'");
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_installer_keys SET expires_at=now()+interval '2 hour' WHERE key_id='installer-key'");
    await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET expires_at=now()-interval '1 second' WHERE key_id='review-EVIDENCE'");
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET expires_at=now()+interval '2 hour' WHERE key_id='review-EVIDENCE'");
    await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET expires_at=now()-interval '1 second' WHERE key_id='training-key'");
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_reviewer_keys SET expires_at=now()+interval '2 hour' WHERE key_id='training-key'");
    await pool.query("UPDATE sovereign_dogfood_reviews SET expires_at=now()-interval '1 second' WHERE release_id=$1 AND role='PLATFORM'", [releaseId]);
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_reviews SET expires_at=(canonical_payload->>'expiresAt')::timestamptz WHERE release_id=$1 AND role='PLATFORM'", [releaseId]);
    await pool.query("UPDATE fpe_regulation_corpus SET content=content||' drift' WHERE pack_id='dogfood-test-pack'");
    expect((await pool.query("SELECT status FROM sovereign_dogfood_releases WHERE release_id=$1", [releaseId])).rows[0].status).toBe("BLOCKED");
    expect((await pool.query("SELECT 1 FROM sovereign_dogfood_bundles WHERE release_id=$1", [releaseId])).rowCount).toBe(0);
    await deniedExport(); await pool.query("UPDATE fpe_regulation_corpus SET content='Complete canonical training content' WHERE pack_id='dogfood-test-pack'");
    await pool.query("UPDATE sovereign_dogfood_releases SET manifest_digest=$2 WHERE release_id=$1", [releaseId, "0".repeat(64)]);
    await deniedExport(); await pool.query("UPDATE sovereign_dogfood_releases SET manifest_digest=$2 WHERE release_id=$1", [releaseId, manifestDigest]);
    const manifestPath = resolve(process.cwd(), "src/data/sovereign-package-manifest.json");
    const originalManifest = readFileSync(manifestPath);
    try { writeFileSync(manifestPath, Buffer.concat([originalManifest, Buffer.from("\n")])); await deniedExport(); }
    finally { writeFileSync(manifestPath, originalManifest); }
    const source = (await pool.query("SELECT source_descriptor FROM sovereign_dogfood_releases WHERE release_id=$1", [releaseId])).rows[0].source_descriptor;
    const artifactPath = resolve(process.cwd(), "../..", source.artifacts[0].path), originalArtifact = readFileSync(artifactPath);
    try { writeFileSync(artifactPath, Buffer.concat([originalArtifact, Buffer.from("drift")])); await deniedExport(); }
    finally { writeFileSync(artifactPath, originalArtifact); }
    process.env.SOVEREIGN_DOGFOOD_TEST_ALLOW_UNSIGNED_FIXTURE = "0"; await deniedExport(); process.env.SOVEREIGN_DOGFOOD_TEST_ALLOW_UNSIGNED_FIXTURE = "1";
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/drift`, "POST", { reason: "architect drift test" })).status).toBe(200);
    for (let i = 0; i < 2; i++) { expect((await call(`/sovereign-dogfooding/releases/${releaseId}`)).body.status).toBe("BLOCKED"); await deniedExport(); }
    await pool.query("UPDATE sovereign_dogfood_releases SET drift_reason=NULL,status='NOT_READY' WHERE release_id=$1", [releaseId]);
    expect((await call(`/sovereign-dogfooding/releases/${releaseId}/evidence`)).status).toBe(200);
    expect((await call("/sovereign-dogfooding/installer-keys/installer-key/revoke", "POST", {})).status).toBe(200);
    expect((await pool.query("SELECT status FROM sovereign_dogfood_releases WHERE release_id=$1", [releaseId])).rows[0].status).toBe("BLOCKED");
    expect((await pool.query("SELECT 1 FROM sovereign_dogfood_bundles WHERE release_id=$1", [releaseId])).rowCount).toBe(0);
    await deniedExport();
  });

  it("database uniqueness rejects concurrent cross-role/replay races", async () => {
    const email = "racer@example.test", pair = generateKeyPairSync("ed25519"), keyId = "race-key";
    await call("/sovereign-dogfooding/reviewer-keys", "POST", { keyId, publicKey: pem(pair), expiresAt: keyFuture() }, email);
    const common = { releaseId, actor: email, verdict: true, expiresAt: future(), artifactDigest, manifestDigest, trainingContentDigest: (await import("../services/fpeTrainingPackBinding.js").then(m => m.resolveTrainingPackBinding("dogfood-test-pack"))).contentSha256, modelIdentity: model, adapterIdentity: adapter, runDigests: [receiptDigest] };
    const send = (role: string) => { const payload = { ...common, role }; return call(`/sovereign-dogfooding/releases/${releaseId}/reviews`, "POST", { payload, signature: signed(payload, pair), keyId }, email); };
    const results = await Promise.all([send("BUILDER"), send("ADVERSARIAL")]);
    expect(results.every(result => result.status === 400)).toBe(true); // occupied roles cannot be replayed/reassigned
    await expect(pool.query("UPDATE sovereign_dogfood_reviews SET actor='trainer@example.test' WHERE release_id=$1 AND role='BUILDER'", [releaseId])).rejects.toThrow(/distinct/i);
    await expect(pool.query("UPDATE sovereign_dogfood_training SET approval_actor='builder@example.test' WHERE release_id=$1", [releaseId])).rejects.toThrow(/distinct/i);
    const seventhRace = await Promise.allSettled([
      pool.query("UPDATE sovereign_dogfood_reviews SET actor='seventh-race@example.test' WHERE release_id=$1 AND role='BUILDER'", [releaseId]),
      pool.query("UPDATE sovereign_dogfood_training SET approval_actor='seventh-race@example.test' WHERE release_id=$1", [releaseId]),
    ]);
    expect(seventhRace.filter(result => result.status === "rejected")).toHaveLength(1);
    await pool.query("UPDATE sovereign_dogfood_reviews SET actor='builder@example.test' WHERE release_id=$1 AND role='BUILDER'", [releaseId]).catch(() => undefined);
    await pool.query("UPDATE sovereign_dogfood_training SET approval_actor='trainer@example.test' WHERE release_id=$1", [releaseId]).catch(() => undefined);
  });
});