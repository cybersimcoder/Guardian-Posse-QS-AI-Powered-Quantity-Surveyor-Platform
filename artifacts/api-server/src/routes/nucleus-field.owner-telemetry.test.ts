import http, { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express, { type NextFunction, type Request, type Response } from "express";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

type NodeState = { nodeId: string; ownerId: string | null; row: Record<string, unknown> };
type CandidateState = { piKeyId: string; ownerId: string; latestVerifiedAt: string; valid?: boolean };
const state: {
  nodes: NodeState[];
  candidates: CandidateState[];
  receipts: string[];
  historicalHeartbeats: string[];
} = { nodes: [], candidates: [], receipts: [], historicalHeartbeats: [] };

function result(rows: Record<string, unknown>[] = []) {
  return { rowCount: rows.length, rows };
}

const poolQuery = vi.fn(async (sql: string, values: unknown[] = []) => {
  if (/^(CREATE TABLE|ALTER TABLE|CREATE INDEX)/i.test(sql.trim())) return result();
  if (sql.includes('COUNT(*) AS "totalNodes"')) {
    const ownerId = values[0];
    return result([{
      totalNodes: state.nodes.filter(node => ownerId == null || node.ownerId === ownerId).length,
    }]);
  }
  if (sql.includes("FROM pi_telemetry_node_keys k")) {
    return result(state.candidates.filter(candidate => candidate.valid !== false).slice(0, 100));
  }
  if (sql.includes("FROM nucleus_field_nodes n") && sql.includes("LEFT JOIN LATERAL")) {
    const ownerId = values[0];
    return result(state.nodes
      .filter(node => ownerId == null || node.ownerId === ownerId)
      .slice(0, 100)
      .map(node => node.row));
  }
  return result();
});

const connect = vi.fn(async () => ({
  query: async (sql: string, values: unknown[] = []) => {
    if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(sql.trim()) || sql.includes("pg_advisory_xact_lock")) return result();
    if (sql.includes("FROM pi_telemetry_node_keys k")) {
      const candidate = state.candidates.find(item => item.piKeyId === values[0] && item.valid !== false);
      return result(candidate ? [{ piKeyId: candidate.piKeyId, ownerId: candidate.ownerId }] : []);
    }
    if (sql.includes("FROM nucleus_field_nodes WHERE node_id=$1 FOR UPDATE")) {
      const node = state.nodes.find(item => item.nodeId === values[0]);
      return result(node ? [{ node_id: node.nodeId, owner_id: node.ownerId }] : []);
    }
    if (sql.startsWith("UPDATE nucleus_field_nodes n SET owner_id=")) {
      const node = state.nodes.find(item => item.nodeId === values[0]);
      if (!node || node.ownerId !== null || state.receipts.includes(node.nodeId) || state.historicalHeartbeats.includes(node.nodeId)) return result();
      node.ownerId = String(values[1]);
      node.row.ownerId = node.ownerId;
      return result([{ node_id: node.nodeId }]);
    }
    return result();
  },
  release: vi.fn(),
}));

vi.mock("@workspace/db", () => ({ pool: { query: poolQuery, connect } }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) =>
    (req as Request & { testActor?: string }).testActor ? next() : res.status(401).json({ error: "Unauthorized" }),
  requireAdmin: (req: Request & { testActor?: string }, res: Response, next: NextFunction) =>
    req.testActor === "admin" || req.testActor === "super-admin" ? next() : res.status(403).json({ error: "Forbidden" }),
  requireSuperAdmin: (req: Request & { testActor?: string }, res: Response, next: NextFunction) =>
    req.testActor === "super-admin" ? next() : res.status(403).json({ error: "Super-admin access required." }),
}));
vi.mock("./pi-telemetry.js", () => ({
  requirePiTelemetryOwner: (req: Request, res: Response, next: NextFunction) => {
    const ownerId = (req as Request & { verifiedTestOwner?: string }).verifiedTestOwner;
    if (!ownerId) return res.status(401).json({ error: "sign-in required" });
    (req as Request & { piTelemetryOwnerId?: string }).piTelemetryOwnerId = ownerId;
    next();
  },
}));
vi.mock("../lib/nucleusFieldReceiptVerification.js", () => ({
  verifyNucleusFieldReceipt: vi.fn(async () => ({ status: "verified" })),
}));

const { default: router } = await import("./nucleus-field.js");
let server: Server;
let baseUrl = "";
const ready = new Promise<void>((resolve) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as Request & { testActor?: string; verifiedTestOwner?: string }).testActor = req.header("x-actor");
    (req as Request & { verifiedTestOwner?: string }).verifiedTestOwner = req.header("x-verified-owner");
    next();
  });
  app.use(router);
  server = http.createServer(app);
  server.listen(0, "127.0.0.1", () => {
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    resolve();
  });
});

