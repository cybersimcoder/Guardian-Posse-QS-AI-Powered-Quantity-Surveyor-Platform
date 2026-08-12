/**
 * Smoke test — importSamplePCE4
 * Verifies the module loads and exports at least one symbol without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("importSamplePCE4 — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./importSamplePCE4");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
