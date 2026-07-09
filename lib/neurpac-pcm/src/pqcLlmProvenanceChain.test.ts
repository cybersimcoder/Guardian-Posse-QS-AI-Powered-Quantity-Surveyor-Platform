import { describe, it, expect } from "vitest";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  PLPC_GENESIS_TAG,
  buildPlpcMaterial,
  signPlpcReceipt,
  verifyPlpcReceipt,
  verifyPlpcChain,
  type PlpcEntry,
} from "./pqcLlmProvenanceChain.js";

function makeEntry(overrides: Partial<PlpcEntry> = {}): PlpcEntry {
  return {
    modelId: "claude-3.7-sonnet",
    promptHash: "a".repeat(64),
    outputHash: "b".repeat(64),
    generatedAtMs: 1_752_000_000_000,
    ...overrides,
  };
}

describe("PQC LLM Provenance Chain (PLPC)", () => {
  it("PLPC.3 — material is content-free: never contains raw text, only hashes/ids", () => {
    const material = buildPlpcMaterial(makeEntry(), PLPC_GENESIS_TAG);
    expect(material).toContain("claude-3.7-sonnet");
    expect(material).toContain("a".repeat(64));
    expect(material).not.toContain("the actual prompt");
    const parsed = JSON.parse(material);
    expect(Object.keys(parsed).sort()).toEqual(
      ["generatedAtMs", "modelId", "outputHash", "prevPlpcTag", "promptHash"].sort(),
    );
  });

  it("PLPC.1/PLPC.2 — a genuine receipt signed with the real secret key verifies VALID", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const receipt = await signPlpcReceipt(makeEntry(), PLPC_GENESIS_TAG, secretKey, publicKey);
    const result = await verifyPlpcReceipt(receipt);
    expect(result.verdict).toBe("VALID");
    expect(result.valid).toBe(true);
  });

  it("PLPC.2 — verification is asymmetric: only the public key is needed, never the secret key", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const receipt = await signPlpcReceipt(makeEntry(), PLPC_GENESIS_TAG, secretKey, publicKey);
    // verifyPlpcReceipt's signature takes only `receipt` (which carries publicKeyHex) —
    // there is no secretKey parameter at all, by construction.
    const result = await verifyPlpcReceipt(receipt);
    expect(result.valid).toBe(true);
  });

  it("PLPC.2 — a signature from the WRONG key fails as SIGNATURE_INVALID, not a tag mismatch", async () => {
    const signer = ml_dsa65.keygen();
    const impostor = ml_dsa65.keygen();
    const receipt = await signPlpcReceipt(makeEntry(), PLPC_GENESIS_TAG, signer.secretKey, signer.publicKey);
    // Swap in a different public key — simulates an attacker claiming a different signer's identity.
    const tampered = { ...receipt, publicKeyHex: Buffer.from(impostor.publicKey).toString("hex") };
    const result = await verifyPlpcReceipt(tampered);
    expect(result.verdict).toBe("SIGNATURE_INVALID");
    expect(result.valid).toBe(false);
  });

  it("PLPC.1 — tampering with the entry after signing breaks verification (chain integrity)", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const receipt = await signPlpcReceipt(makeEntry(), PLPC_GENESIS_TAG, secretKey, publicKey);
    const tampered = { ...receipt, entry: { ...receipt.entry, outputHash: "c".repeat(64) } };
    const result = await verifyPlpcReceipt(tampered);
    expect(result.valid).toBe(false);
  });

  it("PLPC.1 — a chain of receipts verifies end-to-end when unbroken", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const r1 = await signPlpcReceipt(makeEntry({ outputHash: "1".repeat(64) }), PLPC_GENESIS_TAG, secretKey, publicKey);
    const r2 = await signPlpcReceipt(makeEntry({ outputHash: "2".repeat(64) }), r1.plpcTag, secretKey, publicKey);
    const r3 = await signPlpcReceipt(makeEntry({ outputHash: "3".repeat(64) }), r2.plpcTag, secretKey, publicKey);
    const result = await verifyPlpcChain([r1, r2, r3]);
    expect(result.valid).toBe(true);
    expect(result.brokenAtIndex).toBeNull();
  });

  it("PLPC.1 — a chain with a spliced-in receipt (wrong prevPlpcTag) is detected", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const r1 = await signPlpcReceipt(makeEntry({ outputHash: "1".repeat(64) }), PLPC_GENESIS_TAG, secretKey, publicKey);
    const r2 = await signPlpcReceipt(makeEntry({ outputHash: "2".repeat(64) }), r1.plpcTag, secretKey, publicKey);
    // Forge a replacement r2 that signs correctly but points at the genesis tag instead of r1's tag.
    const forgedR2 = await signPlpcReceipt(makeEntry({ outputHash: "2".repeat(64) }), PLPC_GENESIS_TAG, secretKey, publicKey);
    const result = await verifyPlpcChain([r1, forgedR2]);
    expect(result.valid).toBe(false);
    expect(result.brokenAtIndex).toBe(1);
  });
});
