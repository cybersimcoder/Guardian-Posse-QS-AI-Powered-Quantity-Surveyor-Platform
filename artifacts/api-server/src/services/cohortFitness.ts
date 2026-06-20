// ─────────────────────────────────────────────────────────────────────────────
//  Truth Sequence — Cohort Fitness Formula (Invention #10)
//
//  Implements the cohort fitness score Ω for a recruiter sequence:
//
//    Ω = (1/N) · Σᵢ₌₁..N ( Φ_W · R · Ψ_B · δ_A )ᵢ
//
//  Where for each ledger entry i (a sent message to a candidate):
//    Φ_W  — worthy-evidence weight ∈ [0,1]
//           BEM Cell C (Capacity = accomplishments, not titles) fraction
//           of the sequence's weighted BEM configuration.
//           Gilbert axiom: "Worthy Performance = accomplishments / behavior cost."
//    R    — recency factor, exp decay with t½ = 12 months ∈ (0,1]
//           Recent outreach counts more; campaigns age out gracefully.
//    Ψ_B  — behavior-cost reciprocal = 1/Bᵢ (units: 1/credit)
//           Bᵢ is the credit cost of the contact reveal. Currently 1 per
//           contact (Apollo/Hunter pricing). Future: vary by enrichment tier.
//    δ_A  — accomplishment indicator: 1.0 if the contact replied, 0.0 otherwise.
//           Only non-zero when Bᵢ > 0 (per formula definition).
//    N    — total ledger entry count (number of sent+replied messages)
//
//  Larger Ω → the cohort generates more accomplishment per unit behavior cost.
//
//  UPGRADE PATH — per-candidate Φ_W:
//    Currently Φ_W is constant across all entries in a sequence because we store
//    only the aggregate `candidate_score` on recruiter_messages, not a per-cell
//    BEM breakdown. To enable per-candidate Φ_W, add a `bem_capacity_fraction`
//    column to recruiter_messages (written at score time from scoreCandidateBEM's
//    perCellWeighted.C / total) and pass it as `capacityFraction` on LedgerEntry.
//
//  Math vocabulary shared with Sovereign144 (plattCalibration.ts): the recency
//  decay function R uses the same half-life parameterisation used for temporal
//  discounting in the Platt-fitted P(reply) model (Invention #08).
//
//  Pure module: no DB, no I/O, fully deterministic. Easy to test and audit.
// ─────────────────────────────────────────────────────────────────────────────

import { DEFAULT_BEM_CELL_WEIGHTS, type BemCell, BEM_CELLS } from "./bem.js";

// ── Constants ─────────────────────────────────────────────────────────────────

/** Half-life of the recency decay in months. */
export const HALF_LIFE_MONTHS = 12;

/** Average days per month (Gregorian). */
const MS_PER_MONTH = 1000 * 60 * 60 * 24 * 30.4375;

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * A single entry in the recruiter's outreach ledger — one sent message.
 */
export interface LedgerEntry {
  /** When the message was sent (sentAt from recruiter_messages). */
  sentAt: Date;
  /** True iff the contact replied (status='replied'). */
  replied: boolean;
  /**
   * Credits charged for this contact reveal. Defaults to 1 if not provided.
   * Set to 0 for messages with no reveal cost (e.g. manually imported contacts).
   * When creditCost=0, δ_A=0 per formula (Bᵢ > 0 condition).
   */
  creditCost?: number;
  /**
   * Optional per-candidate BEM Cell C fraction ∈ [0,1].
   * When present, overrides the sequence-level Φ_W for this entry.
   * Used for the per-candidate Φ_W upgrade (see module header).
   */
  capacityFraction?: number;
}

/** BEM configuration exported from the sequence row. */
export interface SequenceBemConfig {
  /** Operator-tunable per-cell weights from bemCellWeightsJson. */
  cellWeights?: Record<string, number>;
}

/** Per-entry contribution, for transparent audit trail in the API response. */
export interface ContributionEntry {
  sentAt: string;
  replied: boolean;
  /** Recency factor R for this entry, rounded to 4 dp. */
  r: number;
  /** Φ_W used for this entry (sequence-level or per-candidate if available). */
  phi_w: number;
  /** Ψ_B = 1/creditCost for this entry. */
  psi_b: number;
  /** δ_A for this entry: 1.0 if replied and Bᵢ > 0, else 0.0. */
  delta_a: number;
  /** Product Φ_W · R · Ψ_B · δ_A. */
  contribution: number;
}

/** Full Ω result returned to the API layer. */
export interface CohortFitnessResult {
  /** Ω — cohort fitness score. Dimensionless. Higher is better. */
  omega: number;
  /** N — total ledger entries (sent messages). */
  n: number;
  /** Count of replied entries. */
  replied: number;
  /**
   * Φ_W — sequence-level worthy-evidence weight ∈ [0,1].
   * BEM Cell C weight fraction of the operator-configured cell weights.
   */
  phi_w_sequence: number;
  /**
   * Mean recency factor R across replied entries.
   * Null when no replies. Closer to 1 = replies are recent.
   */
  r_mean_replied: number | null;
  /** Default behavior-cost reciprocal Ψ_B = 1/creditCost (1.0 when creditCost=1). */
  psi_b_default: number;
  /** Per-entry contributions, sorted by sentAt ascending. For audit/transparency. */
  contributions: ContributionEntry[];
  /** Human-readable summary for the UI. */
  interpretation: string;
  /** ISO timestamp of the computation. */
  computedAt: string;
}

