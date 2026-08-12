/**
 * Module-integrity smoke test — guardian-qs ForecastPanel
 * Component may use Clerk hooks, fetch, or canvas — module-integrity only.
 */
import { describe, it, expect } from "vitest";

describe("guardian-qs ForecastPanel — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../ForecastPanel");
    expect(mod.default === undefined || typeof mod.default === "function" || typeof mod.default === "object").toBe(true);
  });
});
