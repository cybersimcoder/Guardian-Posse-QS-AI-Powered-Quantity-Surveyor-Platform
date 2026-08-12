// ── Smoke guard: whop route module ───────────────────────────────────────────
// Whop SDK requires env config at runtime. Verify module exports a valid router.

import { describe, it, expect } from "vitest";

describe("whop route — module integrity", () => {
  it("exports a default express Router", async () => {
    const { default: whopRouter } = await import("./whop.js");
    expect(whopRouter).toBeDefined();
    expect(typeof whopRouter).toBe("function");
  });
});
