// ── Module-integrity smoke: crrreceipt route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("crrreceipt route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./crrreceipt.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
