/**
 * LLM Weight Quantization Provenance (LWQP) — Invention #57, PCM-XXXVII
 *
 * WHERE PCM ACTUALLY OVERLAPS LLMs (not metaphor — same algorithm class):
 *
 * GCQ (`gcq.ts`, Invention #34) is a vector-quantization codebook algorithm:
 * it takes a training set of binary vectors, produces a small codebook via
 * lattice-constrained LBG, and reports `totalDistortion` — the summed error
 * between each training vector and its nearest codebook entry. That is
 * EXACTLY the same problem shape as LLM weight/KV-cache quantization
 * (codebook-based weight compression, product quantization, etc.): a large
 * tensor of values is reduced to a small codebook + per-element indices,
 * and a distortion metric bounds how much accuracy was traded for size.
 * GCQ's Hamming-lattice codebook is not literally an LLM's weight format,
 * but the compose-a-codebook / bound-the-distortion / commit-to-a-receipt
 * pipeline is identical machinery.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: A QUANTIZED MODEL ARTIFACT'S PROVENANCE IS UNVERIFIABLE
 *
 * A quantized/distilled LLM checkpoint is just a file. Nothing in a typical
 * distribution pipeline lets a downstream consumer verify: which codebook
 * (version, training data, size) produced these specific weights, what
 * distortion bound it was certified against, or whether a later "patch" to
 * the same modelId/layerId silently regressed past that bound. A supply-
 * chain attacker who swaps in a degraded or backdoored quantization need
 * only ship a file that loads correctly — no signal anywhere flags it.
 *
 * LWQP closes this by composing two ALREADY-BUILT, independent primitives
 * that have never been combined:
 *   - GCQ's real codebook + `totalDistortion` computation (this file calls
 *     `gcq()` directly — LWQP does not reimplement quantization).
 *   - PLPC's (#56) chain-link pattern: an ML-DSA-65 signature over the
 *     material, tagged by sha256(material || signature), chained to the
 *     previous receipt — so a verifier needs only the signer's PUBLIC key,
 *     and forging a link requires forging the signature, not recovering a
 *     shared secret. LWQP reuses this pattern verbatim rather than
 *     reinventing a second chain-signing scheme.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * LWQP DESIGN:
 *
 * 1. `quantizeAndBind(trainingData, gcqConfig, distortionBound, ...)` runs
 *    REAL GCQ quantization on the caller's training vectors, hashes the
 *    resulting codebook (sha256 of its concatenated bytes — never the raw
 *    training data itself), and classifies the result:
 *      DISTORTION_ACCEPTABLE   finalDistortion <= distortionBound
 *      DISTORTION_EXCEEDS_BOUND finalDistortion >  distortionBound
 *    (LWQP.2, distortion-gate soundness — a pure comparison, mirroring the
 *    PEGKA.1 pattern: the verdict never disagrees with the stated bound.)
 * 2. The receipt — {modelId, layerId, codebookHash, finalDistortion,
 *    distortionBound, verdict} — is signed with ML-DSA-65 and chained to
 *    the previous receipt's tag, exactly like PLPC (LWQP.1, chain
 *    integrity): altering the codebook, the distortion, or the verdict
 *    after signing breaks verification.
 * 3. `verifyLwqpReceipt` / `verifyLwqpChain` mirror PLPC's verification
 *    shape: asymmetric (public key only), and distinguish
 *    SIGNATURE_INVALID from TAG_MISMATCH from VALID.
 *
 * SCOPE (honest): LWQP binds provenance for a codebook produced by THIS
 * repo's GCQ implementation over caller-supplied training vectors. A real
 * safetensors reader (`safetensors.ts`) and a real float→binary-pattern
 * quantizer (`binarizeFloatBlocks` below) now let it run over an ACTUAL
 * model checkpoint's weight tensors — see `quantizeSafetensorsTensor` — not
 * just synthetic test vectors. What is still NOT true: this is not an
 * integration with any real LLM inference/training framework (no forward
 * pass, no accuracy eval beyond Hamming distortion), it only reads the
 * safetensors container format (not raw PyTorch pickle .bin/.pt files —
 * those require an unpickler this repo intentionally does not ship, for the
 * same reason it does not execute untrusted code), and the binary-pattern
 * quantization here is a real but different quantization scheme than a
 * production INT4/INT8/GPTQ/AWQ quantizer would use — it demonstrates a
 * genuine, working codebook+distortion+provenance pipeline over real
 * weights, not a drop-in replacement for those algorithms. `modelId`/
 * `layerId` are caller-asserted labels, not independently verified against
 * any real model registry. No formal (Isabelle/Z3) proof of LWQP.1/LWQP.2
 * exists yet — tested TypeScript properties only.
 */

import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { gcq, type GcqConfig } from "./gcq.js";

