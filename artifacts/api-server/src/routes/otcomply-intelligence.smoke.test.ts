// ── Smoke guard: otcomply-intelligence route ──────────────────────────────────
// Verify the module loads without crashing.

import { describe, it, expect } from "vitest";

describe("otcomply-intelligence route — module integrity", () => {
  it("exports a default express Router", async () => {
    const { default: router } = await import("./otcomply-intelligence.js");
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });

  it("registers the server-mediated VeriGate evidence projection route", async () => {
    const { default: router } = await import("./otcomply-intelligence.js");
    const paths = (router as any).stack
      .filter((layer: any) => layer.route)
      .map((layer: any) => layer.route.path);
    expect(paths).toContain("/evidence/import/verigate-run");
  });
});
