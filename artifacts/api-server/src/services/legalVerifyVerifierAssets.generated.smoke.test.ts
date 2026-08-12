/**
 * Smoke test — legalVerifyVerifierAssets.generated
 * Verifies the generated verifier-assets module exports without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("legalVerifyVerifierAssets.generated — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./legalVerifyVerifierAssets.generated");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
