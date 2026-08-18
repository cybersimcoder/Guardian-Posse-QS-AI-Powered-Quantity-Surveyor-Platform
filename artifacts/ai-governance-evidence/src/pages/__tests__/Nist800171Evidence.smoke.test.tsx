/**
 * Module-integrity smoke test — ai-governance-evidence Nist800171Evidence
 * Page uses FrameworkEvidencePage / live API fetch — module-integrity-only.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence Nist800171Evidence — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Nist800171Evidence");
    expect(typeof mod.default).toBe("function");
  });

  it("exports a FrameworkMeta (FW) with the correct hubId and 14 families", async () => {
    const { FW } = await import("../Nist800171Evidence");
    expect(FW.hubId).toBe("nist800171-hub");
    // NIST 800-171 has 14 control families
    expect(FW.families.length).toBe(14);
  });
});
