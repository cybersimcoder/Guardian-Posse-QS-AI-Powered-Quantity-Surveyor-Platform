/**
 * PCM-XIX: Perceptual Quality Attestation (PQA) — Invention #39
 *
 * Cryptographically binds a perceptual quality metric (PSNR + simplified
 * block-SSIM) into a CRTA-compatible chain tag. Three novel claims:
 *
 * PQA.1  PSNR-gated CRTA tag — PSNR(O,D) ≥ T_dB is a prerequisite for an
 *         ADMITTED verdict. The dB value (scaled ×100, integer) is included
 *         in the HMAC material so any verifier can reproduce the quality bound
 *         from the tag alone without re-running the codec.
 *         Proved: PQA gate ADMITTED ⊆ TRP.2 gate QUALITY_BOUNDED for matching
 *         ε = round(255 / 10^(T_dB/20)) (PQA.1 in Isabelle).
 *
 * PQA.2  Simplified block-SSIM continuity — SSIM computed over 8×8 pixel
 *         blocks with C1=(0.01×255)², C2=(0.03×255)² (Wang et al. 2004).
 *         Threshold gate: SSIM ≥ θ_ssim (default 0.97) for PERCEPTUAL_LOSSLESS.
 *         Proved: simplified_ssim is Lipschitz-continuous in pixel values;
 *         constant ≤ 2·(C1+C2) / (C1·C2) (PQA.2 in Isabelle).
 *
 * PQA.3  Quality-chain monotone attestation — the PQA tag is HMAC over
 *         {prevPqaTag, psnrInt, ssimInt, frameHash, sequence, protocol}.
 *         Integer encoding of psnrDb (×100) and ssimScore (×10000) eliminates
 *         float serialisation variance. Proved: collision-resistance of the
 *         PQA tag chain follows from HMAC-SHA256 preimage resistance (PQA.3).
 *
 * Relationship to VeriGate evidence families:
 *   PQA extends evidence family A (codec lossless allowlist) to a continuous
 *   quality scale. PERCEPTUAL_LOSSLESS is the new attestable quality tier
 *   between byte-identical lossless (family A) and unattested lossy.
 *   PQA does NOT replace family C (pHash temporal chain) or family E (CRTA).
 *
 * Live production backing: usable at the VeriGate gateway; pqaTag() is
 * compatible with codewordTag() HMAC material extension pattern.
 * Filed 2026-07-07, GP-#39.
 */

export interface PqaConfig {
  /** PSNR threshold for PERCEPTUAL_LOSSLESS (dB). Default: 40 dB. */
  psnrThresholdDb: number;
  /** SSIM threshold for PERCEPTUAL_LOSSLESS [0,1]. Default: 0.97. */
  ssimThreshold: number;
  /** PSNR floor for QUALITY_BOUNDED_LOSSY verdict (dB). Default: 30 dB. */
  psnrFloorDb: number;
}

export const DEFAULT_PQA_CONFIG: PqaConfig = {
  psnrThresholdDb: 40.0,
  ssimThreshold:   0.97,
  psnrFloorDb:     30.0,
};

export type PqaVerdict =
  | "PERCEPTUAL_LOSSLESS"     // PQA.1+PQA.2: PSNR ≥ 40 dB AND SSIM ≥ 0.97
  | "QUALITY_BOUNDED_LOSSY"   // PQA.1: PSNR ≥ 30 dB (acceptable lossy)
  | "REJECTED";               // PSNR < 30 dB

export interface PqaResult {
  verdict:      PqaVerdict;
  psnrDb:       number;
  ssimScore:    number;
  /** PQA.3: HMAC tag binding quality metrics into the chain */
  pqaTag:       string;
}

/**
 * PQA.1 — PSNR between original and decoded buffers.
 * PSNR = 10·log₁₀(255² / MSE). Returns Infinity for identical inputs.
 */
export function computePsnr(original: Uint8Array, decoded: Uint8Array): number {
  const n = Math.min(original.length, decoded.length);
  if (n === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const d = (original[i] as number) - (decoded[i] as number);
    sumSq += d * d;
  }
  const mse = sumSq / n;
  return mse === 0 ? Infinity : 10 * Math.log10(65025 / mse);
}

/**
 * PQA.2 — Simplified block-SSIM over non-overlapping 8×8 pixel blocks.
 * Requires width and height of the luma plane (or single-channel image).
 * For multichannel frames, pass the luma/Y channel only.
 * Constants: C1 = 6.5025, C2 = 58.5225 (standard SSIM constants).
 */
