// ── Module-integrity smoke: vcg route ─────────────────────────────────────
import { describe, it, expect } from "vitest";

describe("vcg route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./vcg.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
