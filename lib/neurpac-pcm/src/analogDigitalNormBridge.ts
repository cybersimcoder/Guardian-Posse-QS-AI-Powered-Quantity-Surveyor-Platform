/**
 * Analog-Digital Norm Bridge (ADNB) — Invention #51, PCM-XXVIII
 *
 * Composes two EXISTING, independently implemented PCM primitives that
 * currently never talk to each other:
 *   - PCM-VI NormBinder (innovations.ts) binds a discrete source block's
 *     Hamming weight into the CRTA chain material via `buildCRTAMaterial`,
 *     so any drift in a digitally-encoded block's norm is caught by chain
 *     verification (`computeTag` / `verifyTag`).
 *   - PCM-VII AnalogCodec (innovations.ts) interpolates a source block into
 *     a CONTINUOUS resistance state: a bracket pair (j0, j1) plus an
 *     interpolation coordinate `alpha` quantized to one of `mlcLevels`
 *     discrete rungs (`AnalogCodeword.quantizedAlpha`).
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: THE ANALOG PATH HAS NO CRYPTOGRAPHIC BINDING AT ALL
 *
 * `AnalogCodec.encode()` / `analogDecode()` never touch a CRTA chain, an
 * HMAC tag, or NormBinder's material — `AnalogCodeword` has no `crtaTag`
 * field and is never passed to `NormBinder.buildCRTAMaterial`. Every other
 * codec path in this portfolio (digital CRTA #01, NormBinder PCM-VI, TRP
 * #38, PQA #39, RQA #40) commits SOME cryptographically bound value into a
 * chain; the analog interpolation coordinate — the one piece of state that
 * actually determines what `analogDecode` reconstructs — commits nothing.
 * A verifier who only checks the digital NormBinder chain has zero
 * visibility into whether the `quantizedAlpha` an encoder reports for a
 * given block is the value that was actually used to interpolate it.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * ADNB FIX (non-invasive chain extension):
 *
 * 1. Derive a deterministic integer `levelIndex` from `quantizedAlpha` and
 *    `mlcLevels` — the discrete rung the interpolation coordinate resolves
 *    to (`round(quantizedAlpha * (mlcLevels - 1))`), bounded to
 *    `[0, mlcLevels - 1]` by construction (ADNB.1).
 * 2. When an `AnalogCodeword` accompanies a block, OPTIONALLY extend
 *    NormBinder's CRTA material with three additional fields
 *    (`analogLevel`, `analogLevels`, `analogBracket`) built from that
 *    `levelIndex`, `mlcLevels`, and `bracketIndex` — so the analog rung a
 *    block resolved to becomes part of the signed material for that block's
 *    tag, closing the "analog commits nothing" gap.
 * 3. This is a PURE EXTENSION, not a modification: `buildAdnbMaterial`
 *    called with no `analog` argument produces byte-identical JSON to
 *    `NormBinder.buildCRTAMaterial` for the same inputs (ADNB.3) — every
 *    existing digital-only CRTA chain continues to verify unchanged.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (formal/LeapB/AnalogDigitalNormBridge_Properties.thy):
 *
 *   ADNB.1 (Level boundedness): for any `quantizedAlpha` ∈ [0,1] and
 *     `mlcLevels` ≥ 1, `levelIndex` ∈ [0, mlcLevels - 1] — the committed
 *     rung is always a valid discrete level, never out of range.
 *
 *   ADNB.2 (Quantization step bound): the round-to-nearest quantization
 *     used to produce `quantizedAlpha` from a raw `alpha` ∈ [0,1] never
 *     drifts by more than half a level step: for `mlcLevels` ≥ 2,
 *     |alpha - quantizedAlpha| ≤ 1 / (2·(mlcLevels - 1)). A verifier who
 *     independently recomputes `alpha` from a decoded block can bound how
 *     far the committed rung is permitted to sit from the true coordinate.
 *
 *   ADNB.3 (Non-invasive extension): `buildAdnbMaterial(codeword, norm,
 *     prevTag)` called with no fourth argument is byte-identical to
 *     `NormBinder.buildCRTAMaterial(codeword, norm, prevTag)` — adding the
 *     analog fields is strictly additive and never changes the tag computed
 *     for a block that has no analog companion.
 *
 * SCOPE (honest): this composes two existing PCM primitives; it does not
 * claim new hardware access, on-target execution, or RTOS certification.
 * "Analog resistance state" here means whatever `PCMGeometricCard.
 * analogEncode()` returns from the caller's enrolled or surrogate PCM card.
 * This module is browser-safe (no node:crypto).
 */

