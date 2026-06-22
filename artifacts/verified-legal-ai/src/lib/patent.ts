// ─────────────────────────────────────────────────────────────────────────────
//  Patent marker status — single source of truth for this artifact.
//
//  All 10 Guardian Posse patent applications were filed with the USPTO on
//  June 22, 2026. "Patent Pending" status is now lawful for all inventions.
//  See /patent-filing/STATUS.md for the full filing record.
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
export const PATENT_04: PatentStatus = { stage: "pending", filingDate: "2026-06-22" };

/** Invention #07 — Legal Citation Round-Trip Attestation (LCRA). */
export const PATENT_07: PatentStatus = { stage: "pending", filingDate: "2026-06-22" };

/** Invention #08 — Platt Calibration Formal Bounds for Legal AI Confidence. */
export const PATENT_08: PatentStatus = { stage: "pending", filingDate: "2026-06-22" };

/** Invention #09 — Domain-Agnostic Formally Verified AI Confidence Certification (parent lemma + DARPA-rigor protocol). */
export const PATENT_09: PatentStatus = { stage: "pending", filingDate: "2026-06-22" };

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
