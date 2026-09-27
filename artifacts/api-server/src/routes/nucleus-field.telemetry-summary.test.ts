import http, { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express, { type NextFunction, type Request, type Response } from "express";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const dbState: { rows: Record<string, unknown>[]; unavailable: boolean } = {
  rows: [],
  unavailable: false,
};
const query = vi.fn(async (sql: string) => {
  if (dbState.unavailable) throw new Error("database offline");
  if (sql.startsWith("CREATE TABLE") || sql.startsWith("ALTER TABLE")) {
    return { rowCount: 0, rows: [] };
  }
  if (sql.includes("COUNT(*) AS \"totalNodes\"")) {
    return { rowCount: 1, rows: [{ totalNodes: dbState.rows.length }] };
  }
  const rows = sql.includes("LIMIT 100") ? dbState.rows.slice(0, 100) : dbState.rows;
  return { rowCount: rows.length, rows };
});
const verifyReceipt = vi.fn();

vi.mock("@workspace/db", () => ({ pool: { query, connect: vi.fn() } }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: Request, res: Response, next: NextFunction) =>
    (req as Request & { actor?: string }).actor ? next() : res.status(401).json({ error: "Unauthorized" }),
  requireAdmin: (req: Request & { actor?: string }, res: Response, next: NextFunction) =>
    req.actor === "admin" || req.actor === "super-admin" ? next() : res.status(403).json({ error: "Forbidden" }),
  requireSuperAdmin: (req: Request & { actor?: string }, res: Response, next: NextFunction) =>
    req.actor === "super-admin" ? next() : res.status(403).json({ error: "Super-admin access required." }),
}));
vi.mock("../lib/nucleusFieldReceiptVerification.js", () => ({
  verifyNucleusFieldReceipt: verifyReceipt,
}));

const { default: router } = await import("./nucleus-field.js");
let server: Server;
let baseUrl = "";
const ready = new Promise<void>((resolve) => {
  const app = express();
  app.use((req, _res, next) => {
    (req as Request & { actor?: string }).actor = req.header("x-actor");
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
  dbState.rows = [];
  dbState.unavailable = false;
  query.mockClear();
  verifyReceipt.mockReset();
  verifyReceipt.mockResolvedValue({ status: "unknown" });
});
afterAll(async () => {
  await ready;
  await new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
});

async function get(actor?: string) {
  await ready;
  return fetch(`${baseUrl}/nucleus/field/telemetry-summary`, {
    headers: actor ? { "x-actor": actor } : {},
  });
}

describe("GET /nucleus/field/telemetry-summary", () => {
  it("requires an authenticated super-admin operator", async () => {
    expect((await get()).status).toBe(401);
    expect((await get("user")).status).toBe(403);
    expect((await get("admin")).status).toBe(403);
    expect((await get("super-admin")).status).toBe(200);
  });

  it("returns an empty DB-derived summary", async () => {
    const response = await get("super-admin");
    const body = await response.json() as Record<string, unknown>;
    expect(body).toMatchObject({
      ok: true,
      scope: "global_operator_only",
      freshnessSeconds: 150,
      returned: 0,
      totalNodes: 0,
      truncated: false,
      nodes: [],
    });
    expect(typeof body.capturedAt).toBe("string");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("reports observed node telemetry and fails closed when receipt re-verification fails", async () => {
    dbState.rows = [{
      nodeId: "node-live",
      nodeLabel: "Field Encoder",
      mode: "encoder",
      active: true,
      lastHeartbeatAt: new Date(),
      uptimeMs: "7200000",
      sessionsTotal: "12",
      blocksTotal: "347",
      lastHeartbeatSequence: "18",
      lastReceiptAt: new Date("2026-03-07T11:58:00.000Z"),
      receiptId: "receipt-live",
      type: "ENCODER-CRTA",
      sequence: "8",
      eventTs: new Date("2026-03-07T11:58:00.000Z"),
      originalBytes: "4096",
      compressionRatio: 0.42,
      chainHead: "a".repeat(64),
      hubChainTag: "b".repeat(64),
      chainValid: true,
      failedBlocks: ["block-1", "block-2"],
      // Deliberately present only in DB: this route must not expose either value.
      node_signature: "private-signature",
      raw_payload: "private-payload",
    }];
    const response = await get("super-admin");
    expect(response.status).toBe(200);
    const body = await response.json() as {
      capturedAt: string;
      freshnessSeconds: number;
      returned: number;
      totalNodes: number;
      truncated: boolean;
      nodes: Array<Record<string, any>>;
    };
    expect(body.freshnessSeconds).toBe(150);
    expect(body.returned).toBe(1);
    expect(body.totalNodes).toBe(1);
    expect(body.truncated).toBe(false);
    expect(body.nodes).toHaveLength(1);
    expect(body.nodes[0]).toMatchObject({
      nodeId: "node-live",
      nodeLabel: "Field Encoder",
      mode: "encoder",
      active: true,
      heartbeatStatus: "recent",
      heartbeatCounters: { uptimeMs: 7200000, sessionsTotal: 12, blocksTotal: 347, sequence: 18 },
      latestReceipt: {
        receiptId: "receipt-live",
        type: "ENCODER-CRTA",
        sequence: 8,
        originalBytes: 4096,
        compressionRatio: 0.42,
        chainHead: "a".repeat(64),
        hubChainTag: "b".repeat(64),
        verification: "unknown",
        chainValid: true,
        failedBlocksCount: 2,
      },
    });
    expect(body.nodes[0].latestReceipt).not.toHaveProperty("node_signature");
    expect(body.nodes[0].latestReceipt).not.toHaveProperty("raw_payload");
    expect(verifyReceipt).toHaveBeenCalledWith("receipt-live");
    expect(query.mock.calls.some(([sql]) => sql.includes("LIMIT 100"))).toBe(true);
  });

  it("returns 503 when the database is unavailable", async () => {
    dbState.unavailable = true;
    expect((await get("super-admin")).status).toBe(503);
  });

  it("reports when the bounded node list is truncated", async () => {
    dbState.rows = Array.from({ length: 101 }, (_, index) => ({
      nodeId: `node-${String(index).padStart(3, "0")}`,
      nodeLabel: `Node ${index}`,
      mode: "encoder",
      active: true,
    }));
    const response = await get("super-admin");
    const body = await response.json() as {
      returned: number;
      totalNodes: number;
      truncated: boolean;
      nodes: unknown[];
    };
    expect(body).toMatchObject({ returned: 100, totalNodes: 101, truncated: true });
    expect(body.nodes).toHaveLength(100);
  });
});