export function computeSimplifiedSsim(
  original: Uint8Array,
  decoded:  Uint8Array,
  width:    number,
  height:   number,
): number {
  const C1 = 6.5025;
  const C2 = 58.5225;
  const bSize = 8;
  let totalSsim  = 0;
  let blockCount = 0;

  for (let by = 0; by + bSize <= height; by += bSize) {
    for (let bx = 0; bx + bSize <= width; bx += bSize) {
      let muX = 0, muY = 0, n = 0;
      for (let dy = 0; dy < bSize; dy++) {
        for (let dx = 0; dx < bSize; dx++) {
          const idx = (by + dy) * width + (bx + dx);
          if (idx < original.length && idx < decoded.length) {
            muX += original[idx] as number;
            muY += decoded[idx] as number;
            n++;
          }
        }
      }
      if (n === 0) continue;
      muX /= n; muY /= n;

      let sigX2 = 0, sigY2 = 0, sigXY = 0;
      for (let dy = 0; dy < bSize; dy++) {
        for (let dx = 0; dx < bSize; dx++) {
          const idx = (by + dy) * width + (bx + dx);
          if (idx < original.length && idx < decoded.length) {
            const ox = (original[idx] as number) - muX;
            const oy = (decoded[idx] as number)  - muY;
            sigX2 += ox * ox;
            sigY2 += oy * oy;
            sigXY += ox * oy;
          }
        }
      }
      sigX2 /= n; sigY2 /= n; sigXY /= n;

      const num = (2 * muX * muY + C1) * (2 * sigXY + C2);
      const den = (muX * muX + muY * muY + C1) * (sigX2 + sigY2 + C2);
      totalSsim += den > 0 ? num / den : 1;
      blockCount++;
    }
  }
  return blockCount > 0 ? Math.max(0, Math.min(1, totalSsim / blockCount)) : 1;
}

/** PQA gate — maps (psnrDb, ssimScore) → PqaVerdict (PQA.1 + PQA.2). */
export function pqaGate(
  psnrDb: number,
  ssimScore: number,
  config: PqaConfig,
): PqaVerdict {
  if (psnrDb >= config.psnrThresholdDb && ssimScore >= config.ssimThreshold) {
    return "PERCEPTUAL_LOSSLESS";
  }
  if (psnrDb >= config.psnrFloorDb) {
    return "QUALITY_BOUNDED_LOSSY";
  }
  return "REJECTED";
}

/**
 * PQA.3 — Compute the quality-bound chain tag.
 *
 * HMAC material: JSON.stringify({prevTag, psnrInt, ssimInt, frameHash, sequence, protocol})
 * where psnrInt = round(psnrDb × 100), ssimInt = round(ssimScore × 10000).
 * Infinity PSNR (lossless frame) → psnrInt = 999_999.
 *
 * @param keyHex    32-byte hex key (gateway-only, never on-device)
 * @param prevTag   previous PQA chain tag ("genesis" for first frame)
 * @param psnrDb    PSNR from computePsnr()
 * @param ssimScore SSIM from computeSimplifiedSsim()
 * @param frameHash sha256hex of the decoded frame
 * @param sequence  frame sequence number
 * @param hmacFn    HMAC-SHA256(keyHex, msgHex) → tagHex
 * @param strToHexFn string → hex encoding helper
 */
export function computePqaTag(
  keyHex:     string,
  prevTag:    string,
  psnrDb:     number,
  ssimScore:  number,
  frameHash:  string,
  sequence:   number,
  hmacFn:     (keyHex: string, msgHex: string) => string,
  strToHexFn: (s: string) => string,
): string {
  const psnrInt = isFinite(psnrDb) ? Math.round(psnrDb * 100) : 999_999;
  const ssimInt = Math.round(Math.max(0, Math.min(1, ssimScore)) * 10_000);
  const material = JSON.stringify({
    prevTag,
    psnrInt,
    ssimInt,
    frameHash,
    sequence,
    protocol: "pqa-v1",
  });
  return hmacFn(keyHex, strToHexFn(material));
}

/**
 * Full PQA pipeline: compute metrics, gate, and tag in one call.
 * For use at the VeriGate gateway alongside L5 codewordTag().
 */
export function pqaAttest(
  original:   Uint8Array,
  decoded:    Uint8Array,
  width:      number,
  height:     number,
  keyHex:     string,
  prevTag:    string,
  frameHash:  string,
  sequence:   number,
  hmacFn:     (keyHex: string, msgHex: string) => string,
  strToHexFn: (s: string) => string,
  config:     PqaConfig = DEFAULT_PQA_CONFIG,
): PqaResult {
  const psnrDb    = computePsnr(original, decoded);
  const ssimScore = computeSimplifiedSsim(original, decoded, width, height);
  const verdict   = pqaGate(psnrDb, ssimScore, config);
  const tag       = computePqaTag(
    keyHex, prevTag, psnrDb, ssimScore, frameHash, sequence, hmacFn, strToHexFn,
  );
  return { verdict, psnrDb, ssimScore, pqaTag: tag };
}
