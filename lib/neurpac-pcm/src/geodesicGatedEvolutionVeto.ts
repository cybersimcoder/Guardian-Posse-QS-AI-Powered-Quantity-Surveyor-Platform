/**
 * Geodesic-Gated Evolution Veto (GGEV) — Invention #54, PCM-XXXI
 *
 * Composes two EXISTING, independently implemented PCM primitives that
 * currently never talk to each other:
 *   - PCM-V EvolutionEngine (innovations.ts) proposes `EvolutionCandidate`s
 *     keyed only by a flat `patternIndex`, and commits them straight to the
 *     card (`commit()`) or through a wear-only filter (`commitGated()`,
 *     PCM-IX) — neither path ever looks at tile membership.
 *   - PCM-VIII GeodesicTileNetwork (innovations.ts) partitions the SAME flat
 *     codebook into `JointTile`s, each an arbitrary, caller-assembled
 *     `codebookSubsetIndices: number[]` — nothing in `GeodesicTileNetwork`
 *     itself guarantees those subsets are disjoint or exhaustive, and
 *     nothing in `EvolutionEngine` ever consults them.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THE GAP: EVOLUTION IS BLIND TO TILE OWNERSHIP
 *
 * `EvolutionEngine.commit()` / `commitGated()` will happily write ANY
 * pending candidate to the card by `patternIndex` alone. Because
 * `JointTile.codebookSubsetIndices` arrays are assembled independently per
 * tile (by `addTile` / `buildHumanoidTiles` / caller code) with no
 * uniqueness check across tiles, a `patternIndex` can end up owned by ZERO
 * tiles (an "orphan" index the geodesic scheme never assigned to any joint)
 * or by TWO OR MORE tiles at once (an "ambiguous" index two joints both
 * claim). Evolving an orphan index silently escapes the geodesic
 * partitioning scheme entirely — a verifier reasoning about "which joint
 * owns this pattern" gets no answer. Evolving an ambiguous index corrupts
 * BOTH claiming joints' tiles with a single write, since both tiles'
 * `codebookSubsetIndices` still point at the same now-changed pattern.
 * Neither failure mode is detectable from `EvolutionResult` alone.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * GGEV FIX (non-invasive composition, pure pre-commit filter):
 *
 * 1. Classify every `patternIndex` against the CURRENT tile set:
 *      - `"orphan"`       — owned by zero tiles.
 *      - `"owned-single"` — owned by exactly one tile.
 *      - `"owned-multi"`  — owned by two or more tiles.
 * 2. Gate a pending `EvolutionCandidate`: admit it only if its
 *    `patternIndex` classifies as `"owned-single"`; veto `"orphan"` and
 *    `"owned-multi"` candidates. The gate result names the owning tile(s)
 *    so a caller can log or repair the tile assignment before retrying.
 * 3. This module does not modify `EvolutionEngine`'s candidate generation or
 *    `GeodesicTileNetwork`'s tile storage — it is a pure read-only
 *    composition layer over both, the same non-invasive-composition pattern
 *    used by WRCG (#44), PKPI (#48), and GPBTA (#52). Callers wire its
 *    `admitted` list into `EvolutionEngine.commit()`-equivalent logic
 *    exactly as `WearGatedEvolution.gate()` (PCM-IX) already does for the
 *    wear dimension — GGEV adds the geodesic-ownership dimension alongside
 *    it, not instead of it.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * THREE FORMAL PROPERTIES
 * (formal/LeapB/GeodesicGatedEvolutionVeto_Properties.thy):
 *
 *   GGEV.1 (Classification exhaustiveness): every `patternIndex` classifies
 *     as exactly one of `"orphan"`, `"owned-single"`, `"owned-multi"` for
 *     any tile-index list — counting owning tiles is a total function and
 *     the three cases partition every possible count (0, 1, ≥2).
 *
 *   GGEV.2 (Unsafe-ownership veto soundness): a candidate whose
 *     `patternIndex` is `"orphan"` or `"owned-multi"` is NEVER admitted —
 *     an index the geodesic scheme cannot uniquely attribute to one tile
 *     can never satisfy the single-owner guarantee the gate exists to
 *     provide.
 *
 *   GGEV.3 (Non-interference on unambiguous ownership): a candidate whose
 *     `patternIndex` is `"owned-single"` is ALWAYS admitted — the gate never
 *     second-guesses a pattern index that the tile set already attributes
 *     to exactly one joint.
 *
 * SCOPE (honest): this composes two existing PCM primitives; it does not
 * claim new hardware access, on-target execution, or RTOS certification,
 * and it does not itself repair an orphan/ambiguous tile assignment — it
 * only detects and vetoes the unsafe cases so a caller can. The tile
 * geometry is exactly `GeodesicTileNetwork`'s own, unmodified. This module
 * is browser-safe (no node:crypto — it performs no cryptographic operation
 * itself).
 */

