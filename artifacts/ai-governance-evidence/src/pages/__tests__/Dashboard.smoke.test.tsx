/**
 * Module-integrity smoke test — ai-governance-evidence Dashboard
 * Page uses useQuery / live API fetch — module-integrity-only to avoid QueryClientProvider.
 */
import { describe, it, expect } from "vitest";

describe("ai-governance-evidence Dashboard — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Dashboard");
    expect(typeof mod.default).toBe("function");
  });
});
