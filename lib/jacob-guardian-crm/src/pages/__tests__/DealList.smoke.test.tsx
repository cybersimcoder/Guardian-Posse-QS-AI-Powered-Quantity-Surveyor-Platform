/**
 * Module-integrity smoke test — guardian-crm DealList
 * Page uses fetch/useEffect/Clerk — module-integrity-only to avoid live calls.
 */
import { describe, it, expect } from "vitest";

describe("guardian-crm DealList — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../DealList");
    expect(typeof mod.default).toBe("function");
  });
});
