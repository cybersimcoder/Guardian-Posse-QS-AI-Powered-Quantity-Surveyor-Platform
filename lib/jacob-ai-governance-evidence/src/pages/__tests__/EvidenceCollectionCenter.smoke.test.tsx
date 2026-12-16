/**
 * Module-integrity smoke test — ai-governance-evidence EvidenceCollectionCenter
 * Page uses useQuery / live API fetch — module-integrity-only to avoid QueryClientProvider.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence EvidenceCollectionCenter — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../EvidenceCollectionCenter");
    expect(typeof mod.default).toBe("function");
  });
});
