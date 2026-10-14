import { describe, expect, it } from "vitest";
import { digestReceipt } from "@workspace/verigate-contract";
import { buildVerigateOperationalEvidence } from "./verigateOperationalEvidence.js";

const now = Date.parse("2026-10-12T16:00:00Z");
function row(age = 1000) {
  const body = {
    receiptId: "test-retained", contractVersion: "0.1", inputHash: "a".repeat(64),
    codebookVersion: "test", verdict: "verified" as const, confidence: 1, checksRun: [],
    latencyMicros: 10, issuedAt: new Date(now - age).toISOString(),
  };
  return { ...body, digest: digestReceipt(body as Parameters<typeof digestReceipt>[0]),
    createdAt: new Date(now - age), relayStatus: "local-only", gpAck: null };
}
describe("VeriGate bounded operational evidence", () => {
  it("reports fresh valid retention without promoting it to authenticated issuance", () => {
    const e = buildVerigateOperationalEvidence([row()], false, now);
    expect(e.retentionState).toBe("recent");
    expect(e.digestIntegrity).toBe("matches");
    expect(e.recentRetainedCount).toBe(1);
    expect(e.productionReady).toBe(false);
  });
  it("keeps stale retention and historical acknowledgements distinct", () => {
    const r = row(300000);
    const e = buildVerigateOperationalEvidence([{ ...r, relayStatus: "relayed",
      gpAck: { status: "accepted", ack_id: "fixture", receipt_id: r.receiptId, digest: r.digest } }], false, now);
    expect(e.retentionState).toBe("stale");
    expect(e.recentRetainedCount).toBe(0);
    expect(e.sampledReceiptBoundAcknowledgements).toBe(1);
    expect(e.sourceHostVerified).toBe(false);
  });
  it("reports empty evidence without claiming production or a physical issuer", () => {
    const e = buildVerigateOperationalEvidence([], true, now);
    expect(e.retentionState).toBe("empty");
    expect(e.productionReady).toBe(false);
    expect(e.sourceHostVerified).toBe(false);
    expect(e.transportConnected).toBe(true);
  });
  it("bounds samples", () => expect(buildVerigateOperationalEvidence(Array.from({ length: 40 }, () => row()), false, now).sampledReceiptCount).toBe(25));
  it("does not promote corrupt receipts", () => {
    const e = buildVerigateOperationalEvidence([{ ...row(), digest: "b".repeat(64) }], false, now);
    expect(e.retentionState).toBe("invalid");
    expect(e.recentRetainedCount).toBe(0);
  });
  it("does not count legacy relayed markers as acknowledgements", () => {
    expect(buildVerigateOperationalEvidence([{ ...row(), relayStatus: "relayed" }], false, now).sampledReceiptBoundAcknowledgements).toBe(0);
  });
  it("requires plausible issue and retention times", () => {
    expect(buildVerigateOperationalEvidence([row(-1000)], false, now).retentionState).toBe("invalid");
    expect(buildVerigateOperationalEvidence([row(300000)], false, now).recentRetainedCount).toBe(0);
  });
});
