/**
 * Module-integrity smoke test — atombeam-grid RiskRegister
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("atombeam-grid RiskRegister — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../RiskRegister");
    expect(typeof mod.default).toBe("function");
  });
});
