/**
 * Smoke test — biasAudit
 * Verifies the AI bias-audit service exports without import-time crash.
 */
import { describe, it, expect } from "vitest";

describe("biasAudit — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./biasAudit");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });
});
