/**
 * GP-#2102 GHNDASH-CR — GP Home Network API Smoke Tests
 * Verifies: module imports without error, router exports, table-bootstrap export.
 */
import { describe, it, expect, vi, beforeAll } from "vitest";

// ── Drizzle mock ────────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn().mockResolvedValue({ rows: [] }),
  },
  sql: Object.assign(
    (strings: TemplateStringsArray, ...vals: unknown[]) => ({ strings, vals }),
    { raw: (s: string) => s }
  ),
}));

vi.mock("../middleware/security.js", () => ({
  requireAuth:       (_req: unknown, _res: unknown, next: () => void) => next(),
  requireSuperAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

let router: { default: unknown; gpHomeTableReady: Promise<void> };

beforeAll(async () => {
  router = await import("../gp-home-network.js");
  await router.gpHomeTableReady;
});

describe("gp-home-network — module integrity", () => {
  it("exports a default Express router without import-time crash", () => {
    expect(router.default).toBeDefined();
    expect(typeof (router.default as { stack?: unknown }).stack).toBe("object");
  });

  it("exports gpHomeTableReady promise", () => {
    expect(router.gpHomeTableReady).toBeInstanceOf(Promise);
  });
});

describe("gp-home-network — route coverage", () => {
  it("registers POST /license-validate, GET /update-bundle/check, POST /register, POST /diagnostic, GET /devices routes", () => {
    const stack = (router.default as { stack: Array<{ route?: { path: string } }> }).stack;
    const paths = stack.filter(l => l.route).map(l => l.route!.path);

    expect(paths).toContain("/license-validate");
    expect(paths).toContain("/update-bundle/check");
    expect(paths).toContain("/update-bundle/download-token");
    expect(paths).toContain("/register");
    expect(paths).toContain("/diagnostic");
    expect(paths).toContain("/devices");
    expect(paths).toContain("/update-bundles");
  });
});
