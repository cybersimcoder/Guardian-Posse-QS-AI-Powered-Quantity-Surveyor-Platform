import { createHash, createHmac } from "node:crypto";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { describe, expect, it } from "vitest";
import type { PqcComplianceBundleReceipt } from "@workspace/db/schema";
import {
  GENESIS_PQCB_TAG,
  validatePqcbKeyPair,
  verifyPqcbChain,
  verifyPqcbReceipt,
} from "./pqcComplianceBundle.js";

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
  it("rejects configured ML-DSA key material that is not a matching pair", () => {
    const first = ml_dsa65.keygen();
    const second = ml_dsa65.keygen();
    expect(() => validatePqcbKeyPair(hex(first.secretKey), hex(second.publicKey)))
      .toThrow(/not a matching pair/);
  });

  it("verifies the signature, stored key fingerprint, and signed receipt fields", () => {
    const { receipt, publicKeyHex } = signedReceipt();
    expect(verifyPqcbReceipt(receipt, publicKeyHex)).toEqual({
      valid: true,
      signatureValid: true,
      keyBindingValid: true,
      payloadBindingValid: true,
      authoritative: false,
      trustLevel: "caller-supplied",
      reason: "ML-DSA-65 signature is cryptographically self-consistent (caller-supplied); signer identity is not pinned by server trust configuration",
    });
  });

  it("reports authoritative signer trust only for a configured public key", () => {
    const { receipt, publicKeyHex } = signedReceipt();
    const previous = process.env.PQCB_PUBLIC_KEY;
    process.env.PQCB_PUBLIC_KEY = publicKeyHex;
    const result = verifyPqcbReceipt(receipt);
    expect(result.valid).toBe(true);
    expect(result.authoritative).toBe(true);
    expect(result.trustLevel).toBe("configured-authority");
    if (previous === undefined) delete process.env.PQCB_PUBLIC_KEY;
    else process.env.PQCB_PUBLIC_KEY = previous;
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

function hmacTag(
  key: string,
  receipt: Pick<
    PqcComplianceBundleReceipt,
    "pqcbSerial" | "modelId" | "cbChainHead" | "bundleDigest" | "mlDsaPublicKeyHash" |
    "issuedAt" | "prevPqcbTag" | "mlDsaSignature" | "sigPayload"
  >,
): string {
  return `2:${createHmac("sha256", key)
    .update([
      String(receipt.pqcbSerial),
      receipt.modelId,
      receipt.cbChainHead,
      receipt.bundleDigest,
      receipt.mlDsaPublicKeyHash,
      receipt.issuedAt,
      receipt.prevPqcbTag,
      receipt.mlDsaSignature,
      receipt.sigPayload,
    ].join("\x00"))
    .digest("hex")}`;
}

function keyedChain(key: string, count = 3): PqcComplianceBundleReceipt[] {
  const rows: PqcComplianceBundleReceipt[] = [];
  let prevPqcbTag = GENESIS_PQCB_TAG;
  for (let i = 1; i <= count; i += 1) {
    const { receipt: base } = signedReceipt();
    const modelId = `model-${i}`;
    const issuedAt = `2026-09-01T12:00:0${i}.000Z`;
    const keys = ml_dsa65.keygen();
    const publicKeyHex = hex(keys.publicKey);
    const sigPayload = JSON.stringify({
      cbChainHead: base.cbChainHead,
      bundleDigest: base.bundleDigest,
      modelId,
      issuedAt,
      mlDsaPublicKey: publicKeyHex,
    });
    const row: PqcComplianceBundleReceipt = {
      ...base,
      id: i,
      pqcbSerial: i,
      modelId,
      issuedAt,
      sigPayload,
      mlDsaPublicKeyHash: createHash("sha256").update(publicKeyHex).digest("hex"),
      mlDsaSignature: hex(ml_dsa65.sign(Buffer.from(sigPayload), keys.secretKey)),
      prevPqcbTag,
      keyed: true,
      pqcbTag: null,
    };
    row.pqcbTag = hmacTag(key, row);
    prevPqcbTag = row.pqcbTag;
    rows.push(row);
  }
  return rows;
}

describe("PQCB chain verification", () => {
  const key = "pqc-chain-verification-key-32-bytes-minimum";

  it("verifies a complete keyed chain from genesis", () => {
    const result = verifyPqcbChain(keyedChain(key), key);
    expect(result.valid).toBe(true);
    expect(result.verifiable).toBe(true);
    expect(result.brokenAt).toBe(-1);
  });

  it("rejects deletion and serial discontinuity", () => {
    const chain = keyedChain(key);
    chain.splice(1, 1);
    const result = verifyPqcbChain(chain, key);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("serial discontinuity");
  });

  it("rejects altered receipt data", () => {
    const chain = keyedChain(key);
    chain[1] = { ...chain[1], bundleDigest: "f".repeat(64) };
    const result = verifyPqcbChain(chain, key);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("signature evidence invalid");
  });

  it("rejects direct chain-tag tampering", () => {
    const chain = keyedChain(key);
    chain[1] = { ...chain[1], pqcbTag: `2:${"f".repeat(64)}` };
    const result = verifyPqcbChain(chain, key);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("HMAC mismatch");
  });

  it("reports an unkeyed chain as unverifiable evidence", () => {
    const chain = keyedChain(key);
    chain[0] = { ...chain[0], keyed: false, pqcbTag: null };
    expect(verifyPqcbChain(chain, key).valid).toBe(false);
  });

  it("accepts legacy v1 history only after a signed v2 transition binds its exact snapshot", () => {
    let legacyPrev = GENESIS_PQCB_TAG;
    const legacy = keyedChain(key, 2).map((receipt) => {
      const prevPqcbTag = legacyPrev;
      const legacyTag = createHmac("sha256", key).update([
        receipt.modelId,
        receipt.cbChainHead,
        receipt.bundleDigest,
        receipt.mlDsaPublicKeyHash,
        receipt.issuedAt,
        prevPqcbTag,
      ].join("\x00")).digest("hex");
      legacyPrev = legacyTag;
      return { ...receipt, prevPqcbTag, pqcbTag: legacyTag };
    });
    const legacyDigest = createHash("sha256").update(JSON.stringify(legacy.map((receipt) => ({
      pqcbSerial: receipt.pqcbSerial,
      modelId: receipt.modelId,
      cbChainHead: receipt.cbChainHead,
      bundleDigest: receipt.bundleDigest,
      sigPayload: receipt.sigPayload,
      mlDsaPublicKeyHash: receipt.mlDsaPublicKeyHash,
      mlDsaSignature: receipt.mlDsaSignature,
      pqcbTag: receipt.pqcbTag,
      prevPqcbTag: receipt.prevPqcbTag,
      keyed: receipt.keyed,
      issuedAt: receipt.issuedAt,
    })))).digest("hex");
    const keys = ml_dsa65.keygen();
    const publicKeyHex = hex(keys.publicKey);
    const issuedAt = "2026-09-01T13:00:00.000Z";
    const sigPayload = JSON.stringify({
      cbChainHead: "d".repeat(64),
      bundleDigest: "e".repeat(64),
      modelId: "transition",
      issuedAt,
      mlDsaPublicKey: publicKeyHex,
      legacyTransition: { count: legacy.length, digest: legacyDigest },
    });
    const transition: PqcComplianceBundleReceipt = {
      ...legacy[1],
      id: 3,
      pqcbSerial: 3,
      modelId: "transition",
      cbChainHead: "d".repeat(64),
      bundleDigest: "e".repeat(64),
      issuedAt,
      sigPayload,
      mlDsaPublicKeyHash: createHash("sha256").update(publicKeyHex).digest("hex"),
      mlDsaSignature: hex(ml_dsa65.sign(Buffer.from(sigPayload), keys.secretKey)),
      prevPqcbTag: legacy[1].pqcbTag!,
      pqcbTag: null,
    };
    transition.pqcbTag = hmacTag(key, transition);
    const result = verifyPqcbChain([...legacy, transition], key);
    expect(result.valid).toBe(true);
    expect(result.legacyCount).toBe(2);
    expect(result.assuranceStartSerial).toBe(3);
  });
});