import type { EvolutionCandidate, JointTile } from "./types.js";

export type PatternOwnership = "orphan" | "owned-single" | "owned-multi";
export type GgevDecision = "admit" | "veto";

export interface GgevGateResult {
  decision: GgevDecision;
  patternIndex: number;
  ownership: PatternOwnership;
  owningTileIds: string[];
  reason: string;
}

export interface GgevBatchResult {
  admitted: EvolutionCandidate[];
  rejected: { candidate: EvolutionCandidate; gate: GgevGateResult }[];
  gatedCount: number;
}

/** GGEV.1 — every patternIndex's owning tiles, and its ownership class. */
export function classifyPatternOwnership(
  patternIndex: number,
  tiles: readonly JointTile[],
): { ownership: PatternOwnership; owningTileIds: string[] } {
  const owningTileIds = tiles
    .filter(t => t.codebookSubsetIndices.includes(patternIndex))
    .map(t => t.tileId);

  const ownership: PatternOwnership =
    owningTileIds.length === 0 ? "orphan" : owningTileIds.length === 1 ? "owned-single" : "owned-multi";

  return { ownership, owningTileIds };
}

/** GGEV.2 / GGEV.3 — gate a single pending evolution candidate against tile ownership. */
export function gateEvolutionCandidate(
  candidate: Pick<EvolutionCandidate, "patternIndex">,
  tiles: readonly JointTile[],
): GgevGateResult {
  const { ownership, owningTileIds } = classifyPatternOwnership(candidate.patternIndex, tiles);

  if (ownership === "orphan") {
    return {
      decision: "veto",
      patternIndex: candidate.patternIndex,
      ownership,
      owningTileIds,
      reason: `pattern index ${candidate.patternIndex} is not owned by any configured tile; ` +
        `evolving it would silently escape the geodesic partitioning scheme`,
    };
  }

  if (ownership === "owned-multi") {
    return {
      decision: "veto",
      patternIndex: candidate.patternIndex,
      ownership,
      owningTileIds,
      reason: `pattern index ${candidate.patternIndex} is claimed by ${owningTileIds.length} tiles ` +
        `(${owningTileIds.join(", ")}); evolving it would corrupt all claiming tiles with one write`,
    };
  }

  return {
    decision: "admit",
    patternIndex: candidate.patternIndex,
    ownership,
    owningTileIds,
    reason: `pattern index ${candidate.patternIndex} is owned solely by tile "${owningTileIds[0]}"`,
  };
}

/** Batch form: filter a full pending-candidate list, mirroring WearGatedEvolution.gate()'s shape. */
export function gateEvolutionCandidates(
  candidates: readonly EvolutionCandidate[],
  tiles: readonly JointTile[],
): GgevBatchResult {
  const admitted: EvolutionCandidate[] = [];
  const rejected: { candidate: EvolutionCandidate; gate: GgevGateResult }[] = [];

  for (const candidate of candidates) {
    const gate = gateEvolutionCandidate(candidate, tiles);
    if (gate.decision === "admit") {
      admitted.push(candidate);
    } else {
      rejected.push({ candidate, gate });
    }
  }

  return { admitted, rejected, gatedCount: rejected.length };
}
