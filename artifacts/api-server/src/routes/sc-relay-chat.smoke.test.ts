// ── Module-integrity smoke: sc-relay-chat route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { describe, it, expect } from "vitest";

describe("sc-relay-chat route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./sc-relay-chat.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
});
