/**
 * FAM-FCC — Fleet Command Cryptography Suite smoke tests
 * GP-#2130–#2139 · GP-NP-124 (preparing)
 *
 * Verifies: module integrity, fccTablesReady, all routes registered,
 * HTTP methods correct per invention.
 *
 * Security: NIST SP 800-53 SC-8/9/12/13, AU-2/3/10, SI-7
 *           CMMC SC.L2-3.13.8/10 · NSA CNSA 2.0 · STIG AES-256-GCM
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

let mod: {
  default: RouterLike;
  fccTablesReady: Promise<void>;
  COMMAND_TYPES: readonly string[];
};

beforeAll(async () => {
  mod = await import("../fleet-command-crypto.js");
  await mod.fccTablesReady;
});

// ── Module integrity ──────────────────────────────────────────────────────────

describe("FAM-FCC fleet-command-crypto — module integrity", () => {
  it("exports a default Express router without crash (GP-#2130 FCCA)", () => {
    expect(mod.default).toBeDefined();
    expect(typeof mod.default.stack).toBe("object");
  });

  it("exports fccTablesReady promise (GP-#2137 FCCH)", () => {
    expect(mod.fccTablesReady).toBeInstanceOf(Promise);
  });

  it("exports COMMAND_TYPES with all 7 command types", () => {
    expect(mod.COMMAND_TYPES).toContain("reboot");
    expect(mod.COMMAND_TYPES).toContain("update");
    expect(mod.COMMAND_TYPES).toContain("config-push");
    expect(mod.COMMAND_TYPES).toContain("health-check");
    expect(mod.COMMAND_TYPES).toContain("quarantine");
    expect(mod.COMMAND_TYPES).toContain("clear-quarantine");
    expect(mod.COMMAND_TYPES).toContain("custom");
  });
});

// ── Route coverage ────────────────────────────────────────────────────────────

describe("FAM-FCC fleet-command-crypto — route coverage (GP-#2130–#2139)", () => {
  function paths() {
    return mod.default.stack.filter(l => l.route).map(l => l.route!.path);
  }
  function methodsMap() {
    return mod.default.stack
      .filter(l => l.route)
      .map(l => ({ path: l.route!.path, methods: l.route!.methods }));
  }

  it("GET /inventions — FCCA anchor + crypto note (GP-#2130)", () => {
    const r = methodsMap().find(r => r.path === "/inventions");
    expect(r?.methods["get"]).toBe(true);
  });

  it("POST /command — FCCA+FCCB+FCCC+FCCD+FCCG+FCCH dispatch (GP-#2130–#2133)", () => {
    const r = methodsMap().find(r => r.path === "/command");
    expect(r?.methods["post"]).toBe(true);
  });

  it("POST /receipt — FCCE+FCCF+FCCH receipt+forward-secrecy (GP-#2134–#2135)", () => {
    const r = methodsMap().find(r => r.path === "/receipt");
    expect(r?.methods["post"]).toBe(true);
  });

  it("GET /pending — FCCD pending queue (GP-#2133)", () => {
    const r = methodsMap().find(r => r.path === "/pending");
    expect(r?.methods["get"]).toBe(true);
  });

  it("GET /command-log — FCCH audit chain (GP-#2137)", () => {
    const r = methodsMap().find(r => r.path === "/command-log");
    expect(r?.methods["get"]).toBe(true);
  });

  it("GET /fleet-status — FCCA per-node breakdown (GP-#2130)", () => {
    const r = methodsMap().find(r => r.path === "/fleet-status");
    expect(r?.methods["get"]).toBe(true);
  });

  it("POST /compliance-evidence — FCCI+FCCQ (GP-#2138–#2139)", () => {
    const r = methodsMap().find(r => r.path === "/compliance-evidence");
    expect(r?.methods["post"]).toBe(true);
  });

  it("all 7 required routes present", () => {
    const p = paths();
    const required = [
      "/inventions", "/command", "/receipt",
      "/pending", "/command-log", "/fleet-status",
      "/compliance-evidence",
    ];
    for (const route of required) {
      expect(p, `missing: ${route}`).toContain(route);
    }
  });
});
