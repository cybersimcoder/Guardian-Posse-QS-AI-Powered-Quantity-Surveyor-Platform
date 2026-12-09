/**
 * Opt-in real canonical-store software test. No HTTP listener/native provider.
 * Synthetic operator tokens are NOT evidence of a real human review.
 * Preflight and connected-server identity checks precede ALL database writes.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import child from "node:child_process";
import { assertGovernorTestDatabase, governorTestPreflight } from "../../scripts/guardian-governor-test-isolation.js";

const enabled = process.env.GP_PCM_CANONICAL_TESTS === "1";
describe.runIf(enabled)("real disposable canonical approval → host component → canonical evidence", () => {
  let pool: typeof import("@workspace/db").pool;
  let core: import("../services/pcmRoundTripSandbox.js").PcmRoundTripSandbox;
  let routes: any, approvals: any, admin: string, nonAdmin: string, directory: string;
  let requireAuth: typeof import("../middleware/security.js").requireAuth;
  const saved = new Map(["SESSION_SECRET", "GOVERNANCE_TEST_SIGNING_KEY"]
    .map(name => [name, process.env[name]]));
  beforeAll(async () => {
    await governorTestPreflight(); // No ordinary app DB imports before this guard.
    ({ pool } = await import("@workspace/db"));
    const target = await assertGovernorTestDatabase(pool);
    const listener = await pool.query("SELECT current_setting('listen_addresses') AS addresses");
    expect(listener.rows[0].addresses).toBe(""); // Actual server has no TCP listener.
    process.env.SESSION_SECRET = randomBytes(32).toString("hex");
    process.env.GOVERNANCE_TEST_SIGNING_KEY = randomBytes(32).toString("hex");
    // Minimal actual schema for this path, not a mock authority implementation.
    await pool.query(`CREATE TABLE IF NOT EXISTS qs_audit_logs (
      id SERIAL PRIMARY KEY, created_at TIMESTAMP NOT NULL DEFAULT now(),
      event_type TEXT NOT NULL, user_email TEXT, ip_address TEXT, user_agent TEXT,
      method TEXT, path TEXT, status_code INTEGER, latency_ms INTEGER, metadata JSONB
    )`);
    directory = fs.mkdtempSync(path.join(target.dataDirectory, "pcm-component-"));
    const module = await import("./pcm-roundtrip-sandbox.js");
    const { PcmRoundTripSandbox } = await import("../services/pcmRoundTripSandbox.js");
    const { appendGovernanceAction } = await import("../lib/governance-action.js");
    core = new PcmRoundTripSandbox(directory, module.readCanonicalRoundTripApproval, module.roundTripRuntimeIdentity);
    routes = module.createPcmRoundTripRouter({ broker: () => core, intake: appendGovernanceAction });
    approvals = (await import("./governance-actions.js")).default;
    const security = await import("../middleware/security.js");
    const { generateToken } = security;
    requireAuth = security.requireAuth;
    admin = generateToken("synthetic-reviewer@example.invalid", true);
    nonAdmin = generateToken("synthetic-viewer@example.invalid", false);
    for (const key of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
      vi.spyOn(child, key).mockImplementation(() => { throw Error("PROVIDER_PROCESS_DENIED"); });
    vi.stubGlobal("fetch", () => { throw Error("HTTP_NETWORK_DENIED"); });
  });
  afterAll(async () => {
    vi.restoreAllMocks(); vi.unstubAllGlobals();
    core?.close();
    if (directory) fs.rmSync(directory, { recursive: true, force: true });
    await pool?.end();
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  });
  async function invoke(router: any, route: string, body: object, token = admin, id?: string) {
    const req: any = { method: "POST", body, params: { id },
      headers: { authorization: `Bearer ${token}` }, ip: "127.0.0.1",
      socket: { remoteAddress: "127.0.0.1" }, path: route };
    let status = 200, value: any, sent = false;
    const res: any = { status: (code: number) => { status = code; return res; },
      json: (data: unknown) => { value = data; sent = true; return res; } };
    // index.ts mounts canonical governance-actions behind protectedRouter's
    // requireAuth. Exercise that real layer, never inject verified claims.
    if (router === approvals) {
      let authenticated = false;
      requireAuth(req, res, () => { authenticated = true; });
      if (!authenticated) return { status, value };
    }
    for (const layer of router.stack) {
      if (sent) break;
      if (!layer.route) {
        let advanced = false; await layer.handle(req, res, () => { advanced = true; });
        if (!advanced) break;
      } else if (layer.route.path === route && layer.route.methods.post) {
        await layer.route.stack[0].handle(req, res); break;
      }
    }
    return { status, value };
  }
  async function request() {
    const result = await invoke(routes, "/jobs", { inputBase64: Buffer.from("public canonical-store fixture ".repeat(20)).toString("base64") });
    expect(result.status).toBe(202); return result.value;
  }
  async function approve(job: any) {
    const decision = await invoke(approvals, "/approve", { actionId: job.job.id });
    expect(decision.status).toBe(200);
    const bound = await invoke(routes, "/jobs/:id/authorize",
      { approvalReference: decision.value.approvalReference }, admin, job.job.id);
    expect(bound.status).toBe(200); return decision.value;
  }
  it("uses actual canonical records, signed chain and middleware through an idempotent terminal receipt", async () => {
    const job = await request();
    expect((await invoke(routes, "/jobs/:id/run", {}, admin, job.job.id)).status).toBe(409);
    expect((await invoke(approvals, "/approve", { actionId: job.job.id }, nonAdmin)).status).toBe(403);
    await approve(job);
    const run = await invoke(routes, "/jobs/:id/run", {}, admin, job.job.id);
    expect(run.status).toBe(200);
    expect(run.value.verification.status).toBe("HOST_COMPONENT_VERIFIED");
    const first = await invoke(routes, "/jobs/:id/publish-evidence", {}, admin, job.job.id);
    const repeated = await invoke(routes, "/jobs/:id/publish-evidence", {}, admin, job.job.id);
    expect(first.status).toBe(200); expect(repeated.status).toBe(200);
    expect(repeated.value).toMatchObject({ canonicalReceiptId: first.value.canonicalReceiptId, replayed: true });
    expect((await invoke(routes, "/jobs/:id/run", {}, admin, job.job.id)).status).toBe(409);
    const { verifyGovernanceChain } = await import("../lib/governance-action.js");
    expect((await verifyGovernanceChain()).valid).toBe(true);
    const result = await pool.query(`SELECT metadata FROM qs_audit_logs
      WHERE metadata -> 'governance' ->> 'requestId' = $1`, [first.value.reference]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].metadata.governance.context).toMatchObject({
      classification: "HOST_COMPONENT_LOCAL_INTEGRITY_ONLY", nativeRtosDispatch: false, productionReady: false,
    });
    expect(JSON.stringify(result.rows)).not.toContain("encodedBase64");
    expect(JSON.stringify(result.rows)).not.toContain("inputBase64");
  });
  it("local revoke still wins after a real canonical approval", async () => {
    const job = await request(); await approve(job);
    expect((await invoke(routes, "/jobs/:id/revoke", {}, admin, job.job.id)).value.status).toBe("REVOKED");
    expect((await invoke(routes, "/jobs/:id/run", {}, admin, job.job.id)).status).toBe(409);
    expect(core.inspect(job.job.id)?.state).toBe("REVOKED");
  });
  it("reads actual keyed canonical approval/admission/result and requires a distinct transfer decision", async () => {
    // Actual PostgreSQL and actual API-session middleware; actor is still a synthetic fixture.
    const pending = await request(); await approve(pending);
    const jobId = pending.job.id;
    expect((await invoke(routes, "/jobs/:id/run", {}, admin, jobId)).status).toBe(200);
    const publication = await invoke(routes, "/jobs/:id/publish-evidence", {}, admin, jobId);
    expect(publication.status).toBe(200);
    const { generateKeyPairSync } = await import("node:crypto");
    const { NucleusEnrollment } = await import("../services/verigateNucleusEnrollment.js");
    const { canonicalNucleusReader } = await import("../services/verigateNucleusCanonical.js");
    const { requestCanonicalTransferReview } = await import("../services/verigateNucleusOperational.js");
    const { signBody } = await import("../services/verigateNucleusContract.js");
    const issuer = generateKeyPairSync("ed25519");
    const keys = (["source", "receiver", "authority"] as const).map(purpose => ({
      id: `${purpose}-test`, purpose, validFrom: 1, validUntil: null, revoked: false,
      publicKey: generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "pem" }).toString(),
    }));
    const body = {
      schema: "gp.verigate.nc2-host.enrollment.v1", owner: "TEST-owner", workspace: "TEST-workspace", source: "TEST-mac",
      requester: "synthetic-reviewer@example.invalid", receiver: "TEST-receiver",
      receiverEndpoint: "https://receiver.example.invalid/nc2", authorityEndpoint: "https://authority.example.invalid/history",
      issuerKeyId: "TEST-admin", approvedBy: "TEST-admin", approvedAt: 1,
      approvalReference: "TEST-only-enrollment", generation: 1, previousDigest: null, keys,
    };
    const trust = new NucleusEnrollment({ body, signature: signBody(body, issuer.privateKey) },
      { id: "TEST-admin", publicKey: issuer.publicKey });
    const { readCanonicalRoundTripRecord } = await import("./pcm-roundtrip-sandbox.js");
    const { appendGovernanceAction } = await import("../lib/governance-action.js");
    const reader = await canonicalNucleusReader(core, trust, readCanonicalRoundTripRecord);
    const expected = await reader(body.workspace, body.source, jobId);
    expect(expected.transfer).toBeNull();
    const review = await requestCanonicalTransferReview({
      jobId, actor: body.requester, enrollment: trust, broker: core, intake: appendGovernanceAction,
    });
    expect((await reader(body.workspace, body.source, jobId)).transfer).toBeNull();
    expect((await invoke(approvals, "/approve", { actionId: review.actionId }, nonAdmin)).status).toBe(403);
    const approval = await invoke(approvals, "/approve", { actionId: review.actionId });
    expect(approval.status).toBe(200);
    const granted = await reader(body.workspace, body.source, jobId);
    expect(granted.transfer).toMatchObject({
      actionId: review.actionId, approvalReference: approval.value.approvalReference,
      approvedBy: body.requester, evidenceDigest: review.evidenceDigest,
    });
    await expect(reader("wrong-workspace", body.source, jobId)).rejects.toThrow("owner_workspace_source_not_enrolled");
    const alternate = { ...body, requester: "different-owner@example.invalid" };
    const other = new NucleusEnrollment({ body: alternate, signature: signBody(alternate, issuer.privateKey) },
      { id: "TEST-admin", publicKey: issuer.publicKey });
    await expect((await canonicalNucleusReader(core, other, readCanonicalRoundTripRecord))(
      body.workspace, body.source, jobId)).rejects.toThrow("job_owner_not_enrolled");
    // Destroy only disposable DB evidence, then restore exactly; a digest label is not a valid MAC.
    const rowId = publication.value.canonicalReceiptId;
    const { rows } = await pool.query("SELECT metadata FROM qs_audit_logs WHERE id=$1", [rowId]);
    try {
      await pool.query(`UPDATE qs_audit_logs SET metadata=jsonb_set(
        metadata, '{governance,evidenceHashes}', '[]'::jsonb) WHERE id=$1`, [rowId]);
      await expect(reader(body.workspace, body.source, jobId)).rejects.toThrow();
    } finally {
      await pool.query("UPDATE qs_audit_logs SET metadata=$1::jsonb WHERE id=$2", [JSON.stringify(rows[0].metadata), rowId]);
    }
    expect((await invoke(routes, "/jobs/:id/run", {}, admin, jobId)).status).toBe(409);
  });
  it("rejects both payload substitution and signed-metadata tampering before consumption", async () => {
    const job = await request(); const decision = await approve(job);
    const { rows } = await pool.query("SELECT metadata FROM qs_audit_logs WHERE id=$1", [decision.governanceReceiptId]);
    try {
      for (const [field, value] of [
        [["governance", "payloadHashes", "pcmJob"], "b".repeat(64)],
        // Keep the job/approval bindings intact: only the real chain MAC check
        // can detect this unrelated signed-field modification.
        [["governance", "actor"], "tampered-actor@example.invalid"],
      ] as const) {
        await pool.query(`UPDATE qs_audit_logs SET metadata=jsonb_set(
          $1::jsonb, $2::text[], to_jsonb($3::text)) WHERE id=$4`,
        [JSON.stringify(rows[0].metadata), field, value, decision.governanceReceiptId]);
        expect((await invoke(routes, "/jobs/:id/run", {}, admin, job.job.id)).status).toBe(409);
        expect(core.inspect(job.job.id)?.state).toBe("APPROVED");
      }
    } finally {
      await pool.query("UPDATE qs_audit_logs SET metadata=$1::jsonb WHERE id=$2",
        [JSON.stringify(rows[0].metadata), decision.governanceReceiptId]);
    }
  });
});
