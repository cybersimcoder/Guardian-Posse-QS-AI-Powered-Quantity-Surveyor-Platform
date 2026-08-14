/**
 * FAM-HTA — Hub Token Authority smoke tests
 * GP-#2110–#2119 · GP-NP-122 (preparing)
 *
 * Verifies: module imports without crash, router export, table-bootstrap
 * export, and all 9 routes registered across HTKA/HTPR/HTRV/HTRT/HTFL/HTAU/HTHS/HTEB.
 *
 * Security: NIST SP 800-53 IA-2/5/9, SC-12/13, AU-2/3/10/12
 *           CMMC IA.L2-3.5.3/4 · FIPS 140-3 · EO 14028 §4
 */

import { describe, it, expect, vi, beforeAll } from "vitest";

// ── @workspace/db mock ───────────────────────────────────────────────────────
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

let mod: { default: RouterLike; htaTablesReady: Promise<void> };

beforeAll(async () => {
  mod = await import("../hub-token-authority.js");
  await mod.htaTablesReady;
});

// ── Module integrity ──────────────────────────────────────────────────────────

describe("FAM-HTA hub-token-authority — module integrity", () => {
  it("exports a default Express router without import-time crash (GP-#2110 HTKA)", () => {
    expect(mod.default).toBeDefined();
    expect(typeof mod.default.stack).toBe("object");
  });

  it("exports htaTablesReady promise (GP-#2114 HTAU)", () => {
    expect(mod.htaTablesReady).toBeInstanceOf(Promise);
  });
});

// ── Route coverage ────────────────────────────────────────────────────────────

describe("FAM-HTA hub-token-authority — route coverage (GP-#2110–#2119)", () => {
  function routePaths() {
    return mod.default.stack.filter(l => l.route).map(l => l.route!.path);
  }
  function routeMethods() {
    return mod.default.stack
      .filter(l => l.route)
      .map(l => ({ path: l.route!.path, methods: l.route!.methods }));
  }

  it("registers /inventions (HTKA)", () => {
    expect(routePaths()).toContain("/inventions");
  });

  it("registers /pi-register and /pi-verify as POST (HTPR GP-#2111)", () => {
    const methods = routeMethods();
    const reg = methods.find(r => r.path === "/pi-register");
    const ver = methods.find(r => r.path === "/pi-verify");
    expect(reg?.methods["post"]).toBe(true);
    expect(ver?.methods["post"]).toBe(true);
  });

  it("registers /pi-revoke as POST (HTRV GP-#2112)", () => {
    const rev = routeMethods().find(r => r.path === "/pi-revoke");
    expect(rev?.methods["post"]).toBe(true);
  });

  it("registers /key-rotate as POST (HTRT GP-#2113)", () => {
    const rot = routeMethods().find(r => r.path === "/key-rotate");
    expect(rot?.methods["post"]).toBe(true);
  });

  it("registers /fleet-liveness as GET (HTFL GP-#2116)", () => {
    const fl = routeMethods().find(r => r.path === "/fleet-liveness");
    expect(fl?.methods["get"]).toBe(true);
  });

  it("registers /audit-log as GET (HTAU GP-#2114)", () => {
    const log = routeMethods().find(r => r.path === "/audit-log");
    expect(log?.methods["get"]).toBe(true);
  });

  it("registers /health-score as GET (HTHS GP-#2115)", () => {
    const hs = routeMethods().find(r => r.path === "/health-score");
    expect(hs?.methods["get"]).toBe(true);
  });

  it("registers /evidence-bundle as POST (HTEB GP-#2118, closes HTCR GP-#2119)", () => {
    const eb = routeMethods().find(r => r.path === "/evidence-bundle");
    expect(eb?.methods["post"]).toBe(true);
  });

  it("registers /status as GET (hub connectivity check — no admin required)", () => {
    const st = routeMethods().find(r => r.path === "/status");
    expect(st?.methods["get"]).toBe(true);
  });

  it("all 10 required routes are present", () => {
    const paths = routePaths();
    const required = [
      "/inventions",
      "/status",
      "/pi-register", "/pi-verify",
      "/pi-revoke", "/key-rotate",
      "/fleet-liveness", "/audit-log",
      "/health-score", "/evidence-bundle",
    ];
    for (const r of required) {
      expect(paths, `missing route: ${r}`).toContain(r);
    }
  });
});
