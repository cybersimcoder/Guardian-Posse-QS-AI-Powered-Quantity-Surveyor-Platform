/**
 * Module-integrity smoke test — llmAutoQualify
 *
 * Confirms the module loads without import-time crashes.
 * Full behavioural tests live in the route smoke tests that call these services.
 */
import { describe, it, expect } from "vitest";

describe("llmAutoQualify — module integrity", () => {
  it("exports at least one symbol without throwing", async () => {
    const mod = await import("./llmAutoQualify.js");
    expect(typeof mod).toBe("object");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
