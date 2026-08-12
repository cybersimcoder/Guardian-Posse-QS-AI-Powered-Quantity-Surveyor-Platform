/**
 * Module-integrity smoke test — atombeam-grid ComplianceAgentDashboard
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("atombeam-grid ComplianceAgentDashboard — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../ComplianceAgentDashboard");
    expect(typeof mod.default).toBe("function");
  });
});
