/**
 * Module-integrity smoke test — verified-legal-ai MutationAnalysis
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai MutationAnalysis — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../MutationAnalysis");
    expect(typeof mod.default).toBe("function");
  });
});
