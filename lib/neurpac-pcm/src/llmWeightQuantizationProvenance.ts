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
 * repo's GCQ implementation over caller-supplied training vectors — it is
 * not an integration with any real LLM inference/training framework, and
 * it does not itself quantize a real transformer's weight tensors (no
 * PyTorch/safetensors reader exists here). The Hamming-lattice codebook
 * GCQ produces is a stand-in for the general codebook-quantization
 * problem, honestly scoped the same way GCQ itself is (see gcq.ts SCOPE
 * note). As with PLPC, `modelId`/`layerId` are caller-asserted labels, not
 * independently verified against any real model registry. No formal
 * (Isabelle/Z3) proof of LWQP.1/LWQP.2 exists yet — tested TypeScript
 * properties only.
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
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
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
