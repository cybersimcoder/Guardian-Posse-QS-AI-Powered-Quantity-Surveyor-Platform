/**
 * Module-integrity smoke test — ai-governance-evidence PciDssEvidence
 * Page uses FrameworkEvidencePage / live API fetch — module-integrity-only.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence PciDssEvidence — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../PciDssEvidence");
    expect(typeof mod.default).toBe("function");
  });

  it("exports a FrameworkMeta (FW) with the correct hubId", async () => {
    const { FW } = await import("../PciDssEvidence");
    expect(FW.hubId).toBe("pci-hub");
    expect(FW.families.length).toBeGreaterThan(0);
  });
});
