/**
 * Module-integrity smoke test — guardianposse-grid OfflineGovernanceProof
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid OfflineGovernanceProof — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../OfflineGovernanceProof");
    expect(typeof mod.default).toBe("function");
  });
});
