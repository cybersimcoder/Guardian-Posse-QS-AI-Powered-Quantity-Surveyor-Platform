// ── Module-integrity smoke: motor-assets route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("motor-assets route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./motor-assets.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
