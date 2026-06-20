// ─────────────────────────────────────────────────────────────────────────────
//  Patent marker status — single source of truth for this artifact.
//
//  "Patent Pending" is a LEGAL status. Under 35 U.S.C. § 292 (false marking) it
//  may only be displayed AFTER a patent application (provisional or non-
//  provisional) has actually been filed with the USPTO. Until then the honest
//  marker is "Patent application in preparation".
//
//  To flip to "Patent Pending": set stage to "pending" and fill appNumber/
//  filingDate — but ONLY after /patent-filing/STATUS.md shows the relevant
//  invention as `filed` with a real application number.
// ─────────────────────────────────────────────────────────────────────────────

export type PatentStage = "preparing" | "pending" | "granted";

export interface PatentStatus {
  stage: PatentStage;
  /** USPTO application number, once filed (stage="pending"). */
  appNumber?: string;
  /** Filing date ISO string, once filed. */
  filingDate?: string;
  /** Granted patent number (stage="granted"). */
  patentNumber?: string;
}

/** Invention #04 — Replay-identity + grounded-verdict verification method. */
export const PATENT_04: PatentStatus = { stage: "preparing" };

/** Invention #07 — Legal Citation Round-Trip Attestation (LCRA). */
export const PATENT_07: PatentStatus = { stage: "preparing" };

/** Invention #08 — Platt Calibration Formal Bounds for Legal AI Confidence. */
export const PATENT_08: PatentStatus = { stage: "preparing" };

/** Invention #09 — Domain-Agnostic Formally Verified AI Confidence Certification (parent lemma + DARPA-rigor protocol). */
export const PATENT_09: PatentStatus = { stage: "preparing" };

/** Default: covers all three legal-platform inventions. */
export const PATENT_STATUS: PatentStatus = PATENT_04;

export function patentLabel(s: PatentStatus = PATENT_STATUS): string {
  switch (s.stage) {
    case "granted":
      return s.patentNumber ? `U.S. Patent No. ${s.patentNumber}` : "Patented";
    case "pending":
      return s.appNumber
        ? `Patent Pending — U.S. App. No. ${s.appNumber}`
        : "Patent Pending";
    case "preparing":
    default:
      return "Patent application in preparation";
  }
}
