import { describe, expect, it } from "vitest";
import { compressionFreshness, nucleusOwnerSnapshotSchema, receiptMetrics } from "./nucleus-operator-telemetry";
import { operatorSnapshot } from "./nucleus-operator.fixtures";

const now = Date.parse("2026-10-04T12:00:00Z");
describe("Nucleus operator metrics", () => {
  it("shows reported factor and derived payload savings, never invented delivered bytes", () => {
    expect(receiptMetrics(operatorSnapshot().nodes[0].latestReceipt)).toEqual({
      inputBytes: 1024, reportedFactor: 4, payloadSavingsPercent: 75,
      deliveredBytes: null, wireBytes: null, processingMs: null, roundTrip: "unreported",
    });
  });
  it("keeps expansion negative rather than claiming zero loss", () => {
    const r = operatorSnapshot().nodes[0].latestReceipt!;
    r.compressionRatio = 0.5;
    expect(receiptMetrics(r).payloadSavingsPercent).toBe(-100);
  });
  it("treats missing or zero factors as unavailable and avoids overflow", () => {
    expect(receiptMetrics(null).reportedFactor).toBeNull();
    const r = operatorSnapshot().nodes[0].latestReceipt!;
    r.compressionRatio = 0;
    expect(receiptMetrics(r).payloadSavingsPercent).toBeNull();
    r.compressionRatio = Number.MIN_VALUE;
    expect(receiptMetrics(r).payloadSavingsPercent).toBeNull();
  });
  it("does not let a new heartbeat make old compression recent", () => {
    const s = operatorSnapshot();
    s.nodes[0].latestReceipt!.eventTs = new Date(now - 151000).toISOString();
    expect(compressionFreshness(s, s.nodes[0].latestReceipt, now, now, false)).toBe("historical");
  });
  it("ages snapshots without a new response and rejects future timestamps", () => {
    const s = operatorSnapshot();
    expect(compressionFreshness(s, s.nodes[0].latestReceipt, now + 61000, now, false)).toBe("historical");
    expect(compressionFreshness(s, s.nodes[0].latestReceipt, now - 1, now, false)).toBe("clock-gap");
    expect(compressionFreshness(s, s.nodes[0].latestReceipt, now, now, true)).toBe("retained");
    expect(compressionFreshness(s, s.nodes[0].latestReceipt, now, now, false, true)).toBe("retained");
  });
  it("rejects global operator summaries and invalid counts", () => {
    expect(() => nucleusOwnerSnapshotSchema.parse({ ...operatorSnapshot(), scope: "global_operator_only" })).toThrow();
    const s = operatorSnapshot(); s.nodes[0].latestReceipt!.originalBytes = -1;
    expect(() => nucleusOwnerSnapshotSchema.parse(s)).toThrow();
  });
});