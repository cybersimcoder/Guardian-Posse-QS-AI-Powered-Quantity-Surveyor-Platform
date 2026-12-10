/**
 * Module-integrity smoke test — guardianposse-grid VcgSdk
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid VcgSdk — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../VcgSdk");
    expect(typeof mod.default).toBe("function");
  });
});
