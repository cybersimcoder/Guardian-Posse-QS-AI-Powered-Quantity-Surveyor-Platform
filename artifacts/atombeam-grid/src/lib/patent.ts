// ─────────────────────────────────────────────────────────────────────────────
//  Patent marker status — single source of truth for the atombeam-grid artifact.
//
//  Stage progression:
//   preparing  → "Patent application in preparation"   (pre-filing)
//   submitted  → "Patent application filed {date}"     (filed; awaiting USPTO receipt)
//   pending    → "Patent Pending"                      (USPTO receipt confirmed)
//   granted    → "U.S. Patent No. …"
//
//  "Patent Pending" may only be displayed AFTER the USPTO issues a filing
//  receipt. Until receipt is in hand, use stage "submitted".
//  See /patent-filing/STATUS.md for the filing record.
//
//  Created 2026-07-07: all VeriGate applications filed pro se on this date.
//  Every invention here is backed by a live, production-tested implementation —
//  the running code in this monorepo grounds every claim.
// ─────────────────────────────────────────────────────────────────────────────

export type PatentStage = "preparing" | "submitted" | "pending" | "granted";

export interface PatentStatus {
  stage: PatentStage;
  /** Filing date ISO string (stage="submitted" or "pending"). */
  filingDate?: string;
  /** USPTO application number, once assigned (stage="pending"). */
  appNumber?: string;
  /** Granted patent number (stage="granted"). */
  patentNumber?: string;
}

/**
 * Invention #01 — Codeword Round-Trip Attestation (CRTA) + chain binding.
 * Live production backing: checkCodewordRoundtrip() in lib/verigate-edge/src/checks.ts;
 * CRTA chain runs on every NeurPac C2 frame and every VeriGate payload.
 * Filed 2026-07-07.
 */
export const PATENT_01: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #02 — VeriGate edge attestation + Trust Score (VTS).
 * Live production backing: verifyPayload() + computeVts() in lib/verigate-edge;
 * VTS combiner running live on every payload in the deployed atombeam-grid demo.
 * Filed 2026-07-07.
 */
export const PATENT_02: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #05 — Outvoting-Prevention Monitor (OPM) — runtime formal property assertion.
 * Live production backing: OPM trust attestation runs on every VeriGate verdict;
 * the no-laundering severity floor in the VTS combiner is the OPM runtime assertion.
 * Filed 2026-07-07.
 */
export const PATENT_05: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #06 — Adversarial-Verifier Duality + VTS Sensitivity Analysis.
 * Live production backing: duality property preserved in the VTS combiner and
 * demonstrated by the forged/injected scenario pair on /verigate demo page.
 * Filed 2026-07-07.
 */
export const PATENT_06: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #28 — Attestation Composition Algebra ("Trust Monoid").
 * Live production backing: ⊕ composition runs on every VeriGate multi-anchor receipt;
 * arithmetic core machine-checked by Z3 SMT (proofs:smt). No-laundering floor
 * enforced at runtime on every verdict.
 * Filed 2026-07-07.
 */
export const PATENT_28: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #34 — Geometric Centroid Quantization (GCQ).
 * Lattice-constrained LBG codebook design for {0,1}^n (G_k^(1) lattice).
 * Bitwise majority centroid minimises total Hamming distance (GCQ.1, proved).
 * Live production backing: gcq() / GcqCodebook in lib/neurpac-pcm.
 * Filed 2026-07-07.
 */
export const PATENT_34: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #35 — Quaternion VQ-VAE on S³.
 * Three novel constructions: geodesic quantisation, Fréchet mean codebook update
 * (dominant eigenvector of scatter matrix), vMF entropy regulariser, Exp-map STE.
 * Live production backing: QVQCodebook in lib/neurpac-pcm; tile centroids trained
 * via frechetMeanQuaternion in GeodesicTileNetwork.
 * Filed 2026-07-07.
 */
export const PATENT_35: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #36 — Automorphism-Preserving Write Rotation (APWR).
 * PCM wear-leveling for geometric k-d tree addressing: exploits the
 * (ℤ/2ℤ)^(D−1) automorphism group to rotate writes toward cool cells.
 * Live production backing: ApwrWearLevelTable in lib/neurpac-pcm;
 * wired into PCM maintenance cycle.
 * Filed 2026-07-07.
 */
