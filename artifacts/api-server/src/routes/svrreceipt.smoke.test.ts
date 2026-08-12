// ── Module-integrity smoke: svrreceipt route ─────────────────────────────────────
import { describe, it, expect } from "vitest";

describe("svrreceipt route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./svrreceipt.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
