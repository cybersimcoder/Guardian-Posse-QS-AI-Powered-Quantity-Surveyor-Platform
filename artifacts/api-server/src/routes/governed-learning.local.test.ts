import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

const fixture = vi.hoisted(() => ({
  state: { candidates: [] as any[], packs: [] as any[], events: [] as any[], trials: [] as any[] },
  queries: [] as Array<{ sql: string; params: any[] }>, missingLegal: false, failLedger: false,
}));
vi.mock("@clerk/express", () => ({ clerkClient: { users: { getUserList: vi.fn(async () => ({ data: [] })) } } }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.get("x-test-owner")) return res.status(401).json({ error: "auth_required" });
    req.verifiedEmail = req.get("x-test-owner"); req.verifiedIsAdmin = req.get("x-test-admin") === "yes"; next();
  },
  requireAdmin: (req: any, res: any, next: any) => req.verifiedIsAdmin ? next() : res.status(403).json({ error: "admin_required" }),
  requirePlatformAuth: (req: any, res: any, next: any) => {
    if (!req.get("x-test-subject")) return res.status(401).json({ error: "platform_auth_required" });
    req.platformUserId = req.get("x-test-subject"); req.platformRole = req.get("x-test-role") ?? "viewer";
    req.verifiedEmail = "same-email-as-hosted@example.test"; next();
  },
}));
vi.mock("@workspace/db", () => {
  const query = async (state: typeof fixture.state, sql: string, params: any[] = []) => {
    fixture.queries.push({ sql, params });
    if (fixture.missingLegal && sql.includes("FROM legal_verify_runs")) throw new Error("missing optional source");
    if (sql.includes("SELECT * FROM governed_learning_candidates")) {
      const selected = sql.includes("candidate_id=$1")
        ? state.candidates.filter(c => c.candidate_id === params[0] && c.owner_scope === params[1])
        : state.candidates.filter(c => c.owner_scope === params[0]);
      return { rows: structuredClone(selected) };
    }
    if (sql.includes("INSERT INTO governed_learning_candidates")) {
      if (!state.candidates.some(c => c.candidate_id === params[0])) state.candidates.push({
        candidate_id: params[0], owner_scope: params[1], source_class: params[2], source_type: params[3],
        source_id: params[4], evidence_refs: JSON.parse(params[5]), evidence_status: params[6],
        data_hash: params[7], config_hash: params[8], model_hash: params[9], source_digest: params[10],
        disposition: params[11], review_record: params[12],
      });
    }
    if (sql.includes("UPDATE governed_learning_candidates")) {
      const c = state.candidates.find(c => c.candidate_id === params[2] && c.owner_scope === params[3]);
      if (c) { c.disposition = params[0]; c.review_record = JSON.parse(params[1]); }
    }
    if (sql.includes("FROM sovereign_model_targets")) {
      const scope = sql.includes("target_id=$1") ? params[1] : params[0];
      return { rows: scope === "platform:mac-a" ? [{
        target_id: "target-a", owner_scope: scope, key_fingerprint: "a".repeat(64), status: "ACTIVE",
      }] : [] };
    }
    if (sql.includes("INSERT INTO governed_learning_posture_packs")) {
      if (state.packs.some(p => p.pack_id === params[0])) return { rows: [] };
      state.packs.push({ pack_id: params[0], owner_scope: params[1], candidate_id: params[2],
        target_id: params[3], manifest_json: JSON.parse(params[4]), created_at: new Date().toISOString() });
      return { rows: [{ pack_id: params[0] }] };
    }
    if (sql.includes("FROM governed_learning_posture_packs")) {
      const rows = sql.includes("pack_id=$1")
        ? state.packs.filter(p => p.pack_id === params[0] && p.owner_scope === params[1])
        : state.packs.filter(p => p.owner_scope === params[0]);
      return { rows: structuredClone(rows.map(p => ({
        ...p, current_candidate_disposition: state.candidates.find(c => c.candidate_id === p.candidate_id)?.disposition,
      }))) };
    }
    if (sql.includes("SELECT disposition FROM governed_learning_candidates")) {
      return { rows: state.candidates.filter(c => c.candidate_id === params[0] && c.owner_scope === params[1]) };
    }
    if (sql.includes("INSERT INTO qs_audit_logs")) {
      if (fixture.failLedger) throw new Error("ledger unavailable");
      state.events.push({ eventType: params[0], owner: params[1], metadata: JSON.parse(params[2]) });
    }
    if (sql.includes("INSERT INTO governed_compression_trials")) {
      state.trials.push({ trialId: params[0], owner: params[1], packId: params[2], report: JSON.parse(params[3]) });
      return { rows: [{ trial_id: params[0] }] };
    }
    return { rows: [] };
  };
  return { pool: {
    query: (sql: string, params: any[]) => query(fixture.state, sql, params),
    connect: async () => {
      let pending = structuredClone(fixture.state);
      return {
        query: async (sql: string, params: any[] = []) => {
          if (sql === "BEGIN") { pending = structuredClone(fixture.state); return { rows: [] }; }
          if (sql === "COMMIT") { fixture.state = pending; return { rows: [] }; }
          if (sql === "ROLLBACK") return { rows: [] };
          return query(pending, sql, params);
        },
        release: vi.fn(),
      };
    },
  } };
});
let server: http.Server, base: string;
const headers = { "content-type": "application/json", "x-test-subject": "mac-a", "x-test-role": "admin" };
const post = (path: string, body: unknown, extra = {}) => fetch(`${base}${path}`, {
  method: "POST", headers: { ...headers, ...extra }, body: JSON.stringify(body),
});
beforeAll(async () => {
  const express = (await import("express")).default;
  const { governedLearningRouter } = await import("./governed-learning.js");
  const app = express(); app.use(express.json()); app.use("/api", governedLearningRouter);
  server = http.createServer(app); await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/platform/hub-governor/learning`;
});
beforeEach(() => {
  fixture.state = { candidates: [{
    candidate_id: "glc_a", owner_scope: "platform:mac-a", source_class: "curated-reference",
    source_type: "regulation_pack_manifest", source_id: "test-reference",
    evidence_status: "curated-reference", evidence_refs: ["reference-hash"], data_hash: null,
    config_hash: null, model_hash: null, source_digest: "e".repeat(64),
    disposition: "awaiting-review", review_record: null,
  }], packs: [], events: [], trials: [] };
  fixture.queries = []; fixture.missingLegal = false; fixture.failLedger = false;
});
afterAll(() => server.close());

describe("local Hub learning workflow", () => {
  it("rejects anonymous requests and local cookie mixing", async () => {
    expect((await fetch(`${base}/candidates`)).status).toBe(401);
    expect((await fetch(`${base}/candidates`, { headers: { ...headers, cookie: "fake=cookie" } })).status).toBe(401);
  });
  it("never joins the local account email to hosted legal principals", async () => {
    const response = await fetch(`${base}/candidates`, { headers });
    expect(response.status).toBe(200);
    const { candidates } = await response.json();
    expect(candidates.every((c: any) => c.ownerScope === "platform:mac-a")).toBe(true);
    expect(candidates.find((c: any) => c.sourceId === "test-reference").candidateId).toBe("glc_a");
    expect(fixture.queries.find(q => q.sql.includes("FROM legal_verify_runs"))?.params[0]).toEqual(["platform:mac-a"]);
    expect((await import("@clerk/express")).clerkClient.users.getUserList).not.toHaveBeenCalled();
  });
  it("returns available candidates and explicit limitations when one optional source fails", async () => {
    fixture.missingLegal = true;
    const response = await fetch(`${base}/candidates`, { headers });
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.candidates.length).toBeGreaterThan(1);
    expect(result.sources).toContainEqual({ source: "legal-verify", state: "unavailable" });
  });
  it("gates review and staging by the verified local administrator role", async () => {
    expect((await post("/candidates/glc_a/review", { disposition: "rejected" }, { "x-test-role": "operator" })).status).toBe(403);
    expect((await post("/posture-packs", { candidateId: "glc_a", targetId: "target-a" }, { "x-test-role": "viewer" })).status).toBe(403);
    expect(fixture.state.events).toHaveLength(0);
  });
  it("saves an explicit review with its reason, stable candidate identity and atomic workflow record", async () => {
    const response = await post("/candidates/glc_a/review", {
      disposition: "approved-for-preparation", reason: "Metadata reviewed; no correctness claim.", expectedDisposition: "awaiting-review",
    });
    expect(response.status).toBe(200);
    expect((await response.json()).candidate.candidateId).toBe("glc_a");
    expect(fixture.state.candidates[0].review_record.reason).toContain("Metadata reviewed");
    expect(fixture.state.events[0].owner).toBe("platform:mac-a");
    expect(fixture.state.events[0].metadata.workflowRecord.receiptKind).toBe("checksum-bound-workflow-record");
    expect(fixture.queries.some(q => q.sql.endsWith("FOR UPDATE"))).toBe(true);
  });
  it("rejects stale review decisions, cross-owner IDs and client-supplied ownership", async () => {
    expect((await post("/candidates/glc_a/review", { disposition: "rejected", expectedDisposition: "approved-for-preparation" })).status).toBe(409);
    expect((await post("/candidates/glc_a/review", { disposition: "rejected" }, { "x-test-subject": "mac-b" })).status).toBe(404);
    expect((await post("/candidates/glc_a/review", { disposition: "rejected", ownerScope: "platform:mac-b" })).status).toBe(400);
    expect(fixture.state.candidates[0].disposition).toBe("awaiting-review");
  });
  it("rolls back the review when its workflow record cannot be saved", async () => {
    fixture.failLedger = true;
    expect((await post("/candidates/glc_a/review", { disposition: "rejected" })).status).toBe(503);
    expect(fixture.state.candidates[0].disposition).toBe("awaiting-review");
    expect(fixture.state.events).toHaveLength(0);
  });
  it("stages only approved owner-bound metadata and treats retries as existing snapshots", async () => {
    expect((await post("/posture-packs", { candidateId: "glc_a", targetId: "target-a" })).status).toBe(409);
    await post("/candidates/glc_a/review", { disposition: "approved-for-preparation" });
    const response = await post("/posture-packs", { candidateId: "glc_a", targetId: "target-a" });
    expect(response.status).toBe(201);
    const { pack } = await response.json();
    expect(pack.receiptState).toBe("STAGED"); expect(pack.readiness).toBe("NOT_OBSERVED");
    const repeated = await post("/posture-packs", { candidateId: "glc_a", targetId: "target-a" });
    expect(repeated.status).toBe(200);
    expect((await repeated.json()).created).toBe(false);
    expect(fixture.state.packs).toHaveLength(1);
    expect(fixture.state.events.filter(e => e.eventType.endsWith("posture_pack_staged"))).toHaveLength(1);
  });
  it("records a lossless metadata trial but blocks it after approval revocation or byte tampering", async () => {
    await post("/candidates/glc_a/review", { disposition: "approved-for-preparation" });
    const { pack } = await (await post("/posture-packs", { candidateId: "glc_a", targetId: "target-a" })).json();
    expect((await post(`/posture-packs/${pack.packId}/compression-trials`, {})).status).toBe(201);
    expect(fixture.state.trials[0].report.trialReceipt.deliveryStatus).toBe("NOT_DELIVERED");
    await post("/candidates/glc_a/review", { disposition: "rejected" });
    expect((await post(`/posture-packs/${pack.packId}/compression-trials`, {})).status).toBe(409);
    await post("/candidates/glc_a/review", { disposition: "approved-for-preparation" });
    fixture.state.packs[0].manifest_json.targetFingerprint = "tampered";
    expect((await post(`/posture-packs/${pack.packId}/compression-trials`, {})).status).toBe(409);
  });
  it("does not enable native preparation imports or cross-owner targets", async () => {
    expect((await post("/posture-packs/glp_a/import-preparation", { preparationId: "invented" })).status).toBe(404);
    const response = await fetch(`${base}/targets`, { headers: { ...headers, "x-test-subject": "mac-b" } });
    expect((await response.json()).targets).toEqual([]);
  });
});
