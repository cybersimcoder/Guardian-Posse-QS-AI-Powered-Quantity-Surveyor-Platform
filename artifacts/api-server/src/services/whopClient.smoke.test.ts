/**
 * Module-integrity smoke test — whopClient
 *
 * Confirms the module loads without import-time crashes.
 * Full behavioural tests live in the route smoke tests that call these services.
 */
import { describe, it, expect } from "vitest";

describe("whopClient — module integrity", () => {
  it("exports at least one symbol without throwing", async () => {
    const mod = await import("./whopClient.js");
    expect(typeof mod).toBe("object");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
