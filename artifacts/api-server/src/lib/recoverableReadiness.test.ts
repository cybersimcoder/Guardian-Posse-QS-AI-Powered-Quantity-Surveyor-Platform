import { afterEach, describe, expect, it, vi } from "vitest";
import { BackendUnavailableError, recoverableReadiness } from "./recoverableReadiness.js";
import { apiErrorResponse } from "./apiErrorResponse.js";

afterEach(() => vi.useRealTimers());

describe("recoverable schema readiness", () => {
  it("recovers after a startup connection failure without retrying on every request", async () => {
    vi.useFakeTimers();
    const initialize = vi.fn().mockRejectedValueOnce(new Error("private connection details")).mockResolvedValue(undefined);
    const gate = recoverableReadiness(initialize);
    await expect(gate).rejects.toBeInstanceOf(BackendUnavailableError);
    await expect(gate).rejects.toBeInstanceOf(BackendUnavailableError);
    expect(initialize).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5_001);
    await expect(gate).resolves.toBeUndefined();
    await gate;
    expect(initialize).toHaveBeenCalledTimes(2);
  });

  it("retries dependent gates and coalesces concurrent requests", async () => {
    vi.useFakeTimers();
    const schema = vi.fn().mockRejectedValueOnce(new Error("timeout")).mockResolvedValue(undefined);
    const registry = recoverableReadiness(schema);
    const customerInit = vi.fn(async () => { await registry; });
    const customers = recoverableReadiness(customerInit);
    await expect(customers).rejects.toBeInstanceOf(BackendUnavailableError);
    vi.advanceTimersByTime(5_001);
    await Promise.all([customers, customers, customers]);
    expect(schema).toHaveBeenCalledTimes(2);
    expect(customerInit).toHaveBeenCalledTimes(2);
  });

  it("keeps initialization errors sanitized and separate from credential rejection", async () => {
    const gate = recoverableReadiness(async () => { throw new Error("private hostname"); });
    const error = await gate.catch(error => error);
    expect(apiErrorResponse(error)).toEqual({
      status: 503, body: { error: "backend_temporarily_unavailable" },
    });
    expect(String(error)).not.toContain("private hostname");
  });
});
