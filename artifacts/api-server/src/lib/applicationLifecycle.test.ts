import { afterEach, beforeEach, expect, it, vi } from "vitest";

const replay = vi.hoisted(() => vi.fn());
vi.mock("../services/legalVerifyReplay.js", () => ({
  replayStaleRuns: replay, STALE_REPLAY_DEFAULT_HOURS: 24, STALE_REPLAY_MAX_BATCH: 10,
}));

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); replay.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

it("joins an active real stability-scheduler tick before closing persistence", async () => {
  const { applicationLifecycle } = await import("./applicationLifecycle.js");
  const { startLegalVerifyStabilityScheduler } = await import("../services/legalVerifyStabilityScheduler.js");
  let finish!: (value: unknown) => void;
  const active = new Promise(resolve => { finish = resolve; });
  replay.mockReturnValue(active);
  let closed = false;
  applicationLifecycle.finalize(async () => { closed = true; });
  startLegalVerifyStabilityScheduler();
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  expect(replay).toHaveBeenCalledOnce();
  const stopped = applicationLifecycle.shutdown();
  expect(vi.getTimerCount()).toBe(0);
  expect(closed).toBe(false);
  await vi.advanceTimersByTimeAsync(48 * 60 * 60_000);
  expect(replay).toHaveBeenCalledOnce();
  finish({ replayed: 1, newlyUnstable: 0, staleFound: 1, scanned: 1, failed: 0, skippedDueToCap: 0 });
  await stopped;
  expect(closed).toBe(true);
});

it("cancels the first delayed tick and rejects scheduler resurrection during drain", async () => {
  const { applicationLifecycle, backgroundInterval, backgroundTimeout, backgroundNow } = await import("./applicationLifecycle.js");
  const { startLegalVerifyStabilityScheduler } = await import("../services/legalVerifyStabilityScheduler.js");
  startLegalVerifyStabilityScheduler();
  expect(vi.getTimerCount()).toBe(2);
  await applicationLifecycle.shutdown();
  const late = vi.fn();
  backgroundInterval(late, 1);
  backgroundTimeout(late, 1);
  backgroundNow(late);
  await vi.advanceTimersByTimeAsync(48 * 60 * 60_000);
  expect(vi.getTimerCount()).toBe(0);
  expect(late).not.toHaveBeenCalled();
  expect(replay).not.toHaveBeenCalled();
});
