// ─── Smoke guard: /api/log-agg/* auth gate ────────────────────────────────────
//
// WHAT THIS PROVES
// ────────────────
// All /api/log-agg/* routes require a valid Bearer JWT with admin privileges.
// Requests without a token must receive 401.
// Requests with a non-admin token must receive 403.
// Requests with a valid admin token must reach the handler (≥200, not 401/403).
//
// MOCKING STRATEGY
// ────────────────
// @workspace/db — pool mocked to return empty rows for all queries (DDL + reads)
//   so tests don't need a real database.
// ../middleware/security.js — reimplemented against TEST_SECRET, matching the
//   real JWT-verify logic; requireAdmin checks req.verifiedIsAdmin.
// A minimal Express app mounts only the log-agg router so no unrelated routes
// interfere.

import { describe, it, expect, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

const TEST_SECRET = "smoke-log-agg-auth-123";
process.env.SESSION_SECRET = TEST_SECRET;

// ── @workspace/db mock ────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(async (sql: string) => {
      if (/CREATE\s+TABLE/i.test(sql)) return { rows: [] };
      return { rows: [] };
    }),
    connect: vi.fn(async () => ({ query: vi.fn(async () => ({ rows: [] })), release: vi.fn() })),
  },
  db: { execute: vi.fn(async () => ({ rows: [] })) },
}));

// ── ../middleware/security.js mock ────────────────────────────────────────────
vi.mock("../middleware/security.js", () => {
  const jwtMod = require("jsonwebtoken");
  return {
    requireAuth: (req: any, res: any, next: any) => {
      const header = (req.headers.authorization ?? "") as string;
      const token  = header.startsWith("Bearer ") ? header.slice(7) : "";
      if (!token) { res.status(401).json({ error: "Unauthorized" }); return; }
      try {
        const payload = jwtMod.verify(token, TEST_SECRET) as { email: string; isAdmin: boolean };
        req.verifiedEmail   = payload.email;
        req.verifiedIsAdmin = !!payload.isAdmin;
        next();
      } catch {
        res.status(401).json({ error: "Unauthorized" });
      }
    },
    requireAdmin: (req: any, res: any, next: any) => {
      if (!req.verifiedIsAdmin) {
        res.status(403).json({ error: "Admin access required" });
        return;
      }
      next();
    },
    requireSuperAdmin:  (_: any, __: any, next: any) => next(),
    requireKojie:       (_: any, __: any, next: any) => next(),
    requireActionToken: (_action: string) => (_: any, __: any, next: any) => next(),
    optionalAuth:       (_: any, __: any, next: any) => next(),
    isAdmin:            () => false,
    generateToken:      (email: string, isAdmin: boolean) =>
      jwtMod.sign({ email, isAdmin }, TEST_SECRET, { expiresIn: "1h" }),
    verifyToken: (token: string) => {
      try { return jwtMod.verify(token, TEST_SECRET); } catch { return null; }
    },
  };
});

// ── Token factories ───────────────────────────────────────────────────────────
function adminToken() {
  return jwt.sign({ email: "admin@guardianposse.com", isAdmin: true }, TEST_SECRET, { expiresIn: "1h" });
}
function userToken() {
  return jwt.sign({ email: "user@example.com", isAdmin: false }, TEST_SECRET, { expiresIn: "1h" });
}

// ── Minimal server ────────────────────────────────────────────────────────────
async function boot(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;
  const { default: logAggRouter } = await import("./log-agg.js");

  const app = express();
  app.use(express.json());
  // Mount at /api/log-agg to match the production mount point in routes/index.ts
  // so that /stats → /api/log-agg/stats, /query → /api/log-agg/query, etc.
  app.use("/api/log-agg", logAggRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function close(s: http.Server) {
  return new Promise<void>((res, rej) => s.close((e) => (e ? rej(e) : res())));
}

// ── Tests ─────────────────────────────────────────────────────────────────────
describe("/api/log-agg/* — auth gate", () => {

  it("A1 — GET /api/log-agg/stats returns 401 with no token", async () => {
    const { server, base } = await boot();
    try {
      const res = await fetch(`${base}/api/log-agg/stats`);
      expect(res.status).toBe(401);
    } finally {
      await close(server);
    }
  });

  it("A2 — GET /api/log-agg/stats returns 403 for a non-admin user token", async () => {
    const { server, base } = await boot();
    try {
      const res = await fetch(`${base}/api/log-agg/stats`, {
        headers: { Authorization: `Bearer ${userToken()}` },
      });
      expect(res.status).toBe(403);
    } finally {
      await close(server);
    }
  });

  it("A3 — GET /api/log-agg/stats returns 200 for a valid admin token", async () => {
    const { server, base } = await boot();
    try {
      const res = await fetch(`${base}/api/log-agg/stats`, {
        headers: { Authorization: `Bearer ${adminToken()}` },
      });
      // Handler reaches the DB (returns ok: true with empty rows)
      expect(res.status).toBe(200);
      const body = await res.json() as { ok: boolean };
      expect(body.ok).toBe(true);
    } finally {
      await close(server);
    }
  });

  it("A4 — POST /api/log-agg/query returns 401 with no token", async () => {
    const { server, base } = await boot();
    try {
      const res = await fetch(`${base}/api/log-agg/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "test", from: new Date(0).toISOString(), to: new Date().toISOString() }),
      });
      expect(res.status).toBe(401);
    } finally {
      await close(server);
    }
  });

  it("A5 — POST /api/log-agg/alerts/webhook-test returns 401 with no token", async () => {
    const { server, base } = await boot();
    try {
      const res = await fetch(`${base}/api/log-agg/alerts/webhook-test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: "https://example.com/hook" }),
      });
      expect(res.status).toBe(401);
    } finally {
      await close(server);
    }
  });

});
