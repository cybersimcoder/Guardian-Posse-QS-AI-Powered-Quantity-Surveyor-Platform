/**
 * Module-integrity smoke test — atombeam-grid GetSpiderclaw
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("atombeam-grid GetSpiderclaw — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../GetSpiderclaw");
    expect(typeof mod.default).toBe("function");
  });
});
