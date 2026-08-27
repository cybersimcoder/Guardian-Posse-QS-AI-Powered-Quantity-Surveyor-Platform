import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

const queries = vi.hoisted(() => [] as Array<{ sql: string; params: unknown[] }>);
vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn(async (sql: string, params: unknown[] = []) => {
    queries.push({ sql, params });
    if (sql.includes("SELECT * FROM governed_learning_candidates")) return { rows: [{
      candidate_id: "glc_a", owner_scope: params[0], source_class: "verified-run", source_type: "legal_verify_run",
       evidence_status: "hash-recorded",
      source_id: "run-a", evidence_refs: ["hash"], data_hash: "input", config_hash: null, model_hash: null,
      source_digest: "digest", disposition: "awaiting-review", review_record: null,
    }] };
    return { rows: [] };
  }) },
}));
vi.mock("@clerk/express", () => ({
  clerkClient: {
    users: {
      getUserList: vi.fn(async () => ({ data: [{ id: "user_clerk_tenant_a" }] })),
    },
  },
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => { req.verifiedEmail = req.get("x-test-owner"); req.verifiedIsAdmin = req.get("x-test-admin") === "yes"; next(); },
  requireAdmin: (req: any, res: any, next: any) => req.verifiedIsAdmin ? next() : res.status(403).json({ error: "Admin access required." }),
}));

let server: http.Server;
let base: string;
beforeAll(async () => {
  const express = (await import("express")).default;
  const { governedLearningRouter } = await import("./governed-learning.js");
  const app = express(); app.use(express.json()); app.use(governedLearningRouter);
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

describe("governed learning routes", () => {
  it("scopes candidate reads to the authenticated tenant and omits raw source bodies", async () => {
    const response = await fetch(`${base}/governed-learning/candidates`, { headers: { "x-test-owner": "tenant-a" } });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.candidates[0].ownerScope).toBe("tenant-a");
    expect(JSON.stringify(body)).not.toContain("question");
    expect(queries.some(q => q.sql.includes("governed_learning_candidates") && q.params.includes("tenant-a"))).toBe(true);
  });
  it("maps the verified email to its Clerk subject when deriving Legal Verify candidates", async () => {
    queries.length = 0;
    const response = await fetch(`${base}/governed-learning/candidates`, { headers: { "x-test-owner": "tenant-a" } });
    expect(response.status).toBe(200);
    const legalQuery = queries.find(q => q.sql.includes("FROM legal_verify_runs"));
    expect(legalQuery?.params[0]).toEqual(["tenant-a", "user_clerk_tenant_a"]);
  });
  it("enforces the route's own administrator review gate", async () => {
    const response = await fetch(`${base}/governed-learning/candidates/glc_a/review`, {
      method: "POST", headers: { "content-type": "application/json", "x-test-owner": "tenant-a" },
      body: JSON.stringify({ disposition: "approved-for-preparation" }),
    });
    expect(response.status).toBe(403);
  });
});