/**
 * FAM-GPCR — Gov^rnd Chain Relay — smoke tests
 * GP-#2190–#2199 · GP-NP-130
 */

import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }) },
}));

vi.mock("../../middleware/security.js", () => ({
  requireAuth:  (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

// Mock the imported table-ready promises
vi.mock("../sovereign-threat-analytics.js", () => ({
  staTableReady: Promise.resolve(),
  router: {},
}));

vi.mock("../sovereign-config-management.js", () => ({
  scmTableReady: Promise.resolve(),
  router: {},
}));

let m: typeof import("../govrnd-chain-relay.js");

beforeAll(async () => {
  m = await import("../govrnd-chain-relay.js");
});

function find(
  router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] },
  path: string, method: string,
) {
  return router.stack.find(
    l => l.route?.path === path && l.route?.methods[method.toLowerCase()],
  );
}

describe("FAM-GPCR — Gov^rnd Chain Relay", () => {
  it("exports router without import-time crash", () => {
    expect(m.router).toBeDefined();
    expect(typeof m.router).toBe("function");
  });

  it("exports gpcrTableReady promise", () => {
    expect(m.gpcrTableReady).toBeInstanceOf(Promise);
  });

  // GPCRR + GPCRS
  it("POST /decision — GPCRR register + GPCRS fan-out to STA", () => {
    expect(find(m.router, "/decision", "POST")).toBeDefined();
  });
  it("GET /decisions — list council decisions", () => {
    expect(find(m.router, "/decisions", "GET")).toBeDefined();
  });
  it("GET /decisions/:id — decision detail", () => {
    expect(find(m.router, "/decisions/:id", "GET")).toBeDefined();
  });

  // GPCRD
  it("POST /decisions/:id/dispatch — GPCRD dispatch verdict to Pi fleet via FCC", () => {
    expect(find(m.router, "/decisions/:id/dispatch", "POST")).toBeDefined();
  });

  // GPCRF
  it("POST /decisions/:id/feedback — GPCRF operational outcome feedback", () => {
    expect(find(m.router, "/decisions/:id/feedback", "POST")).toBeDefined();
  });
  it("GET /feedback — list feedback loop entries", () => {
    expect(find(m.router, "/feedback", "GET")).toBeDefined();
  });

  it("POST /offline/queue — record a local Gov^rnd delivery", () => {
    expect(find(m.router, "/offline/queue", "POST")).toBeDefined();
  });
  it("POST /offline/record — record local or failed delivery", () => {
    expect(find(m.router, "/offline/record", "POST")).toBeDefined();
  });
  it("POST /offline/replay — replay the local Gov^rnd queue", () => {
    expect(find(m.router, "/offline/replay", "POST")).toBeDefined();
  });
  it("GET /offline/status — report explicit delivery states", () => {
    expect(find(m.router, "/offline/status", "GET")).toBeDefined();
  });

  // SCM council gate
  it("POST /scm-gate/:change_id — council vote on SCM change order", () => {
    expect(find(m.router, "/scm-gate/:change_id", "POST")).toBeDefined();
  });

  // GPCRC
  it("GET /correlate — GPCRC cross-family correlation", () => {
    expect(find(m.router, "/correlate", "GET")).toBeDefined();
  });

  // GPCRG
  it("GET /bridge-status — GPCRG unified sovereignty bridge status", () => {
    expect(find(m.router, "/bridge-status", "GET")).toBeDefined();
  });

  // GPCRH
  it("GET /rollup — GPCRH fleet governance rollup", () => {
    expect(find(m.router, "/rollup", "GET")).toBeDefined();
  });

  // GPCRI
  it("POST /anchor/:id — GPCRI CRTA re-anchor", () => {
    expect(find(m.router, "/anchor/:id", "POST")).toBeDefined();
  });

  // Audit
  it("GET /audit — tamper-evident audit log", () => {
    expect(find(m.router, "/audit", "GET")).toBeDefined();
  });

  // GPCRQ
  it("GET /gpcrq — GPCRQ capstone governance posture export", () => {
    expect(find(m.router, "/gpcrq", "GET")).toBeDefined();
  });

  it("POST /governance-run — executes the local governance proof contract", () => {
    expect(find(m.router, "/governance-run", "POST")).toBeDefined();
  });

  it("POST /governance-runs/:runId/replay — replays queued relay work", () => {
    expect(find(m.router, "/governance-runs/:runId/replay", "POST")).toBeDefined();
  });

  it("GET /governance-runs/:runId/export — exports owner-scoped structural evidence", () => {
    expect(find(m.router, "/governance-runs/:runId/export", "GET")).toBeDefined();
  });

  it("router has exactly 20 routes including proof and offline delivery contracts", () => {
    const routes = m.router.stack.filter(l => l.route);
    expect(routes.length).toBe(20);
  });
});
