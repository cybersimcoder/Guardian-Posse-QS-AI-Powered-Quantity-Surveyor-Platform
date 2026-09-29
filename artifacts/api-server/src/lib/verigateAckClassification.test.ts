import { describe, expect, it } from "vitest";
import { classifyEvidenceAck } from "./verigateAckClassification.js";

describe("classifyEvidenceAck — historical and receipt-bound records", () => {
  const receiptId = "receipt-001";
  const digest = "a".repeat(64);
  const ack = {
    status: "accepted",
    ack_id: "gp-ack-001",
    receipt_id: receiptId,
    digest,
  };

  it("accepts only an exact accepted/already-accepted receipt and digest binding", () => {
    expect(classifyEvidenceAck("relayed", ack, receiptId, digest)).toEqual({
      ackVerified: true,
      acceptanceStatus: "receipt_bound_ack",
    });
    expect(classifyEvidenceAck("relayed", { ...ack, status: "already_accepted" }, receiptId, digest)).toEqual({
      ackVerified: true,
      acceptanceStatus: "receipt_bound_ack",
    });
  });

  it.each([
    ["absent", null],
    ["legacy empty object", {}],
    ["another receipt", { ...ack, receipt_id: "receipt-002" }],
    ["another digest", { ...ack, digest: "b".repeat(64) }],
    ["missing ack id", { ...ack, ack_id: "" }],
    ["oversized ack id", { ...ack, ack_id: "x".repeat(257) }],
    ["unknown status", { ...ack, status: "queued" }],
  ])("classifies %s acknowledgements as legacy/unbound", (_label, value) => {
    expect(classifyEvidenceAck("relayed", value, receiptId, digest)).toEqual({
      ackVerified: false,
      acceptanceStatus: "legacy_unbound",
    });
  });

  it("does not call an unrelayed row accepted, even if its ack shape matches", () => {
    expect(classifyEvidenceAck("pending", ack, receiptId, digest)).toEqual({
      ackVerified: false,
      acceptanceStatus: "not_accepted",
    });
  });
});