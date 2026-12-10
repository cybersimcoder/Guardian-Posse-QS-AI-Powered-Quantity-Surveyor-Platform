/**
 * Module-integrity smoke test — verified-legal-ai Replay
 * Page uses Clerk hooks — module-integrity-only to avoid ClerkProvider requirement.
 */
import { describe, it, expect } from "vitest";

describe("verified-legal-ai Replay — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Replay");
    expect(typeof mod.default).toBe("function");
  }, 30_000);
});
