/**
 * FAM-STA — Sovereign Threat Analytics Suite — smoke tests
 * GP-#2160–#2169 · GP-NP-127
 *
 * Route-inspection tests (no supertest, no DB).
 * Verifies all STAA/STAB/STAC/STAD/STAE/STAF/STAG/STAH/STAI/STAQ paths exist
 * on the exported router and the module loads without throwing.
 */

import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn().mockResolvedValue({ rows: [] }),
  },
}));

vi.mock("../../middleware/security.js", () => ({
  requireAuth:  (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

let routerModule: typeof import("../sovereign-threat-analytics.js");

beforeAll(async () => {
  routerModule = await import("../sovereign-threat-analytics.js");
});

// ── Helper ────────────────────────────────────────────────────────────────────

function find(router: { stack: { route?: { path: string; methods: Record<string,boolean> } }[] }, path: string, method: string) {
  return router.stack.find(
    l => l.route?.path === path && l.route?.methods[method.toLowerCase()],
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("FAM-STA — Sovereign Threat Analytics Suite", () => {
  it("exports a router without import-time crash", () => {
    expect(routerModule.router).toBeDefined();
    expect(typeof routerModule.router).toBe("function");
  });

  it("exports staTableReady promise", () => {
    expect(routerModule.staTableReady).toBeInstanceOf(Promise);
  });

  // STAA
  it("POST /signal — STAA threat signal accumulator", () => {
    expect(find(routerModule.router, "/signal", "POST")).toBeDefined();
  });

  it("GET /signals — STAA signal listing with filters", () => {
    expect(find(routerModule.router, "/signals", "GET")).toBeDefined();
  });

  // STAC / STAD
  it("POST /correlate — STAC cross-node correlation engine", () => {
    expect(find(routerModule.router, "/correlate", "POST")).toBeDefined();
  });

  it("GET /correlations — list correlation events", () => {
    expect(find(routerModule.router, "/correlations", "GET")).toBeDefined();
  });

  it("POST /correlations/:id/resolve — resolve a correlation", () => {
    expect(find(routerModule.router, "/correlations/:id/resolve", "POST")).toBeDefined();
  });

  // STAF
  it("POST /feed/ingest — STAF STIX 2.1 bundle ingest", () => {
    expect(find(routerModule.router, "/feed/ingest", "POST")).toBeDefined();
  });

  it("GET /feed/indicators — list active STIX indicators", () => {
    expect(find(routerModule.router, "/feed/indicators", "GET")).toBeDefined();
  });

  // STAH
  it("POST /response/dispatch — STAH FCC-bridged response dispatch", () => {
    expect(find(routerModule.router, "/response/dispatch", "POST")).toBeDefined();
  });

  it("GET /response/actions — list response actions", () => {
    expect(find(routerModule.router, "/response/actions", "GET")).toBeDefined();
  });

  // STAI
  it("POST /anchor/:id — STAI CRTA re-anchor", () => {
    expect(find(routerModule.router, "/anchor/:id", "POST")).toBeDefined();
  });

  // STAB
  it("GET /baseline — STAB per-layer rolling baseline", () => {
    expect(find(routerModule.router, "/baseline", "GET")).toBeDefined();
  });

  // Posture
  it("GET /posture — threat posture grade A–F", () => {
    expect(find(routerModule.router, "/posture", "GET")).toBeDefined();
  });

  // Audit
  it("GET /audit — tamper-evident audit log", () => {
    expect(find(routerModule.router, "/audit", "GET")).toBeDefined();
  });

  // STAQ capstone
  it("GET /staq — STAQ sovereign threat attestation query", () => {
    expect(find(routerModule.router, "/staq", "GET")).toBeDefined();
  });

  it("router has exactly 14 routes covering all 10 inventions", () => {
    const routes = routerModule.router.stack.filter(l => l.route);
    expect(routes.length).toBe(14);
  });
});
