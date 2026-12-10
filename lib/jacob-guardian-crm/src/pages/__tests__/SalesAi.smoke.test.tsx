/**
 * Module-integrity smoke test — guardian-crm SalesAi
 * Page uses fetch/useEffect/Clerk — module-integrity-only to avoid live calls.
 */
import { describe, it, expect } from "vitest";

describe("guardian-crm SalesAi — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../SalesAi");
    expect(typeof mod.default).toBe("function");
  });
});
