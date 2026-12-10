/**
 * Smoke test — forward-plan-engine api lib
 * Verifies the API client module exports without import-time crash.
 */
import { describe, it, expect, vi } from "vitest";

// Stub fetch so no real HTTP calls fire
vi.stubGlobal("fetch", vi.fn());

describe("fpe lib/api — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("../api");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
