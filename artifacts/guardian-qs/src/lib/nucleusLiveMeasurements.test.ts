import { describe, expect, it } from "vitest";
import { appendLiveRun, failedLiveRun, observedApiDuration, verifiedLiveRun } from "./nucleusLiveMeasurements";

const sample = {
  receivedAt: "2026-10-07T12:00:00.000Z", elapsedMs: 2000, inputBytes: 1024,
  applicationBytes: 2048, encoderReference: "fixture-encoder", decoderReference: "fixture-decoder",
};
describe("API-inclusive native live measurements", () => {
  it("computes effective input rate and reports payload expansion without promoting PCM", () => {
    expect(verifiedLiveRun(sample)).toMatchObject({
      effectiveInputBytesPerSecond: 512, netPayloadSavingsPercent: -100, pcmAcceptance: "UNVERIFIED",
    });
  });
  it.each([0, -1, NaN, Infinity, null])("keeps rate unmeasured for invalid duration %s", elapsedMs => {
    expect(verifiedLiveRun({ ...sample, elapsedMs }).effectiveInputBytesPerSecond).toBeNull();
  });
  it.each([[null, 10], [10, 10], [10, 9], [10, Infinity], [NaN, 20]])(
    "does not invent duration from %s to %s", (start, end) => expect(observedApiDuration(start, end!)).toBeNull(),
  );
  it("measures monotonic duration only", () => expect(observedApiDuration(10, 2010)).toBe(2000));
  it("keeps failed captures unmeasured and never retains unverified references", () => {
    expect(failedLiveRun(sample.receivedAt, 2000)).toMatchObject({
      outcome: "FAILED_OR_UNVERIFIED", inputBytes: null, applicationBytes: null,
      effectiveInputBytesPerSecond: null, encoderReference: null, decoderReference: null,
      pcmAcceptance: "UNVERIFIED",
    });
  });
  it("caps history at ten newest attempts without mutating the previous array", () => {
    const old = Array.from({ length: 10 }, (_, i) => verifiedLiveRun({ ...sample, receivedAt: String(i) }));
    const current = verifiedLiveRun({ ...sample, receivedAt: "newest" });
    const history = appendLiveRun(old, current);
    expect(history).toHaveLength(10);
    expect(history[0]).toBe(current);
    expect(history[9]).toBe(old[8]);
    expect(old).toHaveLength(10);
  });
  it.each([0, -1, 0.5, NaN])("rejects invalid input byte measurement %s", inputBytes =>
    expect(() => verifiedLiveRun({ ...sample, inputBytes })).toThrow("Invalid live byte measurements."));
});
