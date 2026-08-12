/**
 * Smoke test — legalVerifyStabilityScheduler
 * Verifies module-level exports without starting the scheduler.
 */
import { describe, it, expect } from "vitest";

describe("legalVerifyStabilityScheduler — module integrity", () => {
  it("exports start/stop/trigger without import-time crash", async () => {
    const mod = await import("./legalVerifyStabilityScheduler");
    expect(typeof mod.startLegalVerifyStabilityScheduler).toBe("function");
    expect(typeof mod.stopLegalVerifyStabilityScheduler).toBe("function");
    expect(typeof mod.triggerStabilityTick).toBe("function");
  });
});
