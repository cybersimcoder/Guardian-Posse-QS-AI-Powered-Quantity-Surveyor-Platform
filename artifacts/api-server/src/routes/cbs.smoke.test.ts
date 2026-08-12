// ── Module-integrity smoke: cbs route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("cbs route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./cbs.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
