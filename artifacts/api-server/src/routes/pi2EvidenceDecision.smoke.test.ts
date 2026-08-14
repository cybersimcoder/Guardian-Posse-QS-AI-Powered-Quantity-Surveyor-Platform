/**
 * Smoke tests: Pi 2 human-in-the-loop evidence decision API
 *
 * Covers:
 *   POST /api/kojie/pi2/evidence-decision   — approve + reject paths, validation
 *   GET  /api/kojie/pi2/evidence-decisions  — auditor read-back + nodeId filter
 */

import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";

// Must be set BEFORE any module that reads process.env.SESSION_SECRET
process.env.SESSION_SECRET = "test-pi2-evidence-smoke-secret";

// ── DB mock ──────────────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => ({
  db: {},
  pool: {
    query: vi.fn().mockResolvedValue({ rows: [] }),
  },
}));

import { pool } from "@workspace/db";
const mockQuery = pool.query as ReturnType<typeof vi.fn>;

// ── Auth middleware + Clerk mock ─────────────────────────────────────────────
vi.mock("../middleware/security.js", () => {
  const pass = (_r: unknown, _s: unknown, n: () => void) => n();
  return {
    requireKojieAuth:  pass,
    requireAuth:       pass,
    requireSuperAdmin: pass,
    requireClerkAdmin: pass,
    authLimiter:       pass,
    apiLimiter:        pass,
    aiLimiter:         pass,
    uploadLimiter:     pass,
  };
});

vi.mock("@clerk/express", () => ({
  clerkMiddleware:             () => (_r: unknown, _s: unknown, n: () => void) => n(),
  requireAuth:                 () => (_r: unknown, _s: unknown, n: () => void) => n(),
  getAuth:                     () => ({ userId: "user_pi2_smoke" }),
  ClerkExpressRequireAuth:     () => (_r: unknown, _s: unknown, n: () => void) => n(),
}));

// ── Build server ─────────────────────────────────────────────────────────────
import express, { type Request, type Response, type NextFunction } from "express";

let server: http.Server;
let base: string;

