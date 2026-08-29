import { describe, it, expect } from "vitest";

describe("cmmc-evidence-hub route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./cmmc-evidence-hub.js");
    expect(typeof mod.default).toBe("function");
  });

  it("keeps the Level 2 catalog at 110 unique Revision 2 requirements across 14 domains", async () => {
    const { CMMC_LEVEL_2_BASELINE } = await import("./cmmc-evidence-hub.js");
    expect(CMMC_LEVEL_2_BASELINE.nistBaseline).toBe("NIST SP 800-171 Revision 2");
    expect(CMMC_LEVEL_2_BASELINE.requirementCount).toBe(110);
    expect(CMMC_LEVEL_2_BASELINE.domainCount).toBe(14);
    expect(CMMC_LEVEL_2_BASELINE.phaseStatus).toContain("Phase II suspended July 13, 2026");
    expect(CMMC_LEVEL_2_BASELINE.lastReviewed).toBe("2026-08-29");
    expect(CMMC_LEVEL_2_BASELINE.sources).toHaveLength(3);
  });
});