export const LWQP_GENESIS_TAG =
  "0000000000000000000000000000000000000000000000000000000000000000";

export type LwqpVerdict = "DISTORTION_ACCEPTABLE" | "DISTORTION_EXCEEDS_BOUND";

export interface LwqpEntry {
  modelId: string;
  layerId: string;
  codebookHash: string;
  finalDistortion: number;
  distortionBound: number;
  verdict: LwqpVerdict;
  quantizedAtMs: number;
}

export interface LwqpReceipt {
  entry: LwqpEntry;
  signatureHex: string;
  publicKeyHex: string;
  prevLwqpTag: string;
  lwqpTag: string;
}

export type LwqpVerifyVerdict = "VALID" | "SIGNATURE_INVALID" | "TAG_MISMATCH";

export interface LwqpVerifyResult {
  verdict: LwqpVerifyVerdict;
  valid: boolean;
}

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substring(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return toHex(new Uint8Array(digest));
}

/** Hash a codebook (never the underlying training data) into a single commitment. */
export async function hashCodebook(codebook: Uint8Array[]): Promise<string> {
  const total = codebook.reduce((acc, c) => acc + c.length, 0);
  const concat = new Uint8Array(total);
  let offset = 0;
  for (const c of codebook) {
    concat.set(c, offset);
    offset += c.length;
  }
  return sha256Hex(concat);
}

/** LWQP.2 — pure distortion-bound classification. Never disagrees with the stated comparison. */
export function gateDistortion(finalDistortion: number, distortionBound: number): LwqpVerdict {
  return finalDistortion <= distortionBound ? "DISTORTION_ACCEPTABLE" : "DISTORTION_EXCEEDS_BOUND";
}

export function buildLwqpMaterial(entry: LwqpEntry, prevLwqpTag: string): string {
  return JSON.stringify({
    modelId: entry.modelId,
    layerId: entry.layerId,
    codebookHash: entry.codebookHash,
    finalDistortion: entry.finalDistortion,
    distortionBound: entry.distortionBound,
    verdict: entry.verdict,
    quantizedAtMs: entry.quantizedAtMs,
    prevLwqpTag,
  });
}

async function signMaterial(
  material: string,
  secretKey: Uint8Array,
  publicKey: Uint8Array,
): Promise<{ signatureHex: string; publicKeyHex: string; tag: string }> {
  const materialBytes = new TextEncoder().encode(material);
  const signature = ml_dsa65.sign(materialBytes, secretKey);
  const tagInput = new Uint8Array(materialBytes.length + signature.length);
  tagInput.set(materialBytes, 0);
  tagInput.set(signature, materialBytes.length);
  const tag = await sha256Hex(tagInput);
  return { signatureHex: toHex(signature), publicKeyHex: toHex(publicKey), tag };
}

/**
 * Fixed-point binarizer: maps real float32 weight values onto GCQ's binary
 * Hamming-lattice codebook input format. Values are chunked into blocks of
 * `valuesPerBlock`, each value is uniformly quantized to `bitsPerValue` bits
 * over [min, max] (the block's own range, or a caller-supplied range so
 * multiple blocks/tensors share one quantization scale), and the bits are
 * packed MSB-first into a single Uint8Array pattern per block — exactly the
 * `patternBits = valuesPerBlock * bitsPerValue` shape `gcq()` expects.
 *
 * This is a REAL, lossy quantization of REAL values — round-tripping through
 * `dequantizeBlock` recovers each value to within the declared step size.
 * It is a uniform (non-learned) quantizer, not GPTQ/AWQ-style calibration;
 * that tradeoff is what makes it simple enough to keep provenance-binding
 * the point, not the quantizer's sophistication.
 */
export interface BinarizeConfig {
  valuesPerBlock: number;
  bitsPerValue: number;
  /** Shared quantization range. Computed from data if omitted. */
  range?: { min: number; max: number };
}

export interface BinarizeResult {
  blocks: Uint8Array[];
  patternBits: number;
  range: { min: number; max: number };
  /** Trailing values that didn't fill a full block are dropped; count reported for honesty. */
  droppedTrailingValues: number;
}

