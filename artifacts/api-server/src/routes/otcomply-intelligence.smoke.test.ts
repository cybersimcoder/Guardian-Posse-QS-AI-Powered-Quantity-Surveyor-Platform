// ── Smoke guard: otcomply-intelligence route ──────────────────────────────────
// Verify the module loads without crashing.

import { describe, it, expect } from "vitest";

describe("otcomply-intelligence route — module integrity", () => {
  it("exports a default express Router", async () => {
    const { default: router } = await import("./otcomply-intelligence.js");
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
