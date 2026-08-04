// ─── Smoke guard: POST /wup/ack-offline receipt verification ─────────────────
//
// WHAT THIS PROVES
// ────────────────
// /wup/ack-offline accepts deferred acks from air-gapped Pis.  Receipt
// integrity is verified server-side: WUPPI-CR is re-derived from RELAY_OPERATOR_KEY
// + nodeId + releaseId + status + ackTs.  Calls without a receipt or with a
// tampered receipt are rejected with 403 before any DB write occurs.
//
// Tests:
//   1. Valid receipt (correct WUPPI-CR + ackTs) → 200
//   2. Missing WUPPI-CR → 403
//   3. Wrong WUPPI-CR  → 403
//   4. Missing required field (nodeId) → 400
//   5. Invalid status value → 400

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createHmac } from "node:crypto";

// ── Set SESSION_SECRET so HUB_KEY() resolves deterministically ────────────────
const TEST_KEY = "test-smoke-relay-key-ack-offline";
process.env.SESSION_SECRET       = TEST_KEY;
process.env.RELAY_OPERATOR_KEY   = TEST_KEY;
process.env.CLERK_SECRET_KEY     = "sk_test_placeholder";
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_placeholder";

function testHmac(data: string): string {
  return createHmac("sha256", TEST_KEY).update(data).digest("hex");
}

// ── Mock @workspace/db ────────────────────────────────────────────────────────
const wupNodeStates = vi.hoisted(() => new Map<string, any>());

vi.mock("@workspace/db", async () => {
  const { sql: drizzleSql } = await vi.importActual<typeof import("drizzle-orm")>("drizzle-orm");

  const mockDb = {
    execute: vi.fn(async (_query: unknown) => ({ rows: [] })),
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(async () => []),
        })),
      })),
    })),
  };

  return {
    db:    mockDb,
    pool:  { query: vi.fn(async () => ({ rows: [] })), connect: vi.fn() },
    sql:   drizzleSql,
    eq:    (a: any, b: any) => ({ type: "eq", a, b }),
    leadsTable: {},
    insertLeadSchema: { safeParse: vi.fn(() => ({ success: false })) },
  };
});

// ── Mock middleware/security.js (skip Clerk session check) ────────────────────
vi.mock("../middleware/security.js", () => ({
  auditMiddleware: (_req: any, _res: any, next: any) => next(),
  requireAuth:     (_req: any, _res: any, next: any) => next(),
  requireSuperAdmin: (_req: any, _res: any, next: any) => next(),
  optionalAuth:    (_req: any, _res: any, next: any) => next(),
  requireApiKey:   (_req: any, _res: any, next: any) => next(),
  requireParentOrigin: (_req: any, _res: any, next: any) => next(),
  requireAdmin:    (_req: any, _res: any, next: any) => next(),
}));

// ── Start a minimal HTTP server with only the WUP router ─────────────────────
let server: http.Server;
let base: string;

beforeAll(async () => {
  const express = (await import("express")).default;
  const { default: wupRouter } = await import("./wup.js");

  const app = express();
  app.use(express.json());
  app.use("/wup", wupRouter);

  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}`;
});

afterAll(() => {
  server?.close();
});

// ── Helper: POST /wup/ack-offline ─────────────────────────────────────────────
async function postAckOffline(body: Record<string, unknown>): Promise<{ status: number; data: any }> {
  const resp = await fetch(`${base}/wup/ack-offline`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body),
  });
  return { status: resp.status, data: await resp.json().catch(() => ({})) };
}

// ── Build a valid payload with correct WUPPI-CR ────────────────────────────────
function makeValidPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const nodeId    = "pi-airgap-node-1";
  const releaseId = "WUP-1-0-0-1234567890";
  const status    = "applied";
  const ackTs     = "2026-08-04T10:00:00Z";
  const wuppiCr   = testHmac(`WUPPI|${nodeId}|${releaseId}|${status}|${ackTs}`);

  return {
    nodeId,
    releaseId,
    version:   "1.0.0",
    status,
    health:    "healthy",
    appliedAt: "2026-08-04T09:58:00Z",
    ackTs,
    receipts: {
      "WUPPI-CR": wuppiCr,
      "WUPSD-CR": "mock-sd-cr",
    },
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
describe("WUP ack-offline receipt verification", () => {

  it("1. accepts a valid receipt with correct WUPPI-CR", async () => {
    const { status, data } = await postAckOffline(makeValidPayload());
    expect(status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.nodeId).toBe("pi-airgap-node-1");
    expect(data.note).toMatch(/air-gap ack recorded/i);
  });

  it("2. rejects a receipt with WUPPI-CR absent (403)", async () => {
    const payload = makeValidPayload();
    delete (payload.receipts as any)["WUPPI-CR"];
    const { status, data } = await postAckOffline(payload);
    expect(status).toBe(403);
    expect(data.error).toMatch(/WUPPI-CR required/i);
  });

  it("3. rejects a receipt with empty WUPPI-CR string (403)", async () => {
    const payload = makeValidPayload({ receipts: { "WUPPI-CR": "   ", "WUPSD-CR": "mock" } });
    const { status, data } = await postAckOffline(payload);
    expect(status).toBe(403);
    expect(data.error).toMatch(/WUPPI-CR required/i);
  });

  it("4. rejects a receipt where WUPPI-CR was tampered (403)", async () => {
    const payload = makeValidPayload();
    (payload.receipts as any)["WUPPI-CR"] = "deadbeef0000000000000000000000000000000000000000000000000000000000";
    const { status, data } = await postAckOffline(payload);
    expect(status).toBe(403);
    expect(data.error).toMatch(/WUPPI-CR mismatch/i);
  });

  it("5. rejects a receipt with no receipts object at all (403)", async () => {
    const { receipts: _r, ...payload } = makeValidPayload() as any;
    const { status, data } = await postAckOffline(payload);
    expect(status).toBe(403);
    expect(data.error).toMatch(/WUPPI-CR required/i);
  });

  it("6. returns 400 when nodeId is missing", async () => {
    const payload = makeValidPayload();
    delete (payload as any).nodeId;
    const { status } = await postAckOffline(payload);
    expect(status).toBe(400);
  });

  it("7. returns 400 when status is an invalid value", async () => {
    const { status } = await postAckOffline(makeValidPayload({ status: "hacked" }));
    expect(status).toBe(400);
  });

  it("8. falls back to appliedAt when ackTs is absent (backward compat)", async () => {
    // Construct WUPPI-CR using appliedAt as the timestamp (legacy audit log entries)
    const nodeId    = "pi-legacy-node-2";
    const releaseId = "WUP-2-0-0-9999";
    const status    = "applied";
    const appliedAt = "2026-07-01T08:00:00Z";
    const wuppiCr   = testHmac(`WUPPI|${nodeId}|${releaseId}|${status}|${appliedAt}`);

    const { status: httpStatus, data } = await postAckOffline({
      nodeId,
      releaseId,
      version:   "2.0.0",
      status,
      appliedAt,
      // no ackTs — legacy path
      receipts: { "WUPPI-CR": wuppiCr, "WUPSD-CR": "mock" },
    });
    expect(httpStatus).toBe(200);
    expect(data.ok).toBe(true);
  });
});
