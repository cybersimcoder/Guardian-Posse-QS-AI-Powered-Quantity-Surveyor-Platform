// ── Module-integrity smoke: supply-chain route ─────────────────────────────────────
import { describe, it, expect } from "vitest";

describe("supply-chain route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./supply-chain.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
