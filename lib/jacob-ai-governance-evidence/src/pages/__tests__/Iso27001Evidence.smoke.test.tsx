/**
 * Module-integrity smoke test — ai-governance-evidence Iso27001Evidence
 * Page uses FrameworkEvidencePage / live API fetch — module-integrity-only.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence Iso27001Evidence — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Iso27001Evidence");
    expect(typeof mod.default).toBe("function");
  });

  it("exports a FrameworkMeta (FW) with the correct hubId", async () => {
    const { FW } = await import("../Iso27001Evidence");
    expect(FW.hubId).toBe("iso27001-hub");
    expect(FW.families.length).toBeGreaterThan(0);
  });
});
