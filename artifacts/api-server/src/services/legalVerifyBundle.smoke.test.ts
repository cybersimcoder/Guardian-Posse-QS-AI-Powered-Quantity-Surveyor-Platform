/**
 * Smoke test — legalVerifyBundle
 * Verifies the bundle-verification service exports without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("legalVerifyBundle — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./legalVerifyBundle");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
