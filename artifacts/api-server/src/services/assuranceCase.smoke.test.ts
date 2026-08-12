/**
 * Smoke test — assuranceCase
 * Verifies the assurance-case service exports without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("assuranceCase — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./assuranceCase");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
