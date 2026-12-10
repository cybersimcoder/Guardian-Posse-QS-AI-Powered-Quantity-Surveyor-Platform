/**
 * Module-integrity smoke test — verified-legal-ai not-found
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai not-found — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../not-found");
    expect(typeof mod.default).toBe("function");
  });
});
