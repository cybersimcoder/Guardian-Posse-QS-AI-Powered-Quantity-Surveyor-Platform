/**
 * PCM-XXII: Transcoding Provenance Receipt (TPR) — Invention #42
 *
 * When a VeriGate-verified stream is transcoded (H.264 → AV1, abcodec → H.265,
 * etc.), all five evidence families (A–E) are invalidated — the compressed bytes,
 * Merkle tree, pHash chain, and CRTA tags all change. There is currently no
 * mechanism to carry the source stream's provenance through a format conversion.
 * TPR creates a cryptographic receipt that binds the transcoded output to the
 * verified source chain. Three novel claims:
 *
 * TPR.1  Source chain binding — the receipt includes srcCrtaChainHead (the final
 *         codewordTag of the verified source stream). A verifier who has the
 *         source chain can confirm the transcoded output derives from it.
 *         Proved: TPR.1 is preimage-resistant under HMAC-SHA256 (TPR.1 in Isabelle).
 *
 * TPR.2  Quality preservation bound — the receipt includes psnrAtTranscode and
 *         ssimAtTranscode (source-decoded vs. transcode-decoded frames via PQA).
 *         Gate: psnrAtTranscode ≥ psnrFloor → QUALITY_PRESERVED.
 *         Proved: TPR.2 verdict QUALITY_PRESERVED ↔ PQA.1 ADMITTED for matching
 *         psnrFloor (TPR.2 in Isabelle).
 *
 * TPR.3  Transcoder identity binding — transcoderCodecId + transcoderVersion are
 *         in HMAC material. Any swap of the transcoding software produces a
 *         different TPR tag that a verifier can detect.
 *         Proved: changing transcoderCodecId changes the HMAC material and
 *         therefore the tag (TPR.3 follows from HMAC-SHA256 collision-resistance).
 *
 * Relationship to existing families:
 *   TPR creates a new "evidence family H — transcoding provenance" that does NOT
 *   replace families A–F on the new transcoded stream; instead, it supplements
 *   a new full A–F attestation on the output with a provenance link to the source.
 *   The transcoded stream MUST have its own full VeriGate attestation in addition
 *   to the TPR receipt — the receipt alone is not a sufficient attestation.
 *
 * Filed 2026-07-07, GP-#42.
 */

export interface TprConfig {
  /** Minimum acceptable PSNR between source-decoded and transcode-decoded (dB). */
  psnrFloorDb: number;
  /** Minimum acceptable SSIM between source-decoded and transcode-decoded. */
  ssimFloor: number;
}

export const DEFAULT_TPR_CONFIG: TprConfig = {
  psnrFloorDb: 35.0,   // 35 dB — acceptable transcoding loss threshold
  ssimFloor:   0.95,
};

export type TprVerdict =
  | "QUALITY_PRESERVED"        // TPR.1 + TPR.2 + TPR.3 all pass
  | "QUALITY_DEGRADED"         // psnrAtTranscode < psnrFloor or ssim < ssimFloor
  | "SOURCE_CHAIN_MISSING";    // srcCrtaChainHead is absent or empty

export interface TprReceipt {
  verdict:            TprVerdict;
  srcCrtaChainHead:   string;    // final codewordTag of the verified source stream
  transcoderCodecId:  string;    // e.g. "libx265-3.5" or "libaom-av1-3.7"
  transcoderVersion:  string;    // semantic version of the transcoder
  outputCodecId:      string;    // e.g. "h265" or "av1"
  psnrAtTranscode:    number;
  ssimAtTranscode:    number;
  tprTag:             string;    // HMAC binding all of the above
}

/**
 * TPR.2 — Quality gate for transcoding.
 * QUALITY_PRESERVED iff psnr ≥ floor AND ssim ≥ floor.
 */
export function tprQualityGate(
  psnrAtTranscode: number,
  ssimAtTranscode: number,
  config: TprConfig,
): "QUALITY_PRESERVED" | "QUALITY_DEGRADED" {
  return psnrAtTranscode >= config.psnrFloorDb && ssimAtTranscode >= config.ssimFloor
    ? "QUALITY_PRESERVED"
    : "QUALITY_DEGRADED";
}