beforeEach(() => {
  state.nodes = [
    { nodeId: "owned-a", ownerId: "customer:a", row: telemetryRow("owned-a") },
    { nodeId: "owned-b", ownerId: "customer:b", row: telemetryRow("owned-b") },
    { nodeId: "unbound", ownerId: null, row: telemetryRow("unbound") },
    { nodeId: "legacy", ownerId: null, row: telemetryRow("legacy") },
  ];
  state.candidates = [
    { piKeyId: "key-a-001", ownerId: "customer:a", latestVerifiedAt: "2026-04-01T00:00:00.000Z" },
    { piKeyId: "key-b-001", ownerId: "customer:b", latestVerifiedAt: "2026-04-02T00:00:00.000Z" },
    { piKeyId: "key-invalid", ownerId: "customer:a", latestVerifiedAt: "", valid: false },
  ];
  state.receipts = ["legacy"];
  state.historicalHeartbeats = [];
  poolQuery.mockClear();
  connect.mockClear();
});

afterAll(async () => {
  await ready;
  await new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
});

function telemetryRow(nodeId: string): Record<string, unknown> {
  return {
    nodeId, nodeLabel: `Field ${nodeId}`, mode: "encoder", active: true,
    lastHeartbeatAt: null, lastReceiptAt: null, receiptId: null,
  };
}

async function get(path: string, actor?: string, owner?: string) {
  await ready;
  return fetch(`${baseUrl}${path}`, {
    headers: {
      ...(actor ? { "x-actor": actor } : {}),
      ...(owner ? { "x-verified-owner": owner } : {}),
    },
  });
}

async function bind(nodeId: string, piKeyId: string, actor = "super-admin") {
  await ready;
  return fetch(`${baseUrl}/nucleus/field/nodes/${nodeId}/owner`, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-actor": actor },
    body: JSON.stringify({ piKeyId }),
  });
}

describe("customer-scoped Nucleus Field telemetry", () => {
  it("returns only verified-owner nodes and never leaks unassigned nodes", async () => {
    const response = await get("/nucleus/field/telemetry-mine", undefined, "customer:a");
    const body = await response.json() as Record<string, any>;
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body).toMatchObject({ ok: true, scope: "owner", totalNodes: 1, returned: 1 });
    expect(body.nodes.map((node: Record<string, unknown>) => node.nodeId)).toEqual(["owned-a"]);
    expect(JSON.stringify(body)).not.toContain("customer:b");
    expect(JSON.stringify(body)).not.toContain("unbound");
  });

  it("requires stable owner identity and preserves super-admin-only global access", async () => {
    expect((await get("/nucleus/field/telemetry-mine")).status).toBe(401);
    expect((await get("/nucleus/field/telemetry-summary", "admin")).status).toBe(403);
    expect((await get("/nucleus/field/telemetry-summary", "super-admin")).status).toBe(200);
    expect((await get("/nucleus/field/owner-candidates", "admin")).status).toBe(403);
  });

  it("offers bounded verified-key candidates without private key material", async () => {
    const response = await get("/nucleus/field/owner-candidates", "super-admin");
    const body = await response.json() as Record<string, any>;
    expect(response.status).toBe(200);
    expect(body.returned).toBeLessThanOrEqual(100);
    expect(body.candidates).toContainEqual(expect.objectContaining({ piKeyId: "key-a-001", ownerId: "customer:a" }));
    expect(body.candidates).not.toContainEqual(expect.objectContaining({ piKeyId: "key-invalid" }));
    expect(JSON.stringify(body)).not.toContain("private_key");
    expect(JSON.stringify(body)).not.toContain("public_key_pem");
  });

  it("binds only unassigned nodes without receipts and prevents reassignment", async () => {
    const response = await bind("unbound", "key-a-001");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, ownerId: "customer:a", piKeyId: "key-a-001", idempotent: false });
    expect(state.nodes.find(node => node.nodeId === "unbound")?.ownerId).toBe("customer:a");
    expect((await bind("unbound", "key-a-001")).status).toBe(200);
    expect((await bind("unbound", "key-b-001")).status).toBe(409);
    expect((await bind("legacy", "key-a-001")).status).toBe(409);
    expect((await bind("unbound", "key-invalid")).status).toBe(404);
    expect((await bind("unbound", "key-a-001", "admin")).status).toBe(403);
  });

  it("uses an atomic conditional claim when competing owners bind the same node", async () => {
    const responses = await Promise.all([
      bind("unbound", "key-a-001"),
      bind("unbound", "key-b-001"),
    ]);
    expect(responses.map(response => response.status).sort()).toEqual([200, 409]);
    expect(["customer:a", "customer:b"]).toContain(state.nodes.find(node => node.nodeId === "unbound")?.ownerId);
  });

  it("does not expose historical heartbeat data from an unassigned node to a new owner", async () => {
    state.historicalHeartbeats.push("unbound");
    expect((await bind("unbound", "key-a-001")).status).toBe(409);
    expect(state.nodes.find(node => node.nodeId === "unbound")?.ownerId).toBeNull();
    const customer = await get("/nucleus/field/telemetry-mine", undefined, "customer:a");
    const body = await customer.json() as { nodes: Array<{ nodeId: string }> };
    expect(body.nodes.map(node => node.nodeId)).not.toContain("unbound");
    expect(connect.mock.results.length).toBeGreaterThan(0);
  });
});