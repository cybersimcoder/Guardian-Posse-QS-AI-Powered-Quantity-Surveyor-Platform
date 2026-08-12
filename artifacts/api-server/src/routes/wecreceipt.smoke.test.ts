// ── Module-integrity smoke: wecreceipt route ─────────────────────────────────────
import { describe, it, expect } from "vitest";

describe("wecreceipt route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./wecreceipt.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
