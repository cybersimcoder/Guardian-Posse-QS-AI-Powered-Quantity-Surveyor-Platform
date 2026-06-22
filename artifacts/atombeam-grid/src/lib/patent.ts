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

/** Covers CRTA (Codeword Round-Trip Attestation) + the VeriGate edge
 *  attestation system. See /patent-filing/inventions/01 and /02.
 *  Filed June 22, 2026. */
export const PATENT_STATUS: PatentStatus = { stage: "pending", filingDate: "2026-06-22" };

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
