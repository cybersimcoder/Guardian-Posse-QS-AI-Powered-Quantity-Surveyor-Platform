/**
 * Module-integrity smoke test — ai-governance-evidence Packages
 * Page uses useQuery / live API fetch — module-integrity-only to avoid QueryClientProvider.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence Packages — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Packages");
    expect(typeof mod.default).toBe("function");
  });
});
