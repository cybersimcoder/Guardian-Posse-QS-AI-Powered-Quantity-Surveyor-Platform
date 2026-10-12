import { describe, expect, it, vi } from "vitest";
import type { Request } from "express";
vi.mock("./nucleusFailureReports.js", () => ({ failureOwner: (r: any) => r.owner ?? null }));
import { observeBandwidth, readBandwidth, validateBandwidthMeasurement } from "./nucleusBandwidthMeasurements";
const now = Date.parse("2026-10-12T12:00:00Z");
const valid = () => ({
  ok: true, source: "native-host-telemetry", originalBytes: 100,
  roundtrip: { verified: true, exactBytes: true, chainValid: true,
    inputSha256: "a".repeat(64), restoredSha256: "a".repeat(64), payloadSha256: "b".repeat(64),
    applicationPayloadBytes: 200, netPayloadSavingsPercent: -100 },
  receipt: { sourceReceiptId: "encoder-1" }, decoderReceipt: { sourceReceiptId: "decoder-1" },
});
const req = (owner: string, source = "native-host-telemetry") =>
  ({ owner, body: { source, verifyRoundtrip: true } }) as unknown as Request;
describe("native bandwidth operational observations", () => {
  it("uses full payload bytes, preserving expansion, without raw content", () => {
    const m = validateBandwidthMeasurement({ ...valid(), raw: "PRIVATE FIXTURE" }, 10, now)!;
    expect(m.applicationPayloadBytes).toBe(200);
    expect(m.wireBytes).toBeNull();
    expect(m.pcmAcceptance).toBe("UNVERIFIED");
    expect(JSON.stringify(m)).not.toContain("PRIVATE FIXTURE");
  });
  it.each(["verified", "exactBytes", "chainValid"])("rejects missing %s", field => {
    const d = valid(); (d.roundtrip as any)[field] = false;
    expect(validateBandwidthMeasurement(d, 10, now)).toBeNull();
  });
  it("rejects inconsistent hashes, byte counts, savings and receipt references", () => {
    for (const mutate of [
      (d: any) => d.roundtrip.restoredSha256 = "c".repeat(64),
      (d: any) => d.originalBytes = -1,
      (d: any) => d.roundtrip.applicationPayloadBytes = 0,
      (d: any) => d.roundtrip.netPayloadSavingsPercent = 50,
      (d: any) => d.decoderReceipt = null,
      (d: any) => d.source = "manual",
    ]) {
      const d = valid(); mutate(d);
      expect(validateBandwidthMeasurement(d, 10, now)).toBeNull();
    }
  });
  it("isolates owners, excludes manual samples and expires actual observation time", () => {
    observeBandwidth(req("owner-a"), valid(), 10, now);
    expect(readBandwidth(req("owner-b"), now)?.status).toBe("unavailable");
    observeBandwidth(req("owner-b", "manual"), valid(), 10, now);
    expect(readBandwidth(req("owner-b"), now)?.status).toBe("unavailable");
    expect(readBandwidth(req("owner-a"), now + 60001)?.status).toBe("stale");
    expect(readBandwidth(req("owner-a"), now - 1)?.status).toBe("stale");
    expect(readBandwidth(req(""), now)).toBeNull();
  });
  it("clears a previous result on a failed later field response", () => {
    observeBandwidth(req("owner-c"), valid(), 10, now);
    observeBandwidth(req("owner-c"), { ok: false }, 10, now + 1);
    expect(readBandwidth(req("owner-c"), now + 2)?.status).toBe("unavailable");
  });
});
