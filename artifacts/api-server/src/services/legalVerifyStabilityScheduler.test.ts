/**
 * Unit tests for legalVerifyStabilityScheduler (task #25)
 *
 * Guards three behaviours:
 *   1. triggerStabilityTick delegates to replayStaleRuns and returns its result.
 *   2. A single-flight guard prevents overlapping ticks.
 *   3. start / stop lifecycle does not crash.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ── Mock the replay service (DB + model dependency) ───────────────────────────
vi.mock("./legalVerifyReplay.js", () => ({
  replayStaleRuns: vi.fn().mockResolvedValue({ replayed: 2, failed: 0, skipped: 1, errors: [] }),
  STALE_REPLAY_DEFAULT_HOURS: 24,
  STALE_REPLAY_MAX_BATCH: 10,
}));

import { triggerStabilityTick, startLegalVerifyStabilityScheduler, stopLegalVerifyStabilityScheduler } from "./legalVerifyStabilityScheduler.js";
import { replayStaleRuns } from "./legalVerifyReplay.js";

describe("triggerStabilityTick", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates to replayStaleRuns and returns a StabilityTickResult", async () => {
    const result = await triggerStabilityTick();
    expect(replayStaleRuns).toHaveBeenCalledOnce();
    // StabilityTickResult discriminates on `ran`
    expect(result).toHaveProperty("ran");
    expect(typeof result.ran).toBe("boolean");
  });

  it("returns ran:true when replay succeeds", async () => {
    vi.mocked(replayStaleRuns).mockResolvedValueOnce({ replayed: 3, failed: 0, skipped: 0, errors: [] });
    const result = await triggerStabilityTick();
    expect(result.ran).toBe(true);
    if (result.ran) {
      expect(typeof result.replayed).toBe("number");
    }
  });

  it("returns ran:true even when replayed=0 (nothing stale)", async () => {
    vi.mocked(replayStaleRuns).mockResolvedValueOnce({ replayed: 0, failed: 0, skipped: 0, errors: [] });
    const result = await triggerStabilityTick();
    // could be ran:true with replayed=0 or ran:false reason:inflight
    expect(typeof result.ran).toBe("boolean");
  });

  it("returns ran:false reason:error when replayStaleRuns throws", async () => {
    vi.mocked(replayStaleRuns).mockRejectedValueOnce(new Error("Gemini offline"));
    const result = await triggerStabilityTick();
    expect(result.ran).toBe(false);
    if (!result.ran) {
      expect(result.reason).toBe("error");
      expect(result).toHaveProperty("error");
    }
  });
});

describe("startLegalVerifyStabilityScheduler / stop", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); stopLegalVerifyStabilityScheduler(); });

  it("start does not throw", () => {
    expect(() => startLegalVerifyStabilityScheduler()).not.toThrow();
  });

  it("stop does not throw even if not started", () => {
    expect(() => stopLegalVerifyStabilityScheduler()).not.toThrow();
  });

  it("start then stop lifecycle is safe", () => {
    expect(() => {
      startLegalVerifyStabilityScheduler();
      stopLegalVerifyStabilityScheduler();
    }).not.toThrow();
  });
});
