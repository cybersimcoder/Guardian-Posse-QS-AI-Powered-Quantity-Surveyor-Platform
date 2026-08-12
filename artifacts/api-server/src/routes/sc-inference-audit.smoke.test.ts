// ── Module-integrity smoke: sc-inference-audit route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("sc-inference-audit route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./sc-inference-audit.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