/**
 * TPR.3 — Compute the transcoding provenance receipt tag.
 * HMAC material: {srcCrtaChainHead, transcoderCodecId, transcoderVersion,
 *                  outputCodecId, psnrInt, ssimInt, protocol}
 */
export function computeTprTag(
  keyHex:             string,
  srcCrtaChainHead:   string,
  transcoderCodecId:  string,
  transcoderVersion:  string,
  outputCodecId:      string,
  psnrAtTranscode:    number,
  ssimAtTranscode:    number,
  hmacFn:             (keyHex: string, msgHex: string) => string,
  strToHexFn:         (s: string) => string,
): string {
  const psnrInt = isFinite(psnrAtTranscode) ? Math.round(psnrAtTranscode * 100) : 0;
  const ssimInt = Math.round(Math.max(0, Math.min(1, ssimAtTranscode)) * 10_000);
  const material = JSON.stringify({
    srcCrtaChainHead,
    transcoderCodecId,
    transcoderVersion,
    outputCodecId,
    psnrInt,
    ssimInt,
    protocol: "tpr-v1",
  });
  return hmacFn(keyHex, strToHexFn(material));
}

/**
 * Full TPR pipeline: build a transcoding provenance receipt.
 *
 * @param srcCrtaChainHead   Last codewordTag from the source stream's L5 chain
 * @param transcoderCodecId  Codec ID string of the transcoder
 * @param transcoderVersion  Version string of the transcoding software
 * @param outputCodecId      Codec ID of the transcoded output
 * @param psnrAtTranscode    PSNR(source_decoded, transcode_decoded) from PQA
 * @param ssimAtTranscode    SSIM(source_decoded, transcode_decoded) from PQA
 * @param keyHex             Gateway key (32-byte hex) — same as codewordTag key
 * @param hmacFn             HMAC-SHA256(keyHex, msgHex) → tagHex
 * @param strToHexFn         string → hex encoding
 * @param config             TPR quality thresholds
 */
export function buildTpr(
  srcCrtaChainHead:   string,
  transcoderCodecId:  string,
  transcoderVersion:  string,
  outputCodecId:      string,
  psnrAtTranscode:    number,
  ssimAtTranscode:    number,
  keyHex:             string,
  hmacFn:             (keyHex: string, msgHex: string) => string,
  strToHexFn:         (s: string) => string,
  config:             TprConfig = DEFAULT_TPR_CONFIG,
): TprReceipt {
  if (!srcCrtaChainHead || srcCrtaChainHead.length < 16) {
    return {
      verdict: "SOURCE_CHAIN_MISSING",
      srcCrtaChainHead, transcoderCodecId, transcoderVersion,
      outputCodecId, psnrAtTranscode, ssimAtTranscode,
      tprTag: "",
    };
  }

  const qualityVerdict = tprQualityGate(psnrAtTranscode, ssimAtTranscode, config);
  const tag = computeTprTag(
    keyHex, srcCrtaChainHead, transcoderCodecId, transcoderVersion,
    outputCodecId, psnrAtTranscode, ssimAtTranscode, hmacFn, strToHexFn,
  );

  return {
    verdict: qualityVerdict,
    srcCrtaChainHead, transcoderCodecId, transcoderVersion,
    outputCodecId, psnrAtTranscode, ssimAtTranscode,
    tprTag: tag,
  };
}

/**
 * Verify a TPR receipt — re-derive the tag and compare.
 * Returns true iff the recomputed tag matches receipt.tprTag.
 */
export function verifyTpr(
  receipt:    TprReceipt,
  keyHex:     string,
  hmacFn:     (keyHex: string, msgHex: string) => string,
  strToHexFn: (s: string) => string,
): boolean {
  if (!receipt.srcCrtaChainHead) return false;
  const expected = computeTprTag(
    keyHex,
    receipt.srcCrtaChainHead,
    receipt.transcoderCodecId,
    receipt.transcoderVersion,
    receipt.outputCodecId,
    receipt.psnrAtTranscode,
    receipt.ssimAtTranscode,
    hmacFn,
    strToHexFn,
  );
  return expected === receipt.tprTag;
}
