/**
 * Module-integrity smoke test — guardianposse-grid C2LinkIntelligence
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid C2LinkIntelligence — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../C2LinkIntelligence");
    expect(typeof mod.default).toBe("function");
  });
});
