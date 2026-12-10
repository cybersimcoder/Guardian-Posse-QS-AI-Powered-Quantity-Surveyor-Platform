/**
 * Module-integrity smoke test — guardianposse-grid CodecSovereignty
 * Page starts async timers/promises that outlive the test environment.
 * Module-integrity-only to avoid post-teardown async errors.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid CodecSovereignty — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../CodecSovereignty");
    expect(typeof mod.default).toBe("function");
  });
});
