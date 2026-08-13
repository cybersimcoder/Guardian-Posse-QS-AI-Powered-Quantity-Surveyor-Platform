/**
 * FAM-PQR — Post-Quantum Key Rotation Suite smoke tests
 * GP-#2150–#2159 · GP-NP-126 (preparing)
 *
 * Verifies: module integrity, pqrTablesReady, all routes registered
 * with correct HTTP methods. Uses method+path combo (find pattern from HNC).
 *
 * Security: NIST SP 800-208 · NIST SP 800-57 · FIPS 203 · NSA CNSA 2.0
 *           CMMC SC.L2-3.13.10 · NIST SC-12/13 · EO 14028 §4
 */

import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn().mockResolvedValue({ rows: [{ max_epoch: null }] }),
  },
  sql: Object.assign(
    (strings: TemplateStringsArray, ...vals: unknown[]) => ({ strings, vals }),
    { raw: (s: string) => s },
  ),
}));

vi.mock("../../middleware/security.js", () => ({
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

process.env["GP_RELAY_JWT_SECRET"] = "test-hub-signing-key-32-bytes!!!!";
process.env["SESSION_SECRET"]      = "test-session-secret";

type RouterLike = {
  stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }>;
};

let mod: { default: RouterLike; pqrTablesReady: Promise<void> };

beforeAll(async () => {
  mod = await import("../pq-key-rotation.js");
  await mod.pqrTablesReady;
});

describe("FAM-PQR pq-key-rotation — module integrity", () => {
  it("exports a default Express router without crash (GP-#2150 PQRA)", () => {
    expect(mod.default).toBeDefined();
    expect(typeof mod.default.stack).toBe("object");
  });

  it("exports pqrTablesReady promise (GP-#2157 PQRH)", () => {
    expect(mod.pqrTablesReady).toBeInstanceOf(Promise);
  });
});

describe("FAM-PQR pq-key-rotation — route coverage (GP-#2150–#2159)", () => {
  function paths() {
    return mod.default.stack.filter(l => l.route).map(l => l.route!.path);
  }
  function find(path: string, method: string) {
    return mod.default.stack
      .filter(l => l.route)
      .find(l => l.route!.path === path && l.route!.methods[method] === true);
  }

  it("GET /inventions — PQRA anchor + crypto note (GP-#2150)", () => {
    expect(find("/inventions", "get")).toBeTruthy();
  });

  it("GET /current-epoch — PQRA active epoch (GP-#2150)", () => {
    expect(find("/current-epoch", "get")).toBeTruthy();
  });

  it("GET /epochs — PQRA epoch history (GP-#2150)", () => {
    expect(find("/epochs", "get")).toBeTruthy();
  });

  it("POST /generate — PQRB key generation (GP-#2151)", () => {
    expect(find("/generate", "post")).toBeTruthy();
  });

  it("POST /distribute — PQRC public key distribution (GP-#2152)", () => {
    expect(find("/distribute", "post")).toBeTruthy();
  });

  it("POST /adoption — PQRD Pi key adoption (GP-#2153)", () => {
    expect(find("/adoption", "post")).toBeTruthy();
  });

  it("GET /adoptions/:epoch — PQRG fleet adoption status (GP-#2156)", () => {
    expect(find("/adoptions/:epoch", "get")).toBeTruthy();
  });

  it("POST /complete — PQRG+PQRE+PQRQ rotation completion (GP-#2154–#2156,#2159)", () => {
    expect(find("/complete", "post")).toBeTruthy();
  });

  it("GET /schedule — PQRF rotation schedule (GP-#2155)", () => {
    expect(find("/schedule", "get")).toBeTruthy();
  });

  it("POST /schedule — PQRF schedule update (GP-#2155)", () => {
    expect(find("/schedule", "post")).toBeTruthy();
  });

  it("GET /audit — PQRH audit chain (GP-#2157)", () => {
    expect(find("/audit", "get")).toBeTruthy();
  });

  it("POST /compliance-evidence — PQRI+PQRQ (GP-#2158–#2159)", () => {
    expect(find("/compliance-evidence", "post")).toBeTruthy();
  });

  it("all 12 required routes present", () => {
    const p = paths();
    const required = [
      "/inventions", "/current-epoch", "/epochs",
      "/generate", "/distribute", "/adoption",
      "/adoptions/:epoch", "/complete",
      "/schedule", "/audit", "/compliance-evidence",
    ];
    for (const route of required) {
      expect(p, `missing: ${route}`).toContain(route);
    }
  });
});
