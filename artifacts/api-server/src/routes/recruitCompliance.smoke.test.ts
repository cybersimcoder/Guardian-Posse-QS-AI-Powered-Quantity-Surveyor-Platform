// ── Module-integrity smoke: recruitCompliance route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("recruitCompliance route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./recruitCompliance.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
