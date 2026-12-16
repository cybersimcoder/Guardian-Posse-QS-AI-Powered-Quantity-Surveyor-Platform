/**
 * SACL auth-boundary smoke test
 *
 * Verifies:
 *   1. The standalone router does not apply the command's machine-key guard to
 *      read-only routes. This does not bypass or qualify the protected parent
 *      mount used by the application.
 *   2. Mutating routes (synthesize, command) require a SACL admin credential.
 *   3. Command dispatch rejects commands outside the allowed set.
 *   4. POST /api/agentic/report rejects unauthenticated calls.
 */

import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";

// Must be set BEFORE any module that reads process.env.SESSION_SECRET
process.env.SESSION_SECRET   = "test-sacl-auth-smoke-secret";
process.env.KOJIE_API_KEY    = "test-sacl-kojie-key";
process.env.MARKETING_API_KEY = "test-sacl-marketing-key";
process.env.RELAY_OPERATOR_KEY = "test-sacl-relay-key";
process.env.DATABASE_URL      = "postgresql://test";

// ── DB workspace mock (security.ts imports @workspace/db at module load) ──────
vi.mock("@workspace/db", () => {
  const mockPool = {
    query: vi.fn().mockResolvedValue({ rows: [] }),
    on: vi.fn(),
  };
  return { db: {}, pool: mockPool };
});

// ── Pool stub ─────────────────────────────────────────────────────────────────
// sacl.ts lazily imports pg; we intercept it so no real DB is needed.
vi.mock("pg", () => ({
  default: {
    Pool: vi.fn().mockImplementation(function MockPool() {
      return {
        query: vi.fn().mockResolvedValue({ rows: [] }),
        on: vi.fn(),
      };
    }),
  },
}));

import express from "express";
import saclRouter from "./sacl.js";

let server: http.Server;
let base: string;

beforeAll(async () => {
  // Never forward synthetic test commands through an inherited live relay.
  vi.stubEnv("GP_RELAY_ID", "");
  vi.stubEnv("GP_RELAY_JWT_SECRET", "test-sacl-relay-signing-only");
  const app = express();
  app.use(express.json());
  app.use(saclRouter);

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  try {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())));
  } finally {
    vi.unstubAllEnvs();
  }
});

async function api(
  method: "GET" | "POST",
  path: string,
  opts: { bearer?: string; body?: unknown } = {}
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.bearer) headers["Authorization"] = `Bearer ${opts.bearer}`;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let body: Record<string, unknown> = {};
  try { body = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, body };
}

// ── Read-only routes: no auth required ───────────────────────────────────────

describe("GET /api/agentic/status — no auth required", () => {
  it("does not return 401 without any Authorization header", async () => {
    const { status } = await api("GET", "/api/agentic/status");
    expect(status).not.toBe(401);
  });
});

describe("GET /api/agentic/reports — no auth required", () => {
  it("does not return 401 without any Authorization header", async () => {
    const { status } = await api("GET", "/api/agentic/reports");
    expect(status).not.toBe(401);
  });
});

describe("GET /api/agentic/metrics — no auth required", () => {
  it("does not return 401 without any Authorization header", async () => {
    const { status } = await api("GET", "/api/agentic/metrics");
    expect(status).not.toBe(401);
  });
});

describe("GET /api/agentic/intelligence — no auth required", () => {
  it("does not return 401 without any Authorization header", async () => {
    const { status } = await api("GET", "/api/agentic/intelligence");
    expect(status).not.toBe(401);
  });
});

// ── Mutating routes: SACL admin credential required ───────────────────────────

describe("POST /api/agentic/synthesize — SACL admin credential required", () => {
  it("returns 401 without Authorization header", async () => {
    const { status, body } = await api("POST", "/api/agentic/synthesize", { body: {} });
    expect(status).toBe(401);
    expect(body.ok).toBe(false);
  });

  it("returns 401 with a wrong key", async () => {
    const { status } = await api("POST", "/api/agentic/synthesize", {
      bearer: "definitely-wrong-key",
      body: {},
    });
    expect(status).toBe(401);
  });

  it("passes auth with KOJIE_API_KEY (may 500 if DB absent — not 401)", async () => {
    const { status } = await api("POST", "/api/agentic/synthesize", {
      bearer: process.env.KOJIE_API_KEY,
      body: {},
    });
    expect(status).not.toBe(401);
  });
});

describe("POST /api/agentic/command — admin credential + command allowlist", () => {
  it("returns 401 without Authorization header", async () => {
    const { status, body } = await api("POST", "/api/agentic/command", {
      body: { command: "status-check" },
    });
    expect(status).toBe(401);
    expect(body.ok).toBe(false);
  });

  it("returns 400 for a command not in the allowed set (even with valid key)", async () => {
    const { status, body } = await api("POST", "/api/agentic/command", {
      bearer: process.env.KOJIE_API_KEY,
      body: { command: "rm -rf /" },
    });
    expect(status).toBe(400);
    expect(body.ok).toBe(false);
  });

  it("passes auth + validation for an allowed command (may 500 — not 401/400)", async () => {
    const { status } = await api("POST", "/api/agentic/command", {
      bearer: process.env.KOJIE_API_KEY,
      body: { command: "status-check", targetNodeId: "test-node" },
    });
    expect(status).not.toBe(401);
    expect(status).not.toBe(400);
  });
});

// ── POST /api/agentic/report — machine key required ───────────────────────────

describe("POST /api/agentic/report — machine credential required", () => {
  it("returns 401 without Authorization header", async () => {
    const { status, body } = await api("POST", "/api/agentic/report", {
      body: { source: "pi", nodeId: "n1", type: "telemetry", payload: {} },
    });
    expect(status).toBe(401);
    expect(body.ok).toBe(false);
  });

  it("returns 401 with wrong key", async () => {
    const { status } = await api("POST", "/api/agentic/report", {
      bearer: "not-valid",
      body: { source: "pi", nodeId: "n1", type: "telemetry", payload: {} },
    });
    expect(status).toBe(401);
  });

  it("passes auth with KOJIE_API_KEY (may 500 if DB absent — not 401)", async () => {
    const { status } = await api("POST", "/api/agentic/report", {
      bearer: process.env.KOJIE_API_KEY,
      body: { source: "pi", nodeId: "n1", type: "telemetry", payload: {} },
    });
    expect(status).not.toBe(401);
  });
});
