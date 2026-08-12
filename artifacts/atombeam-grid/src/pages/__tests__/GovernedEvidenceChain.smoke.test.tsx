/**
 * Module-integrity smoke test — atombeam-grid GovernedEvidenceChain
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("atombeam-grid GovernedEvidenceChain — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../GovernedEvidenceChain");
    expect(typeof mod.default).toBe("function");
  });
});
