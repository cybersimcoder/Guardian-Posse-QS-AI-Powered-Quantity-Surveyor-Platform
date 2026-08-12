/**
 * Smoke test — promptSanitizer
 * Verifies the module loads and exports at least one symbol without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("promptSanitizer — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./promptSanitizer");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
