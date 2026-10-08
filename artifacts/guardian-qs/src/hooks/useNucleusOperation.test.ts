import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useNucleusOperation } from "./useNucleusOperation";

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("bounded Nucleus browser operation", () => {
  it("times out even when the session getter or transport ignores abort", async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useNucleusOperation("platform:fixture"));
    const pending = result.current.begin(65_000)!;
    const waiting = result.current.wait(pending, new Promise<never>(() => {}));
    const rejected = expect(waiting).rejects.toThrow(/execution outcome is unverified/);
    await act(async () => { vi.advanceTimersByTime(65_000); });
    await rejected;
    expect(pending.controller.signal.aborted).toBe(true);
    result.current.finish(pending);
    expect(result.current.begin(10_000)).not.toBeNull();
  });
  it("a stale completion cannot release or replace the newer operation", () => {
    const { result } = renderHook(() => useNucleusOperation("platform:fixture"));
    const old = result.current.begin(65_000)!;
    expect(result.current.begin(65_000)).toBeNull();
    result.current.cancel();
    const fresh = result.current.begin(65_000)!;
    result.current.finish(old);
    expect(result.current.isCurrent(old)).toBe(false);
    expect(result.current.isCurrent(fresh)).toBe(true);
    expect(result.current.begin(65_000)).toBeNull();
  });
  it("does not start work without a verified actor and cancels on authority loss", () => {
    const { result, rerender } = renderHook(
      ({ actor }: { actor: string | null }) => useNucleusOperation(actor),
      { initialProps: { actor: "platform:fixture" as string | null } },
    );
    const pending = result.current.begin(65_000)!;
    rerender({ actor: null });
    expect(pending.controller.signal.aborted).toBe(true);
    expect(result.current.begin(65_000)).toBeNull();
  });
});
