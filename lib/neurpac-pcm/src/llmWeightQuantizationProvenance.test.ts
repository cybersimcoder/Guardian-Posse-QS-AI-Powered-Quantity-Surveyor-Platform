import { describe, it, expect } from "vitest";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  LWQP_GENESIS_TAG,
  gateDistortion,
  hashCodebook,
  quantizeAndBind,
  signLwqpReceipt,
  verifyLwqpReceipt,
  verifyLwqpChain,
  type LwqpEntry,
} from "./llmWeightQuantizationProvenance.js";

function randomPattern(bits: number, rng: () => number): Uint8Array {
  const bytes = new Uint8Array(Math.ceil(bits / 8));
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(rng() * 256);
  return bytes;
}

function makeTrainingData(n: number, bits: number, seed: number): Uint8Array[] {
  let s = seed;
  const rng = () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 0xffffffff;
  };
  return Array.from({ length: n }, () => randomPattern(bits, rng));
}

function makeEntry(overrides: Partial<LwqpEntry> = {}): LwqpEntry {
  return {
    modelId: "kojie-llm-7b",
    layerId: "layer.12.mlp.down_proj",
    codebookHash: "d".repeat(64),
    finalDistortion: 42,
    distortionBound: 100,
    verdict: "DISTORTION_ACCEPTABLE",
    quantizedAtMs: 1_752_000_000_000,
    ...overrides,
  };
}

describe("LLM Weight Quantization Provenance (LWQP)", () => {
  it("LWQP.2 — distortion gate never disagrees with the stated comparison", () => {
    expect(gateDistortion(10, 20)).toBe("DISTORTION_ACCEPTABLE");
    expect(gateDistortion(20, 20)).toBe("DISTORTION_ACCEPTABLE");
    expect(gateDistortion(21, 20)).toBe("DISTORTION_EXCEEDS_BOUND");
  });

  it("hashCodebook is deterministic and content-sensitive", async () => {
    const codebook = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5, 6])];
    const h1 = await hashCodebook(codebook);
    const h2 = await hashCodebook(codebook);
    expect(h1).toBe(h2);
    const different = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5, 7])];
    const h3 = await hashCodebook(different);
    expect(h3).not.toBe(h1);
  });

  it("LWQP.1/LWQP.2 — quantizeAndBind runs real GCQ and produces a VALID, correctly-gated receipt", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const trainingData = makeTrainingData(64, 32, 7);
    const { receipt, finalDistortion, codebookSize } = await quantizeAndBind(
      trainingData,
      { codebookSize: 8, patternBits: 32, seed: "lwqp-test" },
      /* distortionBound */ 100_000,
      "kojie-llm-7b",
      "layer.0.attn.qkv",
      LWQP_GENESIS_TAG,
      secretKey,
      publicKey,
    );
    expect(codebookSize).toBe(8);
    expect(receipt.entry.finalDistortion).toBe(finalDistortion);
    expect(receipt.entry.verdict).toBe(gateDistortion(finalDistortion, 100_000));
    const result = await verifyLwqpReceipt(receipt);
    expect(result.verdict).toBe("VALID");
  });

  it("quantizeAndBind flags DISTORTION_EXCEEDS_BOUND when the bound is set unrealistically low", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const trainingData = makeTrainingData(64, 32, 11);
    const { receipt } = await quantizeAndBind(
      trainingData,
      { codebookSize: 4, patternBits: 32, seed: "lwqp-test-2" },
      /* distortionBound */ 0,
      "kojie-llm-7b",
      "layer.3.mlp.gate_proj",
      LWQP_GENESIS_TAG,
      secretKey,
      publicKey,
    );
    expect(receipt.entry.verdict).toBe("DISTORTION_EXCEEDS_BOUND");
    const result = await verifyLwqpReceipt(receipt);
    expect(result.verdict).toBe("VALID");
  });

  it("LWQP.1 — verification is asymmetric: a signature from the wrong key fails as SIGNATURE_INVALID", async () => {
    const signer = ml_dsa65.keygen();
    const impostor = ml_dsa65.keygen();
    const receipt = await signLwqpReceipt(makeEntry(), LWQP_GENESIS_TAG, signer.secretKey, signer.publicKey);
    const tampered = { ...receipt, publicKeyHex: Buffer.from(impostor.publicKey).toString("hex") };
    const result = await verifyLwqpReceipt(tampered);
    expect(result.verdict).toBe("SIGNATURE_INVALID");
    expect(result.valid).toBe(false);
  });

  it("LWQP.1 — tampering with the entry after signing (e.g. inflating the verdict) breaks verification", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const receipt = await signLwqpReceipt(
      makeEntry({ finalDistortion: 500, distortionBound: 100, verdict: "DISTORTION_EXCEEDS_BOUND" }),
      LWQP_GENESIS_TAG,
      secretKey,
      publicKey,
    );
    const tampered = { ...receipt, entry: { ...receipt.entry, verdict: "DISTORTION_ACCEPTABLE" as const } };
    const result = await verifyLwqpReceipt(tampered);
    expect(result.valid).toBe(false);
  });

  it("LWQP.1 — a chain of receipts verifies end-to-end when unbroken", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const r1 = await signLwqpReceipt(makeEntry({ layerId: "layer.0" }), LWQP_GENESIS_TAG, secretKey, publicKey);
    const r2 = await signLwqpReceipt(makeEntry({ layerId: "layer.1" }), r1.lwqpTag, secretKey, publicKey);
    const r3 = await signLwqpReceipt(makeEntry({ layerId: "layer.2" }), r2.lwqpTag, secretKey, publicKey);
    const result = await verifyLwqpChain([r1, r2, r3]);
    expect(result.valid).toBe(true);
    expect(result.brokenAtIndex).toBeNull();
  });

  it("LWQP.1 — a spliced-in receipt (wrong prevLwqpTag) is detected", async () => {
    const { publicKey, secretKey } = ml_dsa65.keygen();
    const r1 = await signLwqpReceipt(makeEntry({ layerId: "layer.0" }), LWQP_GENESIS_TAG, secretKey, publicKey);
    const r2 = await signLwqpReceipt(makeEntry({ layerId: "layer.1" }), r1.lwqpTag, secretKey, publicKey);
    const forgedR2 = await signLwqpReceipt(makeEntry({ layerId: "layer.1" }), LWQP_GENESIS_TAG, secretKey, publicKey);
    const result = await verifyLwqpChain([r1, forgedR2]);
    expect(result.valid).toBe(false);
    expect(result.brokenAtIndex).toBe(1);
  });
});
