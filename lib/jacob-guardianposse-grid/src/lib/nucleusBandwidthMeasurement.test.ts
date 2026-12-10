import { describe, expect, it } from "vitest";
import { bandwidthNumbers, bandwidthSnapshotSchema } from "./nucleusBandwidthMeasurement";
export const now = Date.parse("2026-10-12T12:00:00Z");
export const snapshot = () => bandwidthSnapshotSchema.parse({
  schema: "gp.nucleus.bandwidth-observation.v1", status: "recent",
  capturedAt: new Date(now).toISOString(), freshnessMs: 60000, storage: "process-memory",
  authority: "api-observed-roundtrip-not-independent-signature-verification",
  measurement: { observedAt: new Date(now).toISOString(), source: "native-host-telemetry",
    inputBytes: 100, applicationPayloadBytes: 200, elapsedMs: 10,
    inputSha256: "a".repeat(64), payloadSha256: "b".repeat(64),
    encoderReference: "encoder-1", decoderReference: "decoder-1", wireBytes: null, pcmAcceptance: "UNVERIFIED" },
});
describe("calculator shared measured byte basis", () => {
  it("does not clamp negative savings or substitute modeled ratios", () => {
    expect(bandwidthNumbers(snapshot(), now, 1)).toMatchObject({
      ratio: 0.5, savingsPercent: -100, apiInputBytesPerSecond: 10000,
      sampleCostDifference: -100 / (1024 * 1024),
    });
  });
  it("rejects stale, future-clock, absent and invalid price inputs", () => {
    expect(bandwidthNumbers(snapshot(), now + 60001, 1)).toBeNull();
    expect(bandwidthNumbers(snapshot(), now - 1, 1)).toBeNull();
    expect(bandwidthNumbers(null, now, 1)).toBeNull();
    expect(bandwidthNumbers(snapshot(), NaN, 1)).toBeNull();
    expect(bandwidthNumbers(snapshot(), now, Infinity)).toBeNull();
  });
  it("rejects malformed contracts and unsupported acceptance or wire claims", () => {
    for (const mutate of [
      (d: any) => d.measurement.wireBytes = 1,
      (d: any) => d.measurement.pcmAcceptance = "APPROVED",
      (d: any) => d.measurement.inputBytes = NaN,
      (d: any) => d.measurement.source = "manual",
      (d: any) => d.measurement.inputSha256 = "",
      (d: any) => d.measurement = null,
    ]) {
      const d = snapshot(); mutate(d);
      expect(() => bandwidthSnapshotSchema.parse(d)).toThrow();
    }
  });
});
