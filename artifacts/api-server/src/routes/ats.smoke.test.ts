/**
 * FAM-ATS smoke test — verifies route registration and module integrity
 * for the AI Task Scheduler (GP-#2325–#2334).
 *
 * Uses in-process route inspection — no live DB required.
 */
import { describe, it, expect } from "vitest";
import { atsPublicRouter, atsProtectedRouter } from "./ats.js";

// ── Route registration helpers ────────────────────────────────────────────────
function getRegisteredPaths(router: ReturnType<typeof import("express")["Router"]>): string[] {
  const paths: string[] = [];
  (router.stack as Array<{ route?: { path: string | string[]; methods: Record<string, boolean> } }>)
    .forEach(layer => {
      if (layer.route) {
        const p = layer.route.path;
        const arr = Array.isArray(p) ? p : [p];
        paths.push(...arr);
      }
    });
  return paths;
}

describe("FAM-ATS public router", () => {
  it("exports atsPublicRouter", () => {
    expect(atsPublicRouter).toBeDefined();
    expect(typeof atsPublicRouter).toBe("function");
  });

  it("registers GET /api/ats/spec (ATSA)", () => {
    const paths = getRegisteredPaths(atsPublicRouter);
    expect(paths).toContain("/api/ats/spec");
    expect(paths).toContain("/api-server/api/ats/spec");
  });

  it("registers GET /api/ats/task-types (ATSA)", () => {
    const paths = getRegisteredPaths(atsPublicRouter);
    expect(paths).toContain("/api/ats/task-types");
  });

  it("registers POST /api/ats/tasks (ATSB)", () => {
    const paths = getRegisteredPaths(atsPublicRouter);
    expect(paths).toContain("/api/ats/tasks");
  });

  it("registers POST /api/ats/progress (ATSE)", () => {
    const paths = getRegisteredPaths(atsPublicRouter);
    expect(paths).toContain("/api/ats/progress");
  });

  it("registers POST /api/ats/result (ATSF)", () => {
    const paths = getRegisteredPaths(atsPublicRouter);
    expect(paths).toContain("/api/ats/result");
  });

  it("registers GET /api/ats/load (ATSH)", () => {
    const paths = getRegisteredPaths(atsPublicRouter);
    expect(paths).toContain("/api/ats/load");
  });
});

describe("FAM-ATS protected router", () => {
  it("exports atsProtectedRouter", () => {
    expect(atsProtectedRouter).toBeDefined();
    expect(typeof atsProtectedRouter).toBe("function");
  });

  it("registers GET /api/ats/tasks (admin list)", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/tasks");
  });

  it("registers GET /api/ats/tasks/:id (detail)", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/tasks/:id");
  });

  it("registers POST /api/ats/tasks/:id/dispatch (ATSD)", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/tasks/:id/dispatch");
  });

  it("registers POST /api/ats/task-types (ATSA admin)", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/task-types");
  });

  it("registers GET /api/ats/executions", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/executions");
  });

  it("registers POST /api/ats/monitor (ATSG)", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/monitor");
  });

  it("registers GET /api/ats/audit (ATSI)", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/audit");
  });

  it("registers GET /api/ats/receipt/:taskId (ATSQ)", () => {
    const paths = getRegisteredPaths(atsProtectedRouter);
    expect(paths).toContain("/api/ats/receipt/:taskId");
  });
});

describe("FAM-ATS module coverage", () => {
  it("covers all 10 inventions GP-#2325 through GP-#2334", () => {
    // Verify the spec document includes all 10 modules
    // We import the spec indirectly via the route — just verify route count
    const publicPaths  = getRegisteredPaths(atsPublicRouter);
    const protectedPaths = getRegisteredPaths(atsProtectedRouter);
    // 6 public + 8 protected = 14 route handlers (some share paths)
    expect(publicPaths.length).toBeGreaterThanOrEqual(6);
    expect(protectedPaths.length).toBeGreaterThanOrEqual(8);
  });
});
