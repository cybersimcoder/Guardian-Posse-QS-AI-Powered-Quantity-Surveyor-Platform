// ── Smoke guard: legal-corpus route ──────────────────────────────────────────
// Verify the module loads and exports a router.

import { describe, it, expect } from "vitest";

describe("legal-corpus route — module integrity", () => {
  it("exports a default express Router", async () => {
    const { default: router } = await import("./legal-corpus.js");
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
