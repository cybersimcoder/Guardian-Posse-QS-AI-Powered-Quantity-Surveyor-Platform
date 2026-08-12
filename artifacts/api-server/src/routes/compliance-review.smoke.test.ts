// ── Module-integrity smoke: compliance-review route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("compliance-review route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./compliance-review.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
