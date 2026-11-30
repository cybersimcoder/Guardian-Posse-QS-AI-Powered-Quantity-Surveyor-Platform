/**
 * Module-integrity smoke test — verified-legal-ai Certification
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai Certification — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Certification");
    expect(typeof mod.default).toBe("function");
  });
});
