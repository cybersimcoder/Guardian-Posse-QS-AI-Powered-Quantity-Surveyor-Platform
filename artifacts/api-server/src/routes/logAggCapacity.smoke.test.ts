import { describe, it, expect } from "vitest";

// ── LGCO-CR GP-#1884 + LGWA-CR GP-#1885 smoke tests ─────────────────────────
// Verifies the new capacity and compliance-archive routes export valid Routers
// without import-time crashes. Does NOT hit the database.

describe("log-agg capacity + WORM archive — module integrity", () => {
  it("log-agg module imports without throw", async () => {
    // The publicLogAggRouter and protected router are both exported from the
    // same module; ensure the new routes did not break the import graph.
    const mod = await import("../routes/log-agg.js");
    expect(mod.publicLogAggRouter).toBeDefined();
    expect(typeof mod.publicLogAggRouter).toBe("function");
  });

  it("publicLogAggRouter has at least one route layer (ingest)", async () => {
    const { publicLogAggRouter } = await import("../routes/log-agg.js");
    const stack = (publicLogAggRouter as unknown as { stack?: unknown[] }).stack;
    expect(Array.isArray(stack)).toBe(true);
    expect((stack as unknown[]).length).toBeGreaterThan(0);
  });
});
