/**
 * Wear-Rotation Coherence Gate (WRCG) — Invention #44, PCM-XXIV
 *
 * Closes an un-composed coordination gap between two EXISTING, independently
 * proved PCM innovations:
 *   - PCM-I  WearOracle (wearOracle.ts / innovations.ts) reads PHYSICAL cell
 *     wear from the card's own resistance-drift telemetry and classifies each
 *     codebook slot "keep" / "retrain" / "clone" against θ_low / θ_high.
 *   - APWR (#36, apwr.ts) schedules automorphism-preserving swaps that move
 *     codebook CONTENT between two structurally paired slots to relieve a
 *     LOGICAL write-count imbalance between subtrees.
 *
 * Neither module is aware of the other's signal. APWR treats the two slots in
 * a swap pair as physically interchangeable: it will happily route the
 * heavier subtree's write-mass onto whichever slot the automorphism assigns,
 * even if WearOracle has already flagged that exact slot "clone" (physical
 * wear past θ_high — the slot is near end of safe life and due for physical
 * retraining, not additional traffic). WearOracle, in turn, has no visibility
 * into APWR's rotation schedule and cannot veto a swap on its own.
 *
 * WRCG is a pure post-filter that consumes BOTH signals and decides, per
 * scheduled swap, whether it is safe to apply:
 *
 *   Let a swap pair be {a, b}, with "heavier" = whichever slot APWR's own
 *   epoch computation identified as belonging to the higher-write subtree
 *   (ApwrSwapEvent already records leftSubtreeWrites / rightSubtreeWrites).
 *
 *   RULE  — a swap is VETOED iff the heavier slot of the pair is currently
 *   WearOracle-"clone"-flagged (normalizedWear > θ_high). Otherwise it is
 *   ALLOWED unchanged.
 *
 * Rationale: a "clone" flag means the physical cell is already past its safe
 * wear threshold and is queued for physical retraining/replacement. Routing
 * MORE write pressure onto that exact slot — which is what assigning it the
 * heavier subtree's role does — compounds stress on a cell that should be
 * receiving LESS traffic, not more. Vetoing defers the swap; APWR's own
 * write-count bookkeeping is untouched by a veto (WRCG never mutates APWR
 * state), so the same imbalance is re-evaluated next epoch and the swap goes
 * through as soon as WearOracle clears the flag (post-retrain/clone action).
 *
 * This module does not modify apwr.ts or the WearOracle — it is a composition
 * layer that reads the outputs of both, unmodified, exactly the pattern used
 * by the PCM-IX..XII compositions in formal/VeriGate/PCM_Compositions.thy.
 *
 * Formal proofs: formal/LeapB/WearRotationCoherenceGate_Properties.thy
 *   WRCG.1 Veto soundness      — no swap with a worn heavier slot is ever allowed.
 *   WRCG.2 Non-interference    — swaps with no worn slot are allowed unchanged
 *                                 (WRCG is a pure refinement of APWR on the safe subset).
 *   WRCG.3 Deferral, not loss  — a vetoed pair's imbalance signal is preserved
 *                                 (WRCG performs no write-count mutation), so
 *                                 the correction is postponed, never dropped.
 *
 * HONESTY: this composes two existing PCM primitives; it does not claim new
 * hardware access, on-target execution, or RTOS certification. "Worn" here
 * means WearOracle's own normalizedWear > θ_high classification, sourced from
 * whatever wear-profile reader the caller supplies (surrogate or physical).
 */

import type { WearOracleDecision } from "./types.js";
import { leftChild, rightChild, subtreeIndices, type ApwrSwapEvent } from "./apwr.js";

export type WrcgDecision = "allow" | "veto";

export interface WrcgVeto {
  epoch: number;
  nodeHeapIndex: number;
  heavierIndex: number;
  lighterIndex: number;
  reason: string;
}

export interface WrcgGateResult {
  /** Swaps the caller should actually apply to the codebook array. */
  allowedSwaps: Array<[number, number]>;
  /** Swaps that were scheduled by APWR but vetoed this epoch. */
  vetoedSwaps: Array<[number, number]>;
  vetoes: WrcgVeto[];
}

/** Build the set of "clone"-flagged (over-worn) pattern indices from a WearOracle decision list. */
export function wornIndexSet(decisions: readonly WearOracleDecision[]): ReadonlySet<number> {
  const s = new Set<number>();
  for (const d of decisions) if (d.action === "clone") s.add(d.patternIndex);
  return s;
}

/**
 * Gate one APWR epoch's swap schedule against a WearOracle-derived worn set.
 *
 * `events` and `rawSwaps` must be exactly the pair produced by one call to
 * `ApwrWearLevelTable.runEpoch()`: `rawSwaps` is its return value, `events`
 * is the tail of `swapHistory` appended during that same call (one entry per
 * imbalanced node visited, in emission order). The pairs contributed by each
 * event are consumed from `rawSwaps` in order using `event.entriesSwapped`,
 * mirroring exactly how `runEpoch` produced them (Li[i] paired with Ri[i]).
 */
export function gateApwrEpoch(
  events: readonly ApwrSwapEvent[],
  rawSwaps: ReadonlyArray<[number, number]>,
  wornIndices: ReadonlySet<number>,
  codebookSize: number,
): WrcgGateResult {
  const allowedSwaps: Array<[number, number]> = [];
  const vetoedSwaps: Array<[number, number]> = [];
  const vetoes: WrcgVeto[] = [];

  let cursor = 0;
  for (const event of events) {
    const pairCount = event.entriesSwapped;
    const pairs = rawSwaps.slice(cursor, cursor + pairCount);
    cursor += pairCount;

    // Recompute which side ("left" slot in each pair = a, "right" slot = b)
    // carried the heavier subtree write mass, from the event's own recorded
    // totals — this mirrors apwr.ts's own `ratio` computation exactly.
    const heavierSide: "a" | "b" = event.leftSubtreeWrites >= event.rightSubtreeWrites ? "a" : "b";

    for (const [a, b] of pairs) {
      const heavierIndex = heavierSide === "a" ? a : b;
      const lighterIndex = heavierSide === "a" ? b : a;
      if (wornIndices.has(heavierIndex)) {
        vetoedSwaps.push([a, b]);
        vetoes.push({
          epoch: event.epoch,
          nodeHeapIndex: event.nodeHeapIndex,
          heavierIndex,
          lighterIndex,
          reason:
            `slot ${heavierIndex} is WearOracle-"clone"-flagged (physical wear past θ_high); ` +
            `routing the heavier subtree's write mass onto it is deferred until it is retrained`,
        });
      } else {
        allowedSwaps.push([a, b]);
      }
    }
  }

  // codebookSize is accepted (and validated) for API symmetry with apwr.ts
  // and to fail fast on a caller/schedule mismatch rather than silently
  // gating an out-of-range index.
  for (const [a, b] of rawSwaps) {
    if (a < 0 || a >= codebookSize || b < 0 || b >= codebookSize) {
      throw new Error(
        `WRCG: swap pair [${a}, ${b}] out of range for codebookSize=${codebookSize}`,
      );
    }
  }

  return { allowedSwaps, vetoedSwaps, vetoes };
}

// Re-exported for callers that only have raw heap indices and want to confirm
// two indices are indeed the paired left/right slots WRCG expects to gate.
export { leftChild, rightChild, subtreeIndices };
