// ─────────────────────────────────────────────────────────────────────────────
//  Patent marker status — single source of truth for this artifact.
//
//  Stage progression:
//   preparing  → "Patent application in preparation"   (pre-filing)
//   submitted  → "Patent application filed"            (filed; awaiting USPTO receipt)
//   pending    → "Patent Pending"                      (USPTO receipt confirmed)
//   granted    → "U.S. Patent No. …"
//
//  "Patent Pending" may only be displayed AFTER the USPTO issues a filing
//  receipt. Until receipt is in hand, use stage "submitted".
//  See /patent-filing/STATUS.md for the filing record.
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

/** Invention #04 — Replay-identity + grounded-verdict verification method. */
export const PATENT_04: PatentStatus = { stage: "submitted", filingDate: "2026-06-22" };

/** Invention #07 — Legal Citation Round-Trip Attestation (LCRA). */
export const PATENT_07: PatentStatus = { stage: "submitted", filingDate: "2026-06-22" };

/** Invention #08 — Platt Calibration Formal Bounds for Legal AI Confidence. */
export const PATENT_08: PatentStatus = { stage: "submitted", filingDate: "2026-06-22" };

/** Invention #09 — Domain-Agnostic Formally Verified AI Confidence Certification. */
export const PATENT_09: PatentStatus = { stage: "submitted", filingDate: "2026-06-22" };

/**
 * Invention #11 — Verifiable Compliance Bundle (Merkle commitment over the six
 * per-run compliance leaves + selective-disclosure proofs + cross-run chain).
 * Pre-filing: the application is still being prepared, NOT yet submitted.
 */
export const PATENT_11: PatentStatus = { stage: "preparing" };

/**
 * Invention #12 — ARCOS-methodology-aligned Assurance Case (per-run GSN/SACM-aligned
 * claim→argument→evidence graph, each node theorem- or crypto-grounded, folded into one
 * digest bound to the #11 bundle root).
 * Pre-filing: the application is still being prepared, NOT yet submitted.
 */
export const PATENT_12: PatentStatus = { stage: "preparing" };

/**
 * Invention #13 — Multi-Agent Answer-Verification Consensus Gate (MAD outlier
 * rejection applied before consensus + weighted CV/2σ band + Fleiss' κ citation
 * agreement + survivor-conditioned ⌈3n/4⌉ quorum coupling numeric-band AND
 * accepted-citation membership).
 * Pre-filing: the application is still being prepared, NOT yet submitted.
 */
export const PATENT_13: PatentStatus = { stage: "preparing" };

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