import { hmacSha256hex } from "@workspace/verigate-contract";
import type { AnalogCodeword, NeurPacCodeword, NormBinding } from "./types.js";

export interface AdnbBinding {
  levelIndex: number;
  mlcLevels: number;
  bracketIndex: number;
}

/** ADNB.1 — deterministic, bounded discrete rung for a quantized alpha. */
export function levelIndex(
  codeword: Pick<AnalogCodeword, "quantizedAlpha" | "mlcLevels">,
): number {
  if (!Number.isFinite(codeword.mlcLevels) || codeword.mlcLevels < 1) {
    throw new Error("ADNB: mlcLevels must be a finite number >= 1");
  }
  if (codeword.mlcLevels === 1) return 0;
  const raw = Math.round(codeword.quantizedAlpha * (codeword.mlcLevels - 1));
  return Math.max(0, Math.min(codeword.mlcLevels - 1, raw));
}

/** Build the (levelIndex, mlcLevels, bracketIndex) binding for one AnalogCodeword. */
export function computeAdnbBinding(codeword: AnalogCodeword): AdnbBinding {
  return {
    levelIndex: levelIndex(codeword),
    mlcLevels: codeword.mlcLevels,
    bracketIndex: codeword.bracketIndex,
  };
}

/** ADNB.2 — the maximum permissible |alpha - quantizedAlpha| for a given resolution. */
export function quantizationStepBound(mlcLevels: number): number {
  if (mlcLevels < 2) return 0;
  return 1 / (2 * (mlcLevels - 1));
}

/** ADNB.2 (verifier-side check) — is a reported quantizedAlpha consistent with a raw alpha? */
export function withinQuantizationBound(
  alpha: number,
  quantizedAlpha: number,
  mlcLevels: number,
): boolean {
  const EPS = 1e-9; // floating-point tolerance, not part of the mathematical bound
  return Math.abs(alpha - quantizedAlpha) <= quantizationStepBound(mlcLevels) + EPS;
}

/**
 * ADNB.3 — extend NormBinder.buildCRTAMaterial with an OPTIONAL analog
 * binding. With `analog` omitted, the returned string is byte-identical to
 * NormBinder.buildCRTAMaterial's own output for the same first three
 * arguments (same key set, same key order, same values).
 */
export function buildAdnbMaterial(
  codeword: Omit<NeurPacCodeword, "crtaTag">,
  normBinding: NormBinding,
  prevTag: string,
  analog?: AnalogCodeword,
): string {
  const material: Record<string, unknown> = {
    codebookId: codeword.codebookId,
    ver: codeword.version,
    bits: codeword.bits,
    seq: codeword.sequence,
    normH: normBinding.hammingWeight,
    prev: prevTag,
  };
  if (analog) {
    const binding = computeAdnbBinding(analog);
    material.analogLevel = binding.levelIndex;
    material.analogLevels = binding.mlcLevels;
    material.analogBracket = binding.bracketIndex;
  }
  return JSON.stringify(material);
}

/** Compute the ADNB-extended CRTA tag (browser-safe HMAC-SHA256). */
export function computeAdnbTag(keyHex: string, material: string): string {
  return hmacSha256hex(keyHex, material);
}

/** Constant-time-compare verification of an ADNB-extended CRTA tag. */
export function verifyAdnbTag(keyHex: string, material: string, tag: string): boolean {
  const expected = computeAdnbTag(keyHex, material);
  if (expected.length !== tag.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ tag.charCodeAt(i);
  }
  return diff === 0;
}
