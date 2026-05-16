/**
 * Pure active-phase derivation.
 *
 * Extracted from the /api/projects/:id/phase-context route so the edge cases
 * (in-range, future-incomplete, all-complete, no phases) can be exercised by
 * unit tests without a DB or HTTP layer.
 *
 * Contract:
 *   1. Of all phases ordered by sort_order, the "active" phase is the first
 *      whose [plannedStart, plannedEnd] (inclusive) contains today AND whose
 *      completionPct < 100.
 *   2. If none qualify, the active phase is the first incomplete phase by
 *      sort_order — this surfaces an upcoming-but-not-yet-started phase or
 *      an overdue phase that has slipped past plannedEnd.
 *   3. If every phase is 100% complete (or there are no phases), there is
 *      no active phase.
 *
 * Date comparison is lexicographic on YYYY-MM-DD strings — Postgres DATE
 * columns come back as ISO date strings via drizzle/pg, and lexicographic
 * ordering on that format equals chronological ordering.
 */

export interface PhaseInput {
  sortOrder: number;
  plannedStart: string; // YYYY-MM-DD
  plannedEnd: string;   // YYYY-MM-DD
  completionPct: number;
  // Any other fields (id, color, etc.) are passed through opaquely by callers.
}

export interface DerivedPhase<P extends PhaseInput> {
  phase: P;
  inDateRange: boolean;
}

/**
 * Returns the active phase plus whether today falls inside its planned range.
 * Returns `null` when there are no phases or all are complete.
 *
 * @param phases  Phases as fetched from qs_project_phases. NOT required to be
 *                pre-sorted — this function sorts a copy by sortOrder.
 * @param today   YYYY-MM-DD string. Caller passes it so tests are deterministic
 *                and so timezones are the caller's concern, not ours.
 */
export function deriveActivePhase<P extends PhaseInput>(
  phases: readonly P[],
  today: string,
): DerivedPhase<P> | null {
  if (phases.length === 0) return null;

  // Defensive sort: don't mutate caller, and don't assume DB order.
  const ordered = [...phases].sort((a, b) => a.sortOrder - b.sortOrder);

  const inRange = ordered.find(
    (p) =>
      (p.completionPct ?? 0) < 100 &&
      p.plannedStart <= today &&
      today <= p.plannedEnd,
  );
  if (inRange) return { phase: inRange, inDateRange: true };

  const nextIncomplete = ordered.find((p) => (p.completionPct ?? 0) < 100);
  if (nextIncomplete) return { phase: nextIncomplete, inDateRange: false };

  return null;
}
