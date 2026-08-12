/**
 * Smoke test — ssrfGuard
 * Verifies the module loads and exports at least one symbol without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("ssrfGuard — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./ssrfGuard");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
