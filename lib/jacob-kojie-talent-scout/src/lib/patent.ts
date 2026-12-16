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
//  Updated 2026-07-07: application filed pro se (non-provisional utility).
//  Backed by live production Talent Scout platform — running BEM-calibrated
//  scoring on every candidate match in the deployed product.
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
 * Invention #03 — Talent Scout BEM-calibrated matching.
 * Live production backing: scoutScoring.ts BEM rubric running on every
 * candidate evaluation in the deployed Talent Scout platform.
 * Filed 2026-07-07.
 */
export const PATENT_03: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/**
 * Invention #27 — Input-bound, protocol-versioned cryptographic receipts
 * for AI-assisted records.
 * Live production backing: receipt envelope on every Talent Scout AI action;
 * SHA-256 input-hash binding with S144 protocol-version token.
 * Filed 2026-07-07.
 */
export const PATENT_27: PatentStatus = { stage: "submitted", filingDate: "2026-07-07" };

/** Default: covers primary Talent Scout invention (#03). */
export const PATENT_STATUS: PatentStatus = PATENT_03;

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
