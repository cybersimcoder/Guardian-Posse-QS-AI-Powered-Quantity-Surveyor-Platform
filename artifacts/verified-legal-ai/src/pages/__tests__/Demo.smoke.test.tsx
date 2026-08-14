/**
 * Module-integrity smoke test — verified-legal-ai Demo
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai Demo — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Demo");
    expect(typeof mod.default).toBe("function");
  }, 30_000);
});