export const PATENT_36: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #37 — Rotor CRTA.
 * Extends CRTA (#01) to bind geometric state R_n ∈ G_k^+ (unit quaternion)
 * independently into every HMAC tag link — closes a replay gap specific to
 * humanoid sensorimotor streams where the codec is rotation-invariant at the
 * byte level. Protocol: "rotor-crta-f32le-v1".
 * Live production backing: rotorCrtaTag / rotorCrtaVerify in lib/verigate-contract;
 * wired into NeurPac C2 telemetry.
 * Filed 2026-07-07.
 */
export const PATENT_37: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #38: Temporal Residual PCM (TRP, PCM-XVIII)
 * Extends NeurPac PCM to multimedia video inter-frame residuals. Three claims:
 * KWW-gated scene-cut detection (TRP.1), L∞-bounded lossy residual gate with
 * proved PSNR lower bound (TRP.2), lossless mode zero-residual gate (TRP.3).
 * Live: temporalResidualPcm.ts in lib/neurpac-pcm; wired into VeriGate gateway.
 * Filed 2026-07-07.
 */
export const PATENT_38: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #39: Perceptual Quality Attestation (PQA, PCM-XIX)
 * Cryptographically binds PSNR + simplified block-SSIM into a CRTA chain tag.
 * Extends VeriGate evidence family A from binary lossless/lossy to a continuous
 * quality scale. Three claims: PSNR-gated CRTA tag (PQA.1), simplified SSIM
 * continuity (PQA.2), HMAC quality-chain monotone attestation (PQA.3).
 * Live: perceptualQualityAttestation.ts in lib/neurpac-pcm.
 * Filed 2026-07-07.
 */
export const PATENT_39: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #40: Rate-Quality Attestation (RQA, PCM-XX)
 * Cryptographically binds the compression ratio alongside PSNR quality metrics
 * in the CRTA chain. Closes the gap that AtomBeam's "4× compaction" claim is
 * currently unattested — the VeriGate envelope carries decodedBytes but not
 * compressedBytes. Three claims: ratio commitment (RQA.1), rate-distortion
 * ordering antitone proof (RQA.2), joint rate-quality chain tag (RQA.3).
 * Evidence family G — rate-quality commitment.
 * Live: rateQualityAttestation.ts in lib/neurpac-pcm.
 * Filed 2026-07-07.
 */
export const PATENT_40: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #41: GOP Boundary Commitment (GBC, PCM-XXI)
 * Enriches the VeriGate L4 GOP Merkle tree by making the I-frame's raw SHA-256
 * the mandatory first leaf (index 0). The current Merkle tree hashes only
 * compressed chunks — a splice attack at a GOP boundary is undetectable.
 * Three claims: I-frame commitment (GBC.1), GOP sequence strict monotonicity
 * (GBC.2), enriched Merkle root implies GBC.1 (GBC.3).
 * Live: gopBoundaryCommitment.ts in lib/neurpac-pcm.
 * Filed 2026-07-07.
 */
export const PATENT_41: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #42: Transcoding Provenance Receipt (TPR, PCM-XXII)
 * Creates chain-of-custody through codec format conversion (H.264→AV1, etc.).
 * Transcoding currently invalidates all five VeriGate evidence families.
 * Three claims: source chain binding (TPR.1), quality preservation bound
 * (TPR.2 — equivalent to PQA.1 at matching threshold), transcoder identity
 * binding (TPR.3). Evidence family H — transcoding provenance.
 * Live: transcodingProvenanceReceipt.ts in lib/neurpac-pcm.
 * Filed 2026-07-07.
 */
export const PATENT_42: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #43: Cross-Stream Temporal Binding (CSTB, PCM-XXIII)
 * Binds multiple concurrent stream CRTA chain heads with a cryptographic sync
 * receipt and a proved temporal jitter bound. For multi-sensor fusion (nuclear
 * facility, UAV multi-feed), proves streams were captured within a bounded
 * time window. Three claims: sync Merkle commitment (CSTB.1), jitter bound
 * monotone-increasing in stream count (CSTB.2), master chain inheritance (CSTB.3).
 * Evidence family I — cross-stream temporal binding.
 * Live: crossStreamTemporalBinding.ts in lib/neurpac-pcm.
 * Filed 2026-07-07.
 */
export const PATENT_43: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/** Default: covers the core VeriGate attestation claim. */
export const PATENT_STATUS: PatentStatus = PATENT_01;

export function patentLabel(s: PatentStatus = PATENT_STATUS): string {
  switch (s.stage) {
    case "granted":
      return s.patentNumber ? `U.S. Patent No. ${s.patentNumber}` : "Patented";
    case "pending":
      return s.appNumber
        ? `Patent Pending — U.S. App. No. ${s.appNumber}`
        : "Patent Pending";
    case "submitted":
      return s.filingDate
        ? `Patent application filed ${s.filingDate}`
        : "Patent application filed";
    case "preparing":
    default:
      return "Patent application in preparation";
  }
}
