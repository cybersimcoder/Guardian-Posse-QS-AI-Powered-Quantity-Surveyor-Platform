// ── Smoke guard: ai-governer-governance route ─────────────────────────────────
// Route hits the DB for governance-feed; verify module loads without crashing.
import { describe, it, expect } from "vitest";

describe("ai-governer-governance route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./ai-governer-governance.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
