/**
 * FAM-SCM — Sovereign Configuration Management — smoke tests
 * GP-#2180–#2189 · GP-NP-129
 */

import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }) },
}));

vi.mock("../../middleware/security.js", () => ({
  requireAuth:  (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

let m: typeof import("../sovereign-config-management.js");

beforeAll(async () => {
  m = await import("../sovereign-config-management.js");
});

function find(
  router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] },
  path: string, method: string,
) {
  return router.stack.find(
    l => l.route?.path === path && l.route?.methods[method.toLowerCase()],
  );
}

describe("FAM-SCM — Sovereign Configuration Management", () => {
  it("exports router without import-time crash", () => {
    expect(m.router).toBeDefined();
    expect(typeof m.router).toBe("function");
  });

  it("exports scmTableReady promise", () => {
    expect(m.scmTableReady).toBeInstanceOf(Promise);
  });

  // SCMA
  it("POST /baseline — SCMA baseline creation + HMAC seal", () => {
    expect(find(m.router, "/baseline", "POST")).toBeDefined();
  });
  it("GET /baselines — list baselines", () => {
    expect(find(m.router, "/baselines", "GET")).toBeDefined();
  });

  // SCMB
  it("POST /baselines/:id/broadcast — SCMB distribute to Pi fleet via FCC", () => {
    expect(find(m.router, "/baselines/:id/broadcast", "POST")).toBeDefined();
  });

  // SCMI verify
  it("POST /baselines/:id/verify — SCMI post-change re-seal + CRTA", () => {
    expect(find(m.router, "/baselines/:id/verify", "POST")).toBeDefined();
  });

  // SCMD / SCMC
  it("POST /drift — SCMD drift detection + SCMC multi-node correlation", () => {
    expect(find(m.router, "/drift", "POST")).toBeDefined();
  });
  it("GET /drift — list drift events", () => {
    expect(find(m.router, "/drift", "GET")).toBeDefined();
  });
  it("POST /drift/:id/acknowledge — acknowledge a drift event", () => {
    expect(find(m.router, "/drift/:id/acknowledge", "POST")).toBeDefined();
  });

  // SCMF
  it("POST /change-order — SCMF request a governed change", () => {
    expect(find(m.router, "/change-order", "POST")).toBeDefined();
  });
  it("GET /change-orders — list change orders", () => {
    expect(find(m.router, "/change-orders", "GET")).toBeDefined();
  });

  // SCMG
  it("POST /change-orders/:id/approve — SCMG approve + dispatch via FCC", () => {
    expect(find(m.router, "/change-orders/:id/approve", "POST")).toBeDefined();
  });
  it("POST /change-orders/:id/reject — reject a change order", () => {
    expect(find(m.router, "/change-orders/:id/reject", "POST")).toBeDefined();
  });

  // SCMH
  it("GET /rollup — SCMH fleet configuration health rollup", () => {
    expect(find(m.router, "/rollup", "GET")).toBeDefined();
  });

  // SCMC posture
  it("GET /posture — SCMC fleet config posture grade A–F", () => {
    expect(find(m.router, "/posture", "GET")).toBeDefined();
  });

  // Audit
  it("GET /audit — tamper-evident audit log", () => {
    expect(find(m.router, "/audit", "GET")).toBeDefined();
  });

  // SCMQ
  it("GET /scmq — SCMQ sovereign config query capstone", () => {
    expect(find(m.router, "/scmq", "GET")).toBeDefined();
  });

  it("router has exactly 15 routes covering all 10 inventions", () => {
    const routes = m.router.stack.filter(l => l.route);
    expect(routes.length).toBe(15);
  });
});