beforeAll(async () => {
  // Inject verifiedEmail so verifiedKojieEmail() resolves
  const { default: router } = await import("./kojie-hub.js");

  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as unknown as Record<string, unknown>).verifiedEmail =
      "kojie@kojie.works";
    next();
  });
  app.use("/api", router);

  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}/api`;
});

afterAll(() => new Promise<void>((resolve, reject) =>
  server.close(err => (err ? reject(err) : resolve()))
));

// ── HTTP helper ───────────────────────────────────────────────────────────────
function apiRequest(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : undefined;
    const req = http.request(`${base}${path}`, {
      method,
      headers: {
        ...(payload
          ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
          : {}),
      },
    }, res => {
      let data = "";
      res.on("data", c => (data += c));
      res.on("end", () => {
        try { resolve({ status: res.statusCode ?? 0, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode ?? 0, body: data }); }
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// ── Fixtures ─────────────────────────────────────────────────────────────────
const APPROVE_BODY = {
  findingId:  "ssh-open-3nodes",
  nodeId:     "pi-node-04",
  decision:   "approve",
  reason:     "Mitigated by network segmentation",
  sev:        "HIGH",
  finding:    "SSH port open on 3 nodes",
  baseline:   "CMMC SC.L2-3.13.1",
  proposed:   "Close port after 30-day migration",
  compliance: "CMMC Level 2",
};

const REJECT_BODY = {
  findingId:  "firmware-pi04-stale",
  nodeId:     "pi-node-07",
  decision:   "reject",
  reason:     "Insufficient remediation evidence — full patch window required.",
  sev:        "CRITICAL",
  finding:    "Stale firmware on Pi 4 node",
  baseline:   "CMMC MA.L2-3.7.1",
  proposed:   "Firmware update within 48 h",
  compliance: "CMMC Level 2",
};

// ── Tests ────────────────────────────────────────────────────────────────────
describe("Pi 2 evidence decision — POST /api/kojie/pi2/evidence-decision", () => {
  beforeAll(() => {
    // DDL + INSERT succeed silently
    mockQuery.mockResolvedValue({ rows: [] });
  });

  it("approve: returns ok:true with a receipt", async () => {
    const { status, body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", APPROVE_BODY);
    expect(status).toBe(200);
    const b = body as Record<string, unknown>;
    expect(b.ok).toBe(true);
    expect(b.receipt).toBeDefined();
  });

  it("approve: receipt.type is HUMAN-GATE-APPROVE-CR", async () => {
    const { body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", APPROVE_BODY);
    const receipt = (body as Record<string, unknown>).receipt as Record<string, unknown>;
    expect(receipt.type).toBe("HUMAN-GATE-APPROVE-CR");
  });

  it("approve: receipt.decision is 'approve'", async () => {
    const { body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", APPROVE_BODY);
    const receipt = (body as Record<string, unknown>).receipt as Record<string, unknown>;
    expect(receipt.decision).toBe("approve");
  });

  it("approve: receipt.crtaTag is a 16-char uppercase hex string", async () => {
    const { body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", APPROVE_BODY);
    const receipt = (body as Record<string, unknown>).receipt as Record<string, unknown>;
    expect(typeof receipt.crtaTag).toBe("string");
    expect((receipt.crtaTag as string).length).toBe(16);
    expect((receipt.crtaTag as string)).toMatch(/^[0-9A-F]+$/);
  });

  it("approve: receipt contains the finding and nodeId", async () => {
    const { body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", APPROVE_BODY);
    const receipt = (body as Record<string, unknown>).receipt as Record<string, unknown>;
    expect(receipt.findingId).toBe(APPROVE_BODY.findingId);
    expect(receipt.nodeId).toBe(APPROVE_BODY.nodeId);
  });

  it("reject: returns ok:true with type HUMAN-GATE-REJECT-CR", async () => {
    const { status, body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", REJECT_BODY);
    expect(status).toBe(200);
    const receipt = (body as Record<string, unknown>).receipt as Record<string, unknown>;
    expect(receipt.type).toBe("HUMAN-GATE-REJECT-CR");
    expect(receipt.decision).toBe("reject");
  });

  it("reject: receipt.reason is preserved", async () => {
    const { body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", REJECT_BODY);
    const receipt = (body as Record<string, unknown>).receipt as Record<string, unknown>;
    expect(receipt.reason).toBe(REJECT_BODY.reason);
  });

  it("validation: returns 400 when findingId is missing", async () => {
    const { findingId: _omit, ...noId } = APPROVE_BODY;
    const { status, body } = await apiRequest("POST", "/kojie/pi2/evidence-decision", noId);
    expect(status).toBe(400);
    expect((body as Record<string, unknown>).ok).toBe(false);
    expect((body as Record<string, unknown>).error).toBeTruthy();
  });

  it("validation: returns 400 when decision is not approve|reject", async () => {
    const { status, body } = await apiRequest(
      "POST", "/kojie/pi2/evidence-decision",
      { ...APPROVE_BODY, decision: "maybe" }
    );
    expect(status).toBe(400);
    expect((body as Record<string, unknown>).ok).toBe(false);
  });

  it("validation: reject without reason returns 400", async () => {
    const { status, body } = await apiRequest(
      "POST", "/kojie/pi2/evidence-decision",
      { ...REJECT_BODY, reason: "" }
    );
    expect(status).toBe(400);
    expect((body as Record<string, unknown>).error).toMatch(/reason/i);
  });
});

describe("Pi 2 evidence decision — GET /api/kojie/pi2/evidence-decisions", () => {
  it("returns 200 with ok:true and a decisions array", async () => {
    // Mock returns empty rows (the GET route catches empty DB gracefully)
    mockQuery.mockResolvedValue({ rows: [] });
    const { status, body } = await apiRequest("GET", "/kojie/pi2/evidence-decisions");
    expect(status).toBe(200);
    const b = body as Record<string, unknown>;
    expect(b.ok).toBe(true);
    expect(Array.isArray(b.decisions)).toBe(true);
  });

  it("returns 200 with rows when DB has records", async () => {
    // Set the mock to return a row BEFORE making the request
    mockQuery.mockResolvedValue({
      rows: [{
        id: 1, finding_id: "ssh-open-3nodes", node_id: "pi-node-04",
        decision: "approve", reason: null, operator: "kojie@kojie.works",
        crta_tag: "ABCD1234ABCD1234",
        receipt: {}, created_at: "2026-08-11T00:00:00.000Z",
      }],
    });
    const { status, body } = await apiRequest("GET", "/kojie/pi2/evidence-decisions");
    expect(status).toBe(200);
    const decisions = (body as Record<string, unknown>).decisions as Array<Record<string, unknown>>;
    expect(decisions.length).toBeGreaterThanOrEqual(1);
    const row = decisions[0];
    expect(row).toHaveProperty("finding_id");
    expect(row).toHaveProperty("node_id");
    expect(row).toHaveProperty("decision");
    expect(row).toHaveProperty("crta_tag");
  });

  it("nodeId filter returns 200 with a decisions array", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const { status, body } = await apiRequest(
      "GET", "/kojie/pi2/evidence-decisions?nodeId=pi-node-04"
    );
    expect(status).toBe(200);
    expect(Array.isArray((body as Record<string, unknown>).decisions)).toBe(true);
  });
});
