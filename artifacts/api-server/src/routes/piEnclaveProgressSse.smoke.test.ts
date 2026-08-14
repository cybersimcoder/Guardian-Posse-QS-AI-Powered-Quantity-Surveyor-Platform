/**
 * Smoke test — pi-enclave SSE progress stream auth + DB session guard (PIEH-SSE)
 *
 * Confirms:
 * - Anonymous and cross-session access is rejected (401/403)
 * - A valid token from the correct source IP with an active DB session is accepted
 * - Revoked, missing, and DB-expired sessions are blocked even with a valid JWT
 */

import { describe, it, expect, beforeAll, vi } from "vitest";
import express from "express";
import http from "node:http";
import jwt from "jsonwebtoken";

// ── Controllable DB mock ──────────────────────────────────────────────────────
// The SSE endpoint does a DB-backed session check (same path as requireEnclaveAuth).
// We control what the mock returns per test.

type MockRow = { revoked: boolean; expires_at: string } | undefined;
let mockDbRow: MockRow = {
  revoked: false,
  expires_at: new Date(Date.now() + 3_600_000).toISOString(), // 1 hour from now
};

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn(() => Promise.resolve({ rows: mockDbRow === undefined ? [] : [mockDbRow] })),
  },
}));

vi.mock("@workspace/admin-emails", () => ({
  sendAdminEmail: vi.fn().mockResolvedValue(undefined),
}));

const TEST_SECRET = "test-secret-32-chars-long-enough!!";

let server: http.Server;
let base: string;

/** Forge a minimal enclave JWT for testing. */
function makeToken(overrides: Record<string, unknown> = {}): string {
  return jwt.sign(
    {
      source:     "enclave-crossover",   // must match verifyEnclaveToken check
      role:       "super-admin",
      hardwareId: "pi-test",
      sessionId:  "sess-abc123",
      sourceIp:   "127.0.0.1",
      ...overrides,
    },
    TEST_SECRET,
    { expiresIn: "1h" },
  );
}

async function get(path: string): Promise<{ status: number; body: unknown; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, base);
    const req = http.request(url, { method: "GET" }, res => {
      let data = "";
      res.on("data", d => { data += d; });
      res.on("end", () => {
        let body: unknown;
        try { body = JSON.parse(data); } catch { body = null; }
        resolve({ status: res.statusCode ?? 0, body, headers: res.headers });
      });
    });
    req.on("error", reject);
    req.end();
  });
}

beforeAll(async () => {
  process.env.SESSION_SECRET = TEST_SECRET;
  process.env.NODE_ENV = "test"; // enables loopback in isEnclaveIp

  const { piEnclaveRouter } = await import("../routes/pi-enclave");
  const app = express();
  app.use(express.json());
  app.use("/api", piEnclaveRouter);

  server = http.createServer(app);
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  const addr = server.address() as { port: number };
  base = `http://127.0.0.1:${addr.port}`;

  return () => { server.close(); };
});

// ── JWT / transport auth tests ────────────────────────────────────────────────

