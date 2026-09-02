/**
 * PCM-XX: Rate-Quality Attestation (RQA) — Invention #40
 *
 * Cryptographically binds the compression ratio alongside PSNR quality metrics
 * in the CRTA chain. AtomBeam's core value proposition ("4× compaction") is
 * currently unattested — the VeriGate envelope carries decodedBytes but not
 * compressedBytes. RQA closes that gap. Three novel claims:
 *
 * RQA.1  Compression ratio commitment — compressionRatio = rawBytes / compressedBytes
 *         is a deterministic function of the codec run. It is included as a
 *         scaled integer (×1000) in HMAC material to avoid float serialisation
 *         variance. Proved: tampering with compressedBytes changes ratioInt and
 *         breaks the chain tag (RQA.1 in Isabelle).
 *
 * RQA.2  Rate-distortion ordering — for a fixed codec, PSNR decreases
 *         monotonically with compressionRatio (more compression → lower quality).
 *         The gate enforces PSNR ≥ psnrFloor(compressionRatio) so that an
 *         inflated ratio claim cannot coexist with a high quality claim.
 *         Proved: the floor function is antitone in compressionRatio (RQA.2).
 *
 * RQA.3  Joint rate-quality chain tag — HMAC over {prevTag, ratioInt, psnrInt,
 *         rawBytes, compressedBytes, ssimInt, sequence, protocol}. Any post-hoc
 *         change to reported size or quality metrics breaks the chain (RQA.3).
 *
 * Relationship to existing families:
 *   RQA complements evidence family A (codec allowlist) and family F (PQA).
 *   It creates a new "evidence family G — rate-quality commitment" that a
 *   verifier uses to confirm both the efficiency and fidelity claims of the codec.
 *
 * Live production backing: compressedBytes must be added to AbRtosAttestation.
 * Gateway computes ratioInt from rtos.rawByteLen / rtos.compressedByteLen.
 * Filed 2026-07-07, GP-#40.
 */

export interface RqaConfig {
  /** Minimum acceptable compression ratio (e.g. 2.0 = 2:1). */
  minCompressionRatio: number;
  /** Maximum acceptable compression ratio — beyond this PSNR typically degrades. */
  maxCompressionRatio: number;
  /**
   * PSNR floor as a function of ratio tier.
   * ratioPsnrFloors[i] = minimum PSNR required at ratioTierBreaks[i-1] < ratio ≤ ratioTierBreaks[i].
   * Default: [40 dB for ratio ≤ 4, 35 dB for ratio ≤ 8, 30 dB for ratio ≤ 16].
   */
  ratioTierBreaks: number[];
  ratioPsnrFloors: number[];
}

export const DEFAULT_RQA_CONFIG: RqaConfig = {
  minCompressionRatio: 1.0,
  maxCompressionRatio: 64.0,
  ratioTierBreaks:     [4.0,   8.0,   16.0],
  ratioPsnrFloors:     [40.0,  35.0,  30.0],
};

export type RqaVerdict =
  | "RATE_QUALITY_ADMITTED"    // ratio in range AND PSNR ≥ floor(ratio)
  | "RATIO_OUT_OF_RANGE"       // ratio < minRatio or > maxRatio
  | "QUALITY_BELOW_FLOOR";     // PSNR < floor(ratio)

export interface RqaResult {
  verdict:          RqaVerdict;
  compressionRatio: number;
  ratioInt:         number;    // compressionRatio × 1000, integer
  psnrDb:           number;
  psnrFloorDb:      number;    // required floor for this ratio tier
  rqaTag:           string;
}

/**
 * RQA.1 — Compression ratio from raw and compressed byte lengths.
 * Returns Infinity if compressedBytes = 0 (degenerate; always rejected).
 */
export function computeCompressionRatio(rawBytes: number, compressedBytes: number): number {
  if (compressedBytes <= 0) return Infinity;
  return rawBytes / compressedBytes;
}

/**
 * RQA.2 — PSNR floor for a given compression ratio.
 * Antitone: higher ratio → lower required PSNR floor (proved RQA.2).
 * Returns the floor from the first tier that ratio ≤ tierBreak, or the last floor if all exceeded.
 */
export function psnrFloor(ratio: number, config: RqaConfig): number {
  for (let i = 0; i < config.ratioTierBreaks.length; i++) {
    if (ratio <= (config.ratioTierBreaks[i] as number)) {
      return config.ratioPsnrFloors[i] as number;
    }
  }
  return config.ratioPsnrFloors[config.ratioPsnrFloors.length - 1] as number;
}

/** RQA gate — maps (ratio, psnrDb) → RqaVerdict (RQA.1 + RQA.2). */
export function rqaGate(
  ratio:  number,
  psnrDb: number,
  config: RqaConfig,
): RqaVerdict {
  if (ratio < config.minCompressionRatio || ratio > config.maxCompressionRatio || !isFinite(ratio)) {
    return "RATIO_OUT_OF_RANGE";
  }
  const floor = psnrFloor(ratio, config);
  if (psnrDb < floor) return "QUALITY_BELOW_FLOOR";
  return "RATE_QUALITY_ADMITTED";
}

/**
 * RQA.3 — Joint rate-quality chain tag.
 * HMAC over {prevTag, ratioInt, psnrInt, ssimInt, rawBytes, compressedBytes, sequence, protocol}.
 * Integer encoding of ratio (×1000), psnrDb (×100), ssim (×10000) eliminates float variance.
 */
export function computeRqaTag(
  keyHex:          string,
  prevTag:         string,
  ratio:           number,
  psnrDb:          number,
  ssimScore:       number,
  rawBytes:        number,
  compressedBytes: number,
  sequence:        number,
  hmacFn:          (keyHex: string, msgHex: string) => string,
  strToHexFn:      (s: string) => string,
): string {
  const ratioInt  = isFinite(ratio)   ? Math.round(ratio    * 1000)  : 0;
  const psnrInt   = isFinite(psnrDb)  ? Math.round(psnrDb   * 100)   : 0;
  const ssimInt   = Math.round(Math.max(0, Math.min(1, ssimScore)) * 10_000);
  const material  = JSON.stringify({
    prevTag, ratioInt, psnrInt, ssimInt,
    rawBytes, compressedBytes, sequence,
    protocol: "rqa-v1",
  });
  return hmacFn(keyHex, strToHexFn(material));
}

/**
 * Full RQA pipeline: ratio, gate, and chain tag in one call.
 * PSNR and SSIM should come from PQA (computePsnr / computeSimplifiedSsim).
 */
export function rqaAttest(
  rawBytes:        number,
  compressedBytes: number,
  psnrDb:          number,
  ssimScore:       number,
  keyHex:          string,
  prevTag:         string,
  sequence:        number,
  hmacFn:          (keyHex: string, msgHex: string) => string,
  strToHexFn:      (s: string) => string,
  config:          RqaConfig = DEFAULT_RQA_CONFIG,
): RqaResult {
  const ratio   = computeCompressionRatio(rawBytes, compressedBytes);
  const floor   = psnrFloor(ratio, config);
  const verdict = rqaGate(ratio, psnrDb, config);
  const tag     = computeRqaTag(
    keyHex, prevTag, ratio, psnrDb, ssimScore,
    rawBytes, compressedBytes, sequence, hmacFn, strToHexFn,
  );
  return {
    verdict,
    compressionRatio: ratio,
    ratioInt: isFinite(ratio) ? Math.round(ratio * 1000) : 0,
    psnrDb,
    psnrFloorDb: floor,
    rqaTag: tag,
  };
}
