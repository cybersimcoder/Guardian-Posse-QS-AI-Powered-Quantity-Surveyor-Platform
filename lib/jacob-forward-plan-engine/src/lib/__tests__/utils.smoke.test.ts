/**
 * Smoke test — forward-plan-engine utils lib
 * Verifies the utility helpers export without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("fpe lib/utils — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("../utils");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
