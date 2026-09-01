import { createHash } from "node:crypto";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { describe, expect, it } from "vitest";
import type { PqcComplianceBundleReceipt } from "@workspace/db/schema";
import { verifyPqcbReceipt } from "./pqcComplianceBundle.js";

function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

function signedReceipt(): {
  receipt: PqcComplianceBundleReceipt;
  publicKeyHex: string;
} {
  const { publicKey, secretKey } = ml_dsa65.keygen();
  const publicKeyHex = hex(publicKey);
  const issuedAt = "2026-09-01T12:00:00.000Z";
  const payload = {
    cbChainHead: "a".repeat(64),
    bundleDigest: "b".repeat(64),
    modelId: "pqc-posture-test",
    issuedAt,
  };
  const sigPayload = JSON.stringify(payload);
  const signature = ml_dsa65.sign(Buffer.from(sigPayload, "utf8"), secretKey);

  return {
    publicKeyHex,
    receipt: {
      id: 1,
      pqcbSerial: 1,
      ...payload,
      sigPayload,
      mlDsaPublicKeyHash: createHash("sha256").update(publicKeyHex).digest("hex"),
      mlDsaSignature: hex(signature),
      pqcbTag: null,
      prevPqcbTag: "0".repeat(64),
      keyed: false,
      createdAt: new Date(issuedAt),
    },
  };
}

describe("PQCB verification bindings", () => {
  it("verifies the signature, stored key fingerprint, and signed receipt fields", () => {
    const { receipt, publicKeyHex } = signedReceipt();
    expect(verifyPqcbReceipt(receipt, publicKeyHex)).toEqual({
      valid: true,
      signatureValid: true,
      keyBindingValid: true,
      payloadBindingValid: true,
      reason: "ML-DSA-65 signature, key fingerprint, and payload binding verified",
    });
  });

  it("rejects a valid signature when a displayed receipt field was changed", () => {
    const { receipt, publicKeyHex } = signedReceipt();
    const altered = { ...receipt, bundleDigest: "c".repeat(64) };
    const result = verifyPqcbReceipt(altered, publicKeyHex);
    expect(result.signatureValid).toBe(true);
    expect(result.payloadBindingValid).toBe(false);
    expect(result.valid).toBe(false);
  });

  it("rejects a key whose fingerprint is not the one recorded on the receipt", () => {
    const { receipt } = signedReceipt();
    const otherPublicKeyHex = hex(ml_dsa65.keygen().publicKey);
    const result = verifyPqcbReceipt(receipt, otherPublicKeyHex);
    expect(result.keyBindingValid).toBe(false);
    expect(result.signatureValid).toBe(false);
    expect(result.valid).toBe(false);
  });

  it("fails closed for malformed key material", () => {
    const { receipt } = signedReceipt();
    const result = verifyPqcbReceipt(receipt, "not-hex");
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("malformed");
  });
});