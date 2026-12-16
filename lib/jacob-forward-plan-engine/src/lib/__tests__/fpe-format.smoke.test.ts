/**
 * Smoke test — forward-plan-engine fpe-format lib
 * Verifies the formatting helpers export without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("fpe lib/fpe-format — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("../fpe-format");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
