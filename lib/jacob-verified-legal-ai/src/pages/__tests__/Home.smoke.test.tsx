/**
 * Module-integrity smoke test — verified-legal-ai Home
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai Home — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Home");
    expect(typeof mod.default).toBe("function");
  }, 15000);
});
