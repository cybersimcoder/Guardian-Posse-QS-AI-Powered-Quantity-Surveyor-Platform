// ── Module-integrity smoke: sc-skill-packs route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("sc-skill-packs route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./sc-skill-packs.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
