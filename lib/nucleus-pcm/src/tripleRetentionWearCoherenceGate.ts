/**
 * Triple Retention-Wear Coherence Gate (TRWCG) — Invention #50, PCM-XXVII
 *
 * Generalizes the Wear-Rotation Coherence Gate (WRCG, #44) from a
 * two-primitive check to a three-primitive check by adding PCM-II Phase
 * Coherence's KWW retention decay as a second, independent veto condition.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP WRCG DOES NOT CLOSE
 *
 * WRCG (#44) vetoes an APWR (#36) swap when the write-heavier slot of the
 * pair is WearOracle (PCM-I) "clone"-flagged (physical wear past θ_high).
 * A swap can pass WRCG cleanly — the heavier slot is not worn — and still
 * be unsafe for an orthogonal reason WRCG has no visibility into: PCM-II
 * Phase Coherence tracks each slot's own KWW retention-decay state via
 * `forgetGateValue` (f_t element of (0, 1]); a slot whose forget gate has
 * decayed below a calibrated retention floor is nearing the point where its
 * currently-held data will be forgotten before its next scheduled refresh.
 * Approving a swap that routes MORE write mass onto a slot in that state
 * compounds a retention risk neither APWR nor WearOracle nor WRCG itself
 * reasons about.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * TRWCG FIX (three-way extension, strict generalization of WRCG):
 *
 *   gate(pair) = VETO   if heavier is worn (WearOracle "clone")
 *              = VETO   if heavier's forgetGateValue < retentionFloor
 *              = ALLOW  otherwise
 *
 * TRWCG does not modify apwr.ts, WearOracle, PhaseCoherence, or wrcg.ts — it
 * is a second pure post-filter, structurally identical to WRCG's own
 * non-invasive composition pattern, that additionally consumes each slot's
 * PhaseCoherenceState.forgetGateValue.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES (formal/LeapB/TripleRetentionWearCoherenceGate_Properties.thy):
 *
 *   TRWCG.1 (Retention veto soundness): if the heavier slot's retention
 *     state is below the floor, the gate's decision is VETO, independent of
 *     its wear classification.
 *
 *   TRWCG.2 (WRCG subsumption): whenever the heavier slot's retention is at
 *     or above the floor, TRWCG's decision is IDENTICAL to WRCG's decision
 *     on the same pair and worn set — TRWCG strictly generalizes WRCG; it
 *     changes no outcome on swaps WRCG already classified as safe from a
 *     retention standpoint.
 *
 *   TRWCG.3 (Three-way non-interference): the gate allows a pair if and
 *     only if the heavier slot is neither worn NOR below the retention
 *     floor — the two veto conditions are jointly exhaustive and the
 *     ALLOW branch requires both to be false.
 *
 * SCOPE (honest): this composes three existing, independently proved PCM
 * primitives (PCM-I WearOracle, PCM-II Phase Coherence, APWR #36); it does
 * not claim new hardware access or on-target execution. "Below the
 * retention floor" is a caller-supplied threshold on
 * PhaseCoherenceState.forgetGateValue — no new retention model is
 * introduced. This module is browser-safe (no cryptography, no node:crypto).
 */

export type TrwcgDecision = "allow" | "veto_worn" | "veto_retention";

export interface TrwcgInput {
  heavierIndex: number;
  lighterIndex: number;
  /** True iff heavierIndex carries WearOracle's "clone" (over-θ_high) classification. */
  heavierIsWorn: boolean;
  /** PhaseCoherenceState.forgetGateValue for the heavier slot, in (0, 1]. */
  heavierForgetGateValue: number;
  /** Calibrated retention floor below which a slot is considered retention-unsafe. */
  retentionFloor: number;
}

export interface TrwcgResult {
  decision: TrwcgDecision;
  reason: string;
}

/**
 * TRWCG.1/.2/.3 — gate one swap pair against wear AND retention state.
 *
 * Wear is checked first (matching WRCG's own rule verbatim, so TRWCG.2's
 * subsumption holds by construction: when retention is safe, this reduces
 * exactly to WRCG's `heavierIsWorn` branch).
 */
export function trwcgGate(input: TrwcgInput): TrwcgResult {
  if (input.retentionFloor <= 0 || input.retentionFloor > 1) {
    throw new Error(`trwcgGate: retentionFloor must be in (0, 1], got ${input.retentionFloor}`);
  }
  if (input.heavierForgetGateValue <= 0 || input.heavierForgetGateValue > 1) {
    throw new Error(
      `trwcgGate: heavierForgetGateValue must be in (0, 1], got ${input.heavierForgetGateValue}`,
    );
  }

  if (input.heavierIsWorn) {
    return {
      decision: "veto_worn",
      reason: `slot ${input.heavierIndex} is WearOracle-"clone"-flagged (physical wear past theta_high)`,
    };
  }
  if (input.heavierForgetGateValue < input.retentionFloor) {
    return {
      decision: "veto_retention",
      reason:
        `slot ${input.heavierIndex} forgetGateValue=${input.heavierForgetGateValue} is below the ` +
        `retention floor ${input.retentionFloor}; data is nearing KWW decay before its next refresh`,
    };
  }
  return { decision: "allow", reason: "heavier slot is neither worn nor below the retention floor" };
}
