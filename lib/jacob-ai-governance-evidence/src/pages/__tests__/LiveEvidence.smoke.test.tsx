/**
 * Module-integrity smoke test — ai-governance-evidence LiveEvidence.
 * The page owns three live queries, so this test intentionally verifies the
 * module boundary without mounting it outside a QueryClientProvider.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence LiveEvidence — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../LiveEvidence");
    expect(typeof mod.default).toBe("function");
  });
});