// ── Core functions ─────────────────────────────────────────────────────────────

/**
 * Recency decay factor:
 *   R = exp( −ln(2) · monthsSince / t½ )
 *
 * Returns 1.0 for a message sent right now, 0.5 for 12 months ago,
 * 0.25 for 24 months ago. Always ∈ (0, 1].
 */
export function recencyFactor(sentAt: Date, now: Date = new Date()): number {
  const monthsSince = (now.getTime() - sentAt.getTime()) / MS_PER_MONTH;
  // clamp negative (future sentAt → treat as now)
  const months = Math.max(0, monthsSince);
  return Math.exp(-Math.LN2 * months / HALF_LIFE_MONTHS);
}

/**
 * Φ_W — sequence-level worthy-evidence weight.
 *
 * = Cell C weight / Σ(all cell weights)
 *
 * Uses the operator-configured per-cell weights from bemCellWeightsJson, falling
 * back to the BEM module defaults (C defaults to 1.5 per Gilbert's axiom). The
 * "I" (Environmental Information) cell defaults to 0 — it is intentionally non-
 * inferable from an external profile, so it carries no budget in the denominator
 * either.
 *
 * Returns 1 when no cell data is available (no-penalty fallback).
 */
export function computePhiW(cellWeights?: Record<string, number>): number {
  let cWeight = 0;
  let totalWeight = 0;
  for (const cell of BEM_CELLS as readonly BemCell[]) {
    const w = typeof cellWeights?.[cell] === "number"
      ? (cellWeights[cell] as number)
      : DEFAULT_BEM_CELL_WEIGHTS[cell];
    totalWeight += w;
    if (cell === "C") cWeight = w;
  }
  if (totalWeight <= 0) return 1;
  return Math.min(1, cWeight / totalWeight);
}

/**
 * Truth Sequence cohort fitness:
 *   Ω = (1/N) · Σᵢ ( Φ_W · R · Ψ_B · δ_A )ᵢ
 *
 * @param entries  Ledger entries for the sequence (sent messages).
 * @param seqBem   Sequence BEM configuration (operator cell weights).
 * @param now      Reference timestamp for recency. Defaults to Date.now().
 */
export function computeCohortFitness(
  entries: LedgerEntry[],
  seqBem: SequenceBemConfig,
  now: Date = new Date(),
): CohortFitnessResult {
  const N = entries.length;
  const phi_w_sequence = computePhiW(seqBem.cellWeights);
  const computedAt = now.toISOString();

  const contributions: ContributionEntry[] = [];
  let sumOmega = 0;
  let repliedCount = 0;
  let rSumReplied = 0;

  for (const e of entries) {
    const r = recencyFactor(e.sentAt, now);
    const creditCost = typeof e.creditCost === "number" ? e.creditCost : 1;
    // δ_A = 0 when Bᵢ = 0 (no behavior cost means no accomplishment counted).
    const psi_b = creditCost > 0 ? 1 / creditCost : 0;
    const delta_a = e.replied && creditCost > 0 ? 1.0 : 0.0;
    // Per-candidate Φ_W if supplied, else sequence-level constant.
    const phi_w_entry = typeof e.capacityFraction === "number"
      ? Math.min(1, Math.max(0, e.capacityFraction))
      : phi_w_sequence;
    const contribution = phi_w_entry * r * psi_b * delta_a;
    sumOmega += contribution;
    if (e.replied && creditCost > 0) {
      repliedCount++;
      rSumReplied += r;
    }
    contributions.push({
      sentAt: e.sentAt.toISOString(),
      replied: e.replied,
      r: Math.round(r * 10000) / 10000,
      phi_w: Math.round(phi_w_entry * 10000) / 10000,
      psi_b: Math.round(psi_b * 10000) / 10000,
      delta_a,
      contribution: Math.round(contribution * 100000) / 100000,
    });
  }

  const omega = N > 0 ? sumOmega / N : 0;
  const r_mean_replied = repliedCount > 0
    ? Math.round((rSumReplied / repliedCount) * 10000) / 10000
    : null;

  let interpretation: string;
  if (N === 0) {
    interpretation = "No outreach yet — Ω undefined.";
  } else if (repliedCount === 0) {
    interpretation = `No replies yet across ${N} contacts. Ω = 0.`;
  } else {
    const pct = (repliedCount / N * 100).toFixed(1);
    interpretation =
      `${repliedCount}/${N} contacts replied (${pct}%). ` +
      `Evidence-weighted reply velocity Ω = ${omega.toFixed(5)}. ` +
      `Φ_W = ${phi_w_sequence.toFixed(3)} (accomplishment signal fraction).`;
  }

  return {
    omega: Math.round(omega * 100000) / 100000,
    n: N,
    replied: repliedCount,
    phi_w_sequence: Math.round(phi_w_sequence * 10000) / 10000,
    r_mean_replied,
    psi_b_default: 1.0,
    contributions,
    interpretation,
    computedAt,
  };
}
