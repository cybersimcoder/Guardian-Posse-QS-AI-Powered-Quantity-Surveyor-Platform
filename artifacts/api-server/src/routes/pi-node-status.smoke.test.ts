// ── Module-integrity smoke: pi-node-status route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("pi-node-status route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./pi-node-status.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
