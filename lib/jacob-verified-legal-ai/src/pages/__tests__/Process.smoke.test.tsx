/**
 * Module-integrity smoke test — verified-legal-ai Process
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai Process — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Process");
    expect(typeof mod.default).toBe("function");
  });
});
