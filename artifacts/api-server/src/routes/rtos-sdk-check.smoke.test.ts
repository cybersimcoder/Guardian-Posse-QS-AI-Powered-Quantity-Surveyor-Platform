// ── Module-integrity smoke: rtos-sdk-check route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("rtos-sdk-check route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./rtos-sdk-check.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
