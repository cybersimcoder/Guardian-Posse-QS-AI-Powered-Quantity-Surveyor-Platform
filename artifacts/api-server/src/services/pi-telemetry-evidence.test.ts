import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  receiptHash,
  receiptSigningPayload,
  TELEMETRY_RECEIPT_ALGORITHM,
  TELEMETRY_RECEIPT_VERSION,
  verifySignedTelemetryReceipt,
  type SignedTelemetryReceipt,
} from "./pi-telemetry-evidence.js";

function signedFixture(): { receipt: SignedTelemetryReceipt; publicKeyPem: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const unsigned = {
    formatVersion: TELEMETRY_RECEIPT_VERSION,
    nodeId: "field-alpha",
    keyId: "alpha-2026-key",
    algorithm: TELEMETRY_RECEIPT_ALGORITHM,
    epochSeq: 1,
    issuedAt: "2026-08-19T08:00:00.000Z",
    payload: { temperature: 71, status: "normal", readings: [1, 2, 3] },
    prevReceiptHash: "GENESIS",
  };
  const signature = crypto
    .sign(null, Buffer.from(receiptSigningPayload(unsigned), "utf8"), privateKey)
    .toString("base64");

  return {
    receipt: { ...unsigned, signature },
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
}

describe("Pi telemetry evidence receipts", () => {
  it("verifies a valid Ed25519 receipt and returns a deterministic receipt hash", () => {
    const { receipt, publicKeyPem } = signedFixture();
    const result = verifySignedTelemetryReceipt(receipt, publicKeyPem);

    expect(result.ok).toBe(true);
    expect(result.receiptHash).toBe(receiptHash(receiptSigningPayload(receipt)));
    expect(result.canonicalPayload).toContain('"nodeId":"field-alpha"');
  });

  it("rejects a signature if the signed payload is altered", () => {
    const { receipt, publicKeyPem } = signedFixture();
    const result = verifySignedTelemetryReceipt(
      { ...receipt, payload: { ...receipt.payload, temperature: 72 } },
      publicKeyPem,
    );

    expect(result).toEqual({ ok: false, reason: "invalid_signature" });
  });

  it("rejects malformed chain references before accepting a signature", () => {
    const { receipt, publicKeyPem } = signedFixture();
    const result = verifySignedTelemetryReceipt(
      { ...receipt, prevReceiptHash: "not-a-hash" },
      publicKeyPem,
    );

    expect(result).toEqual({ ok: false, reason: "invalid_previous_receipt_hash" });
  });
});