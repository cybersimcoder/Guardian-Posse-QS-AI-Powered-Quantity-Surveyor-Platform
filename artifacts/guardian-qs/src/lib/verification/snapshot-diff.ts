// Phase 5 — Drift math between two SHACL snapshots.
//
// We compare SHACL → SHACL (not TS → TS) because the SHACL layer is
// what we persist and standardize on. The TS engine is an independent
// witness, not the canonical record.
//
// Per check:
//   • set-mode (#1, #5-9, #11): compute `added = curr.shaclOffenders \
//     prev.shaclOffenders`, `removed = prev \ curr`, `netDelta =
//     curr.shaclCount - prev.shaclCount`. The invariant
//     `added.length - removed.length === netDelta` is asserted in tests
//     and would fail if delta.ts ever stopped populating shaclOffenders
//     consistently with shaclCount.
//   • count-mode (#2/#3/#4): only `netDelta`. SHACL emits one finding
//     per offending edge, not per activity, so there is no meaningful
//     "offender code" to enumerate.
//
// Edge cases handled:
//   • Check present in curr only → added = all curr offenders, prev = 0.
//   • Check present in prev only → removed = all prev offenders, curr = 0.
//   • Mixed modes between snapshots (shouldn't happen — SPECS is fixed —
//     but defensively: treat as count-only).
import type { CheckDelta, EngineDelta } from "./delta";

export interface CheckDrift {
  id: CheckDelta["id"];
  dcmaNumber: number;
  label: string;
  mode: "set" | "count";
  prev: number;
  curr: number;
  /** curr - prev. Positive = regressions (more findings), negative = improvements. */
  netDelta: number;
  /** Set-mode only: activity codes flagged in curr but not in prev. */
  added?: string[];
  /** Set-mode only: activity codes flagged in prev but no longer in curr. */
  removed?: string[];
  /** Filled when the check appeared/disappeared between snapshots. */
  note?: string;
}

export interface SnapshotDrift {
  prevKey: string;
  currKey: string;
  prevSavedAt: number;
  currSavedAt: number;
  checks: CheckDrift[];
  /** Aggregate over set-mode checks only — count-mode contributes its
   *  netDelta to `net` but not to `added`/`removed` (no enumeration). */
  summary: { added: number; removed: number; net: number };
}

interface SnapshotInput {
  key: string;
  savedAt: number;
  delta: EngineDelta;
}

/** Read mode from CheckDelta with a defensive contract check: set-mode
 *  MUST carry shaclOffenders. Persisted records produced by an older
 *  delta.ts version that lacked shaclOffenders would silently downgrade
 *  to count-mode and lose added/removed semantics — better to throw
 *  loudly than to under-report drift. */
function modeOf(c: CheckDelta): "set" | "count" {
  if (c.mode !== "set" && c.mode !== "count") {
    throw new Error(
      `CheckDelta for "${c.id}" has invalid mode "${String(c.mode)}". ` +
      "History record is corrupt or produced by an incompatible version."
    );
  }
  if (c.mode === "set" && !Array.isArray(c.shaclOffenders)) {
    throw new Error(
      `CheckDelta for "${c.id}" is set-mode but missing shaclOffenders. ` +
      "History record is corrupt or produced by an incompatible version."
    );
  }
  return c.mode;
}

export function diffSnapshots(prev: SnapshotInput, curr: SnapshotInput): SnapshotDrift {
  const prevById = new Map(prev.delta.checks.map(c => [c.id, c]));
  const currById = new Map(curr.delta.checks.map(c => [c.id, c]));
  const allIds = new Set<CheckDelta["id"]>([
    ...prev.delta.checks.map(c => c.id),
    ...curr.delta.checks.map(c => c.id),
  ]);

  const checks: CheckDrift[] = [];
  let aggAdded = 0, aggRemoved = 0, aggNet = 0;

  for (const id of allIds) {
    const p = prevById.get(id);
    const c = currById.get(id);
    // Prefer curr's metadata (newer); fall back to prev if check disappeared.
    const ref = c ?? p!;
    // Validate BOTH sides (when present) so a corrupt prev is caught
    // even when curr is well-formed — the contract is symmetric.
    if (p) modeOf(p);
    if (c) modeOf(c);
    const mode = modeOf(ref);
    const prevCount = p ? p.shaclCount : 0;
    const currCount = c ? c.shaclCount : 0;
    const netDelta = currCount - prevCount;

    const drift: CheckDrift = {
      id, dcmaNumber: ref.dcmaNumber, label: ref.label, mode,
      prev: prevCount, curr: currCount, netDelta,
    };

    if (mode === "set") {
      const prevSet = new Set(p?.shaclOffenders ?? []);
      const currSet = new Set(c?.shaclOffenders ?? []);
      drift.added   = [...currSet].filter(x => !prevSet.has(x)).sort();
      drift.removed = [...prevSet].filter(x => !currSet.has(x)).sort();
      aggAdded   += drift.added.length;
      aggRemoved += drift.removed.length;
    }
    aggNet += netDelta;

    if (!p) drift.note = "Check first appeared in current snapshot.";
    else if (!c) drift.note = "Check no longer reported in current snapshot.";

    checks.push(drift);
  }

  // Stable ordering by DCMA number for display.
  checks.sort((a, b) => a.dcmaNumber - b.dcmaNumber);

  return {
    prevKey: prev.key, currKey: curr.key,
    prevSavedAt: prev.savedAt, currSavedAt: curr.savedAt,
    checks,
    summary: { added: aggAdded, removed: aggRemoved, net: aggNet },
  };
}
