/**
 * FAM-PIA — Pi Identity Attestation Suite smoke tests
 * GP-#2120–#2129 · GP-NP-123 (preparing)
 *
 * Verifies: module imports without crash, router export, piaTablesReady,
 * and all required routes registered for each invention.
 *
 * Security: NIST SP 800-193, 800-155 · CMMC CA.L2-3.12.3/4 · EO 14028 §4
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

process.env["GP_RELAY_JWT_SECRET"] = "test-hub-signing-key-32-bytes!!!!";
process.env["SESSION_SECRET"] = "test-session-secret";

type RouterLike = {
  stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }>;
};

let mod: { default: RouterLike; piaTablesReady: Promise<void> };

beforeAll(async () => {
  mod = await import("../pi-identity-attestation.js");
  await mod.piaTablesReady;
});

describe("FAM-PIA pi-identity-attestation — module integrity", () => {
  it("exports a default Express router without import-time crash (GP-#2120 PIAA)", () => {
    expect(mod.default).toBeDefined();
    expect(typeof mod.default.stack).toBe("object");
  });

  it("exports piaTablesReady promise (GP-#2127 PIAH)", () => {
    expect(mod.piaTablesReady).toBeInstanceOf(Promise);
  });
});

describe("FAM-PIA pi-identity-attestation — route coverage (GP-#2120–#2129)", () => {
  function paths() {
    return mod.default.stack.filter(l => l.route).map(l => l.route!.path);
  }
  function methods() {
    return mod.default.stack
      .filter(l => l.route)
      .map(l => ({ path: l.route!.path, methods: l.route!.methods }));
  }

  it("GET /inventions — PIAA anchor discovery (GP-#2120)", () => {
    expect(paths()).toContain("/inventions");
    const r = methods().find(r => r.path === "/inventions");
    expect(r?.methods["get"]).toBe(true);
  });

  it("POST /challenge — PIAC challenge-response engine (GP-#2122)", () => {
    const r = methods().find(r => r.path === "/challenge");
    expect(r?.methods["post"]).toBe(true);
  });

  it("POST /attest — PIAA+PIAB+PIAC+PIAD+PIAE+PIAH+PIAQ (GP-#2120–#2127/29)", () => {
    const r = methods().find(r => r.path === "/attest");
    expect(r?.methods["post"]).toBe(true);
  });

  it("POST /golden-record — PIAF golden record registry (GP-#2125)", () => {
    const r = methods().find(r => r.path === "/golden-record");
    expect(r?.methods["post"]).toBe(true);
  });

  it("GET /golden-records — PIAF registry listing (GP-#2125)", () => {
    const r = methods().find(r => r.path === "/golden-records");
    expect(r?.methods["get"]).toBe(true);
  });

  it("GET /attestation-log — PIAH audit chain (GP-#2127)", () => {
    const r = methods().find(r => r.path === "/attestation-log");
    expect(r?.methods["get"]).toBe(true);
  });

  it("GET /quarantine — PIAG remediation list (GP-#2126)", () => {
    const r = methods().find(r => r.path === "/quarantine");
    expect(r?.methods["get"]).toBe(true);
  });

  it("POST /quarantine/:id/clear — PIAG remediation clear (GP-#2126)", () => {
    const r = methods().find(r => r.path === "/quarantine/:id/clear");
    expect(r?.methods["post"]).toBe(true);
  });

  it("POST /compliance-evidence — PIAI+PIAQ (GP-#2128–#2129)", () => {
    const r = methods().find(r => r.path === "/compliance-evidence");
    expect(r?.methods["post"]).toBe(true);
  });

  it("all 9 required routes are present", () => {
    const p = paths();
    const required = [
      "/inventions", "/challenge", "/attest",
      "/golden-record", "/golden-records",
      "/attestation-log", "/quarantine", "/quarantine/:id/clear",
      "/compliance-evidence",
    ];
    for (const route of required) {
      expect(p, `missing route: ${route}`).toContain(route);
    }
  });
});
