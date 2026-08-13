/**
 * FAM-HNC — Hub Network Control Suite smoke tests
 * GP-#2140–#2149 · GP-NP-125 (preparing)
 *
 * Verifies: module imports without crash, hncTablesReady promise,
 * NODE_TIERS export, all routes registered with correct HTTP methods.
 *
 * Security: NIST SP 800-53 SC-7/20/21/22, AC-3/4, CM-6/7/8, SI-3/4
 *           CMMC SC.L2-3.13.1/6, AC.L2-3.1.3 · IEC 62443-3-3 SR 5.1/5.2
 *           NERC CIP-005 · EO 14028 §3
 */

import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn().mockResolvedValue({ rows: [] }),
  },
  sql: Object.assign(
    (strings: TemplateStringsArray, ...vals: unknown[]) => ({ strings, vals }),
    { raw: (s: string) => s },
  ),
}));

vi.mock("../../middleware/security.js", () => ({
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

process.env["SESSION_SECRET"] = "test-session-secret";

type RouterLike = {
  stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }>;
};

let mod: {
  default: RouterLike;
  hncTablesReady: Promise<void>;
  NODE_TIERS: readonly string[];
};

beforeAll(async () => {
  mod = await import("../hub-network-control.js");
  await mod.hncTablesReady;
});

describe("FAM-HNC hub-network-control — module integrity", () => {
  it("exports a default Express router without crash (GP-#2140 HNCA)", () => {
    expect(mod.default).toBeDefined();
    expect(typeof mod.default.stack).toBe("object");
  });

  it("exports hncTablesReady promise (GP-#2147 HNCH)", () => {
    expect(mod.hncTablesReady).toBeInstanceOf(Promise);
  });

  it("exports NODE_TIERS with all 4 tiers (GP-#2143 HNCD)", () => {
    expect(mod.NODE_TIERS).toContain("standard");
    expect(mod.NODE_TIERS).toContain("arcs-certifier");
    expect(mod.NODE_TIERS).toContain("pq-sentinel");
    expect(mod.NODE_TIERS).toContain("c2-edge");
    expect(mod.NODE_TIERS).toHaveLength(4);
  });
});

describe("FAM-HNC hub-network-control — route coverage (GP-#2140–#2149)", () => {
  function paths() {
    return mod.default.stack.filter(l => l.route).map(l => l.route!.path);
  }
  /** Find the first stack entry that matches BOTH path AND method */
  function find(path: string, method: string) {
    return mod.default.stack
      .filter(l => l.route)
      .find(l => l.route!.path === path && l.route!.methods[method] === true);
  }

  it("GET /inventions — HNCA anchor (GP-#2140)", () => {
    expect(find("/inventions", "get")).toBeTruthy();
  });

  it("POST /policy — HNCA+HNCB+HNCD policy engine (GP-#2140–#2143)", () => {
    expect(find("/policy", "post")).toBeTruthy();
  });

  it("GET /policies — HNCD policy list (GP-#2143)", () => {
    expect(find("/policies", "get")).toBeTruthy();
  });

  it("POST /isolate — HNCB isolation controller (GP-#2141)", () => {
    expect(find("/isolate", "post")).toBeTruthy();
  });

  it("POST /restore — HNCB restore from isolation (GP-#2141)", () => {
    expect(find("/restore", "post")).toBeTruthy();
  });

  it("POST /dns — HNCC hub DNS authority (GP-#2142)", () => {
    expect(find("/dns", "post")).toBeTruthy();
  });

  it("GET /dns — HNCC DNS record list (GP-#2142)", () => {
    expect(find("/dns", "get")).toBeTruthy();
  });

  it("POST /firewall/push — HNCE firewall distributor (GP-#2144)", () => {
    expect(find("/firewall/push", "post")).toBeTruthy();
  });

  it("GET /firewall/profiles — HNCE profile listing (GP-#2144)", () => {
    expect(find("/firewall/profiles", "get")).toBeTruthy();
  });

  it("POST /anomaly — HNCF anomaly detector (GP-#2145)", () => {
    expect(find("/anomaly", "post")).toBeTruthy();
  });

  it("GET /anomalies — HNCF anomaly list (GP-#2145)", () => {
    expect(find("/anomalies", "get")).toBeTruthy();
  });

  it("POST /anomaly/:id/resolve — HNCF resolve (GP-#2145)", () => {
    expect(find("/anomaly/:id/resolve", "post")).toBeTruthy();
  });

  it("POST /health — HNCG health report (GP-#2146)", () => {
    expect(find("/health", "post")).toBeTruthy();
  });

  it("GET /health — HNCG fleet health (GP-#2146)", () => {
    expect(find("/health", "get")).toBeTruthy();
  });

  it("GET /audit — HNCH audit chain (GP-#2147)", () => {
    expect(find("/audit", "get")).toBeTruthy();
  });

  it("POST /compliance-evidence — HNCI+HNCQ (GP-#2148–#2149)", () => {
    expect(find("/compliance-evidence", "post")).toBeTruthy();
  });

  it("all 15 required routes present", () => {
    const p = paths();
    const required = [
      "/inventions", "/policy", "/policies",
      "/isolate", "/restore",
      "/dns",
      "/firewall/push", "/firewall/profiles",
      "/anomaly", "/anomalies", "/anomaly/:id/resolve",
      "/health",
      "/audit", "/compliance-evidence",
    ];
    for (const route of required) {
      expect(p, `missing: ${route}`).toContain(route);
    }
  });
});
