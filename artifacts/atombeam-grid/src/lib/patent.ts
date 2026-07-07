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
