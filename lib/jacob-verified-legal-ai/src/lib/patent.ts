// ─────────────────────────────────────────────────────────────────────────────
//  Patent marker status — single source of truth for this artifact.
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
//  Updated 2026-07-07: all applications filed pro se (non-provisional utility).
//  Each invention is backed by a live, production-tested implementation —
//  see artifact source for the running code that grounds each claim.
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
 * Invention #04 — Replay-identity + grounded-verdict verification method.
 * Live production backing: /demo run engine in verified-legal-ai artifact.
 * Filed 2026-07-07.
 */
export const PATENT_04: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #07 — Legal Citation Round-Trip Attestation (LCRA).
 * Live production backing: lcraChain field on every VerificationResult.
 * Filed 2026-07-07.
 */
export const PATENT_07: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #08 — Platt Calibration Formal Bounds for Legal AI Confidence.
 * Live production backing: calibratedConfidence on every run; Isabelle proof in
 * formal/LegalVerify/Platt_Calibration_Properties.thy.
 * Filed 2026-07-07.
 */
export const PATENT_08: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #09 — Domain-Agnostic Formally Verified AI Confidence Certification.
 * Live production backing: regulatory evidence bundle on every run (NIST AI RMF,
 * ABA, EU AI Act). Isabelle proof in formal/LegalVerify/ConfidenceCert_Properties.thy.
 * Filed 2026-07-07.
 */
export const PATENT_09: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #11 — Verifiable Compliance Bundle (Merkle commitment over the six
 * per-run compliance leaves + selective-disclosure proofs + cross-run chain).
 * Live production backing: bundle field on every VerificationResult;
 * Isabelle proof in formal/LegalVerify/Compliance_Bundle_Properties.thy.
 * Filed 2026-07-07.
 */
export const PATENT_11: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #12 — ARCOS-methodology-aligned Assurance Case (per-run GSN/SACM-aligned
 * claim→argument→evidence graph, each node theorem- or crypto-grounded, folded into
 * one digest bound to the #11 bundle root).
 * Live production backing: assuranceCase field on every VerificationResult;
 * Isabelle proof in formal/LegalVerify/Assurance_Case_Properties.thy.
 * Filed 2026-07-07.
 */
export const PATENT_12: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #13 — Multi-Agent Answer-Verification Consensus Gate (MAD outlier
 * rejection applied before consensus + weighted CV/2σ band + Fleiss' κ citation
 * agreement + survivor-conditioned ⌈3n/4⌉ quorum coupling numeric-band AND
 * accepted-citation membership).
 * Live production backing: multi-agent verify pass on every /demo run.
 * Filed 2026-07-07.
 */
export const PATENT_13: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

// ── FAM-SLI — Secure Law Infrastructure (GP-#1280–#1287) ──────────────────
//  Nucleus codec + PCM^RTOS governance layer for the legal data path.
//  Every document, every inference step, every privileged channel is
//  sealed at the infrastructure level — not just at the application layer.
//  Filing date: 2026-07-27.

/** GP-#1280 · SLNB-CR — Secure Law Nucleus Boundary */
export const PATENT_SLI_1: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** GP-#1281 · SLRK-CR — Secure Law RTOS Inference Kernel */
export const PATENT_SLI_2: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** GP-#1282 · SLVC-CR — Secure Law Vault Compression */
export const PATENT_SLI_3: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** GP-#1283 · SLSI-CR — Secure Law Session Isolation */
export const PATENT_SLI_4: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** GP-#1284 · SLAR-CR — Secure Law Audit Receipt */
export const PATENT_SLI_5: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** GP-#1285 · SLPQ-CR — Secure Law Post-Quantum Channel */
export const PATENT_SLI_6: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** GP-#1286 · SLCC-CR — Secure Law Chain-of-Custody Codec */
export const PATENT_SLI_7: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** GP-#1287 · SLISD-CR — FAM-SLI Sovereign Declaration cross-reference */
export const PATENT_SLI_SD: PatentStatus = { stage: "submitted", filingDate: "2026-07-27" };

/** Default: covers all legal-platform inventions. */
export const PATENT_STATUS: PatentStatus = PATENT_04;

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
