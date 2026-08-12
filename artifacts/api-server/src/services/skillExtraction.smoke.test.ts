/**
 * Smoke test — skillExtraction
 * Verifies the skill-extraction service exports without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("skillExtraction — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./skillExtraction");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
