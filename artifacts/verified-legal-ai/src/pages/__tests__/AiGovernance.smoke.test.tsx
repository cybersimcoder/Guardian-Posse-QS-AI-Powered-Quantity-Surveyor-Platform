/**
 * Module-integrity smoke test — verified-legal-ai AiGovernance
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai AiGovernance — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../AiGovernance");
    expect(typeof mod.default).toBe("function");
  });
});
