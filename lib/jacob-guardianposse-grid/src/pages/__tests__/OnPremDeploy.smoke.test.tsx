/**
 * Module-integrity smoke test — guardianposse-grid OnPremDeploy
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid OnPremDeploy — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../OnPremDeploy");
    expect(typeof mod.default).toBe("function");
  });
});