describe("progress SSE — JWT auth guard (PIEH-SSE security)", () => {
  it("returns 401 when no token is provided", async () => {
    const r = await get("/api/pi-enclave/install/progress/sess-abc123");
    expect(r.status).toBe(401);
    const body = r.body as { error?: string };
    expect(body.error).toMatch(/token/i);
  });

  it("returns 401 when token is malformed", async () => {
    const r = await get("/api/pi-enclave/install/progress/sess-abc123?token=not-a-jwt");
    expect(r.status).toBe(401);
  });

  it("returns 403 when token sessionId does not match URL sessionId", async () => {
    const token = makeToken({ sessionId: "sess-OTHER" });
    const r = await get(`/api/pi-enclave/install/progress/sess-abc123?token=${encodeURIComponent(token)}`);
    expect(r.status).toBe(403);
    const body = r.body as { error?: string };
    expect(body.error).toMatch(/sessionId/i);
  });

  it("returns 403 when source IP in token does not match connecting IP", async () => {
    const token = makeToken({ sessionId: "sess-abc123", sourceIp: "10.11.12.2" });
    const r = await get(`/api/pi-enclave/install/progress/sess-abc123?token=${encodeURIComponent(token)}`);
    expect(r.status).toBe(403);
    const body = r.body as { error?: string };
    expect(body.error).toMatch(/IP mismatch/i);
  });

  it("returns 401 when token uses a different secret (forged)", async () => {
    const forged = jwt.sign(
      { source: "enclave-crossover", role: "super-admin", sessionId: "sess-abc123", sourceIp: "127.0.0.1" },
      "wrong-secret",
      { expiresIn: "1h" },
    );
    const r = await get(`/api/pi-enclave/install/progress/sess-abc123?token=${encodeURIComponent(forged)}`);
    expect(r.status).toBe(401);
  });
});

// ── DB session revocation / expiry tests ─────────────────────────────────────
// These mirror the requireEnclaveAuth DB checks that every protected route
// performs. A sealed/revoked session must not continue reading telemetry
// even when the JWT itself is still cryptographically valid.

describe("progress SSE — DB session revocation guard (PIEH-SSE security)", () => {
  it("returns 401 when the session does not exist in the DB", async () => {
    mockDbRow = undefined; // DB returns no rows
    const token = makeToken({ sessionId: "sess-abc123", sourceIp: "127.0.0.1" });
    const r = await get(`/api/pi-enclave/install/progress/sess-abc123?token=${encodeURIComponent(token)}`);
    expect(r.status).toBe(401);
    const body = r.body as { error?: string };
    expect(body.error).toMatch(/not found/i);
  });

  it("returns 401 when the session has been revoked in the DB", async () => {
    mockDbRow = { revoked: true, expires_at: new Date(Date.now() + 3_600_000).toISOString() };
    const token = makeToken({ sessionId: "sess-abc123", sourceIp: "127.0.0.1" });
    const r = await get(`/api/pi-enclave/install/progress/sess-abc123?token=${encodeURIComponent(token)}`);
    expect(r.status).toBe(401);
    const body = r.body as { error?: string };
    expect(body.error).toMatch(/revoked/i);
  });

  it("returns 401 when the session has expired in the DB", async () => {
    mockDbRow = { revoked: false, expires_at: new Date(Date.now() - 1000).toISOString() }; // 1 s ago
    const token = makeToken({ sessionId: "sess-abc123", sourceIp: "127.0.0.1" });
    const r = await get(`/api/pi-enclave/install/progress/sess-abc123?token=${encodeURIComponent(token)}`);
    expect(r.status).toBe(401);
    const body = r.body as { error?: string };
    expect(body.error).toMatch(/expired/i);
  });

  it("accepts a valid token and returns SSE text/event-stream when session is active", async () => {
    // Reset to a valid active session
    mockDbRow = { revoked: false, expires_at: new Date(Date.now() + 3_600_000).toISOString() };
    const token = makeToken({ sessionId: "sess-abc123", sourceIp: "127.0.0.1" });
    return new Promise<void>((resolve, reject) => {
      const url = new URL(
        `/api/pi-enclave/install/progress/sess-abc123?token=${encodeURIComponent(token)}`,
        base,
      );
      const req = http.request(url, { method: "GET" }, res => {
        try {
          expect(res.statusCode).toBe(200);
          expect(res.headers["content-type"]).toMatch(/text\/event-stream/);
          // Access-Control-Allow-Origin must NOT be * — sensitive install telemetry
          expect(res.headers["access-control-allow-origin"]).not.toBe("*");
          res.destroy();
          resolve();
        } catch (e) { reject(e); }
      });
      req.on("error", reject);
      req.end();
    });
  }, 10_000);
});
