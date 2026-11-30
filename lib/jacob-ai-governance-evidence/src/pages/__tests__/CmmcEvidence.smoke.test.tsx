/**
 * Module-integrity smoke test — ai-governance-evidence CmmcEvidence
 * Page uses useQuery / live API fetch — module-integrity-only to avoid QueryClientProvider.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence CmmcEvidence — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../CmmcEvidence");
    expect(typeof mod.default).toBe("function");
  }, 30_000); // Bounded cold module import; this is not a render-latency test.
});