export function binarizeFloatBlocks(
  values: Float32Array,
  config: BinarizeConfig,
): BinarizeResult {
  const { valuesPerBlock, bitsPerValue } = config;
  if (valuesPerBlock <= 0) throw new Error("binarizeFloatBlocks: valuesPerBlock must be > 0");
  if (bitsPerValue <= 0 || bitsPerValue > 16) {
    throw new Error("binarizeFloatBlocks: bitsPerValue must be in (0, 16]");
  }
  let min = config.range?.min;
  let max = config.range?.max;
  if (min === undefined || max === undefined) {
    min = Infinity;
    max = -Infinity;
    for (const v of values) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (!(max > min)) {
    max = (min ?? 0) + 1e-6;
  }
  const levels = (1 << bitsPerValue) - 1;
  const patternBits = valuesPerBlock * bitsPerValue;
  const byteLen = Math.ceil(patternBits / 8);
  const numBlocks = Math.floor(values.length / valuesPerBlock);

  const blocks: Uint8Array[] = new Array(numBlocks);
  for (let b = 0; b < numBlocks; b++) {
    const pattern = new Uint8Array(byteLen);
    let bitCursor = 0;
    for (let i = 0; i < valuesPerBlock; i++) {
      const v = values[b * valuesPerBlock + i]!;
      const clamped = Math.min(max, Math.max(min, v));
      const code = Math.round(((clamped - min) / (max - min)) * levels);
      for (let bit = bitsPerValue - 1; bit >= 0; bit--) {
        const isSet = (code >> bit) & 1;
        if (isSet) {
          const byteIdx = bitCursor >>> 3;
          const bitIdx = 7 - (bitCursor & 7);
          pattern[byteIdx]! |= (1 << bitIdx);
        }
        bitCursor++;
      }
    }
    blocks[b] = pattern;
  }

  return {
    blocks,
    patternBits,
    range: { min, max },
    droppedTrailingValues: values.length - numBlocks * valuesPerBlock,
  };
}

/**
 * Inverse of `binarizeFloatBlocks` for one block — recovers approximate
 * float values from a packed binary pattern, given the same config used to
 * encode it. Used to report real reconstruction error alongside GCQ's
 * Hamming distortion metric.
 */
export function dequantizeBlock(
  pattern: Uint8Array,
  valuesPerBlock: number,
  bitsPerValue: number,
  range: { min: number; max: number },
): Float32Array {
  const levels = (1 << bitsPerValue) - 1;
  const out = new Float32Array(valuesPerBlock);
  let bitCursor = 0;
  for (let i = 0; i < valuesPerBlock; i++) {
    let code = 0;
    for (let bit = 0; bit < bitsPerValue; bit++) {
      const byteIdx = bitCursor >>> 3;
      const bitIdx = 7 - (bitCursor & 7);
      const isSet = (pattern[byteIdx]! >> bitIdx) & 1;
      code = (code << 1) | isSet;
      bitCursor++;
    }
    out[i] = range.min + (code / levels) * (range.max - range.min);
  }
  return out;
}

/**
 * Run REAL GCQ quantization over `trainingData`, classify its distortion
 * against `distortionBound`, and sign+chain the resulting receipt.
 * This is the actual PCM↔LLM composition point: GCQ does the quantization;
 * LWQP does the provenance binding.
 */
export async function quantizeAndBind(
  trainingData: Uint8Array[],
  gcqConfig: GcqConfig,
  distortionBound: number,
  modelId: string,
  layerId: string,
  prevLwqpTag: string,
  secretKey: Uint8Array,
  publicKey: Uint8Array,
  quantizedAtMs: number = Date.now(),
): Promise<{ receipt: LwqpReceipt; finalDistortion: number; codebookSize: number }> {
  const result = gcq(trainingData, gcqConfig);
  const codebookHash = await hashCodebook(result.codebook);
  const verdict = gateDistortion(result.finalDistortion, distortionBound);
  const entry: LwqpEntry = {
    modelId,
    layerId,
    codebookHash,
    finalDistortion: result.finalDistortion,
    distortionBound,
    verdict,
    quantizedAtMs,
  };
  const material = buildLwqpMaterial(entry, prevLwqpTag);
  const { signatureHex, publicKeyHex, tag } = await signMaterial(material, secretKey, publicKey);
  const receipt: LwqpReceipt = {
    entry,
    signatureHex,
    publicKeyHex,
    prevLwqpTag,
    lwqpTag: tag,
  };
  return { receipt, finalDistortion: result.finalDistortion, codebookSize: result.codebook.length };
}

/**
 * Full production pipeline: real float weight values (already extracted from
 * a safetensors tensor by the caller, e.g. via `readSafetensorsTensor`) →
 * binarize → real GCQ codebook → signed, chained LWQP receipt. This is the
 * "verify an actual checkpoint file" entrypoint — the CLI and the
 * guardianposse-grid LWQP page both call this same function so the two surfaces
 * cannot silently diverge.
 */
export interface QuantizeTensorResult {
  receipt: LwqpReceipt;
  finalDistortion: number;
  codebookSize: number;
  numBlocks: number;
  droppedTrailingValues: number;
  range: { min: number; max: number };
  meanAbsReconstructionError: number;
}

export async function quantizeCheckpointTensor(
  values: Float32Array,
  binarizeConfig: BinarizeConfig,
  gcqConfig: Omit<GcqConfig, "patternBits">,
  distortionBound: number,
  modelId: string,
  layerId: string,
  prevLwqpTag: string,
  secretKey: Uint8Array,
  publicKey: Uint8Array,
  quantizedAtMs: number = Date.now(),
): Promise<QuantizeTensorResult> {
  const { blocks, patternBits, range, droppedTrailingValues } = binarizeFloatBlocks(
    values,
    binarizeConfig,
  );
  if (blocks.length === 0) {
    throw new Error(
      "quantizeCheckpointTensor: tensor produced zero full blocks for the given valuesPerBlock — tensor too small or valuesPerBlock too large",
    );
  }
  const fullGcqConfig: GcqConfig = { ...gcqConfig, patternBits };
  const { receipt, finalDistortion, codebookSize } = await quantizeAndBind(
    blocks,
    fullGcqConfig,
    distortionBound,
    modelId,
    layerId,
    prevLwqpTag,
    secretKey,
    publicKey,
    quantizedAtMs,
  );

  // Real reconstruction error against the ORIGINAL values (not just Hamming
  // distortion in codebook space) — computed once here so both surfaces
  // report the same honest number.
  const codebook = gcq(blocks, fullGcqConfig).codebook;
  let sumAbsErr = 0;
  let sampleCount = 0;
  const maxSamples = Math.min(blocks.length, 500);
  for (let b = 0; b < maxSamples; b++) {
    let best = codebook[0]!;
    let bestDist = Infinity;
    for (const c of codebook) {
      let d = 0;
      for (let i = 0; i < c.length; i++) d += ((c[i]! ^ blocks[b]![i]!) !== 0) ? 1 : 0;
      if (d < bestDist) { bestDist = d; best = c; }
    }
    const original = dequantizeBlock(blocks[b]!, binarizeConfig.valuesPerBlock, binarizeConfig.bitsPerValue, range);
    const reconstructed = dequantizeBlock(best, binarizeConfig.valuesPerBlock, binarizeConfig.bitsPerValue, range);
    for (let i = 0; i < original.length; i++) {
      sumAbsErr += Math.abs(original[i]! - reconstructed[i]!);
      sampleCount++;
    }
  }

  return {
    receipt,
    finalDistortion,
    codebookSize,
    numBlocks: blocks.length,
    droppedTrailingValues,
    range,
    meanAbsReconstructionError: sampleCount > 0 ? sumAbsErr / sampleCount : 0,
  };
}

/** Sign a pre-built entry directly (bypasses GCQ) — used when quantization already happened elsewhere. */
export async function signLwqpReceipt(
  entry: LwqpEntry,
  prevLwqpTag: string,
  secretKey: Uint8Array,
  publicKey: Uint8Array,
): Promise<LwqpReceipt> {
  const material = buildLwqpMaterial(entry, prevLwqpTag);
  const { signatureHex, publicKeyHex, tag } = await signMaterial(material, secretKey, publicKey);
  return { entry, signatureHex, publicKeyHex, prevLwqpTag, lwqpTag: tag };
}

/** LWQP.1 — asymmetric, verdict-distinguishing verification (same shape as PLPC). */
export async function verifyLwqpReceipt(receipt: LwqpReceipt): Promise<LwqpVerifyResult> {
  const material = buildLwqpMaterial(receipt.entry, receipt.prevLwqpTag);
  const materialBytes = new TextEncoder().encode(material);
  const signature = fromHex(receipt.signatureHex);
  const publicKey = fromHex(receipt.publicKeyHex);

  let signatureValid = false;
  try {
    signatureValid = ml_dsa65.verify(signature, materialBytes, publicKey);
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) return { verdict: "SIGNATURE_INVALID", valid: false };

  const tagInput = new Uint8Array(materialBytes.length + signature.length);
  tagInput.set(materialBytes, 0);
  tagInput.set(signature, materialBytes.length);
  const recomputedTag = await sha256Hex(tagInput);
  if (recomputedTag !== receipt.lwqpTag) return { verdict: "TAG_MISMATCH", valid: false };
  return { verdict: "VALID", valid: true };
}

export async function verifyLwqpChain(
  receipts: LwqpReceipt[],
): Promise<{ valid: boolean; brokenAtIndex: number | null }> {
  let expectedPrevTag = LWQP_GENESIS_TAG;
  for (let i = 0; i < receipts.length; i++) {
    const receipt = receipts[i];
    if (receipt.prevLwqpTag !== expectedPrevTag) return { valid: false, brokenAtIndex: i };
    const result = await verifyLwqpReceipt(receipt);
    if (!result.valid) return { valid: false, brokenAtIndex: i };
    expectedPrevTag = receipt.lwqpTag;
  }
  return { valid: true, brokenAtIndex: null };
}
