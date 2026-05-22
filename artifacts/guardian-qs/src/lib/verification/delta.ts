// Phase 3 / 4D — Engine-drift detector across all SHACL-verifiable DCMA checks.
//
// We have two engines computing the same DCMA-14 checks: the original TS
// schedule-logic sweep and the SHACL/SPARQL pipeline. When they disagree
// that's either a bug or an intentional difference — either way reviewers
// must see it, not silently trust one engine. This module computes a delta
// row per check the SHACL layer covers (Phase 4D: all 11 except #10 which
// is inconclusive on both sides) and returns a presentation-ready shape.
//
// Per-check comparison strategy:
//   • Set-equality for checks where both engines enumerate offenders by
//     activity code: #1 Logic, #5 Hard-Constraints, #6 High-Float,
//     #7 Negative-Float, #8 High-Duration, #9 Invalid-Dates, #11 Missed-Tasks
//   • Count-only for relationship/lag checks: #2 Leads, #3 Lags,
//     #4 Relationship-Types (the TS engine reports a percentage, SHACL
//     enumerates offending edges → only the count is comparable directly).
//
// TS offender lists are capped at 25 entries even when the headline says
// more. For set-equality checks we detect that cap and fall back to
// count-only comparison rather than fabricating phantom drift.
//
// computeEngineDelta is intentionally tolerant: if a TS check is absent
// from the sweep (e.g. older fixtures, partial test mocks) the row is
// skipped entirely rather than synthesised as inconclusive.
import type { SweepResult } from "../schedule-logic-sweep";
import type { ShaclReport } from "./validate";

export type DeltaStatus = "agree" | "disagree" | "ts-only" | "shacl-only" | "inconclusive";

/** Stable identifier for every comparable DCMA check. */
export type CheckId =
  | "logic" | "leads" | "lags" | "rel_types"
  | "hard_constraints" | "high_float" | "neg_float" | "high_duration"
  | "invalid_dates" | "missed_tasks";

export interface CheckDelta {
  id:        CheckId;
  /** DCMA spec number — used for table grouping/headers. */
  dcmaNumber: number;
  label:     string;
  /** Comparison mode. Set-equality means shaclOffenders is populated;
   *  count-only means we only compare totals (no per-activity enumeration).
   *  Persisted to history → required for snapshot-diff to interpret old
   *  records correctly even if the SPECS table changes shape later. */
  mode:      "set" | "count";
  status:    DeltaStatus;
  tsCount:   number | null;     // null = TS reported inconclusive / not run
  shaclCount: number;
  /** Activity codes flagged by TS but not SHACL (set-equality checks only). */
  onlyTs?:    string[];
  /** Activity codes flagged by SHACL but not TS (set-equality checks only). */
  onlyShacl?: string[];
  /** Phase 5: full sorted list of SHACL-flagged activity codes for this
   *  check. Set-equality mode only (count-mode checks emit per-edge
   *  findings with no meaningful per-activity enumeration). Used by
   *  snapshot-diff to compute added/removed between consecutive
   *  snapshots without re-deriving from raw findings. */
  shaclOffenders?: string[];
  note?:     string;
}

export interface EngineDelta {
  /** True only when every comparable check agrees. Inconclusive checks
   *  don't break agreement (TS reported "—", we have nothing to compare). */
  allAgree: boolean;
  checks:   CheckDelta[];
}

/** Activity IRIs look like `.../snapshot/<sid>/activity/<code>`. */
function codeFromIri(iri: string): string {
  return iri.split("/activity/")[1] ?? iri.split("/").pop() ?? "";
}

/** Parse the "N of M" parenthetical out of a TS-engine `value` headline. */
function nOfM(v: string): number | null {
  const match = v.match(/\((\d+)\s+of\s+\d+\)/);
  return match ? parseInt(match[1], 10) : null;
}
/** Parse the leading integer ("3 relationships"). */
function leadingInt(v: string): number | null {
  const n = parseInt(v.split(/\s+/)[0], 10);
  return Number.isFinite(n) ? n : null;
}
/** Parse "X.X% (N)" → N. Used by #5/#6/#8 which report a percentage + count. */
function parenCount(v: string): number | null {
  const match = v.match(/\((\d+)\)/);
  return match ? parseInt(match[1], 10) : null;
}
/** Parse "X.X% FS (N non-FS)" → N. */
function nonFsCount(v: string): number | null {
  const match = v.match(/\((\d+)\s+non-FS\)/);
  return match ? parseInt(match[1], 10) : null;
}

/** Public lookup: which SHACL bucket labels feed a given check. Exported
 *  so the UI (DcmaTable) can group buckets by check without re-declaring
 *  the mapping — single source of truth lives here next to SPECS. */
export function shaclLabelsForCheck(id: CheckId): readonly string[] {
  const spec = SPECS.find(s => s.id === id);
  return spec ? spec.shaclLabels : [];
}

/** Per-check declarative spec — all metadata we need to compute the delta
 *  in one place. The runner below interprets these uniformly. `tsParse`
 *  pulls the numeric count out of the TS engine's value string when the
 *  check is count-only (e.g. Leads/Lags/Rel-Types) or the offender list
 *  is capped/missing. */
interface CheckSpec {
  id:          CheckId;
  dcmaNumber:  number;
  label:       string;
  /** SHACL bucket labels (one or more) whose findings make up this check.
   *  Logic is the only check that unions two SHACL shapes (Pred + Succ). */
  shaclLabels: string[];
  /** Comparison mode. Set-equality compares activity codes; count-only
   *  only compares totals (used where TS reports a % and SHACL enumerates). */
  mode:        "set" | "count";
  /** Parser for the TS check's value headline → numeric count. */
  tsParse:     (v: string) => number | null;
}

// DCMA #10 is intentionally absent — TS reports inconclusive without
// resource assignments and SHACL emits no shape for it.
const SPECS: CheckSpec[] = [
  // #1 — set-equality, union of both SHACL Logic shapes.
  { id: "logic",            dcmaNumber: 1,  label: "Logic (missing predecessor / successor)",
    shaclLabels: ["Logic-Predecessor", "Logic-Successor"], mode: "set", tsParse: nOfM },
  // #2 — count-only, TS says "N relationships".
  { id: "leads",            dcmaNumber: 2,  label: "Leads (negative lag)",
    shaclLabels: ["Leads"], mode: "count", tsParse: leadingInt },
  // #3 — count-only, TS says "X.X% (N of M)".
  { id: "lags",             dcmaNumber: 3,  label: "Lags (positive lag on relationships)",
    shaclLabels: ["Lags"], mode: "count", tsParse: nOfM },
  // #4 — count-only, TS says "X.X% FS (N non-FS)".
  { id: "rel_types",        dcmaNumber: 4,  label: "Relationship Types (≥ 90% FS)",
    shaclLabels: ["Relationship-Types"], mode: "count", tsParse: nonFsCount },
  // #5 — set-equality, TS says "X.X% (N)".
  { id: "hard_constraints", dcmaNumber: 5,  label: "Hard Constraints (MSO / MFO)",
    shaclLabels: ["Hard-Constraints"], mode: "set", tsParse: parenCount },
  // #6 — set-equality, TS says "X.X% (N)".
  { id: "high_float",       dcmaNumber: 6,  label: "High Float (> 44 days)",
    shaclLabels: ["High-Float"], mode: "set", tsParse: parenCount },
  // #7 — set-equality, TS says "N activit…".
  { id: "neg_float",        dcmaNumber: 7,  label: "Negative Float",
    shaclLabels: ["Negative-Float"], mode: "set", tsParse: leadingInt },
  // #8 — set-equality, TS says "X.X% (N)".
  { id: "high_duration",    dcmaNumber: 8,  label: "High Duration (> 44 days)",
    shaclLabels: ["High-Duration"], mode: "set", tsParse: parenCount },
  // #9 — set-equality, TS says "N activit…".
  { id: "invalid_dates",    dcmaNumber: 9,  label: "Invalid Dates",
    shaclLabels: ["Invalid-Dates"], mode: "set", tsParse: leadingInt },
  // #11 — set-equality, TS says "X.X% (N of M)".
  { id: "missed_tasks",     dcmaNumber: 11, label: "Missed Tasks (late vs baseline)",
    shaclLabels: ["Missed-Tasks"], mode: "set", tsParse: nOfM },
];

export function computeEngineDelta(sweep: SweepResult, shacl: ShaclReport): EngineDelta {
  const tsById = new Map(sweep.checks.map(c => [c.id, c]));
  // Index SHACL buckets by label so a check with multiple shapes (Logic) can
  // union their findings without re-scanning the bucket list repeatedly.
  const shaclByLabel = new Map(shacl.buckets.map(b => [b.label, b]));

  const checks: CheckDelta[] = [];

  for (const spec of SPECS) {
    const ts = tsById.get(spec.id);
    // Skip rows where the TS engine never emitted this check (older
    // fixtures or partial test mocks). Real SweepResults always populate
    // every check; this only matters for unit tests.
    if (!ts) continue;

    // Collect SHACL findings for every label this check spans. Track BOTH
    // the raw finding count (sum of bucket.findingCount, used by count-mode
    // checks like #4 where SHACL emits one finding per offending edge) AND
    // the unique offender-code set (used for set-mode comparison). Without
    // dedup, an activity that fails BOTH Logic subshapes (Pred + Succ)
    // produces 2 SHACL findings but only 1 TS offender → false `disagree`.
    let shaclRawCount = 0;
    const shaclCodes = new Set<string>();
    for (const label of spec.shaclLabels) {
      const bucket = shaclByLabel.get(label);
      if (!bucket) continue;
      shaclRawCount += bucket.findingCount;
      for (const f of bucket.findings) shaclCodes.add(codeFromIri(f.focusNode));
    }

    // TS-side: inconclusive checks (value === "—") have no comparable count.
    const tsInconclusive = ts.status === "inconclusive";
    const tsCount = tsInconclusive ? null : spec.tsParse(ts.value);

    if (tsInconclusive) {
      // Use the count appropriate to the check's mode for display.
      const shown = spec.mode === "set" ? shaclCodes.size : shaclRawCount;
      checks.push({
        id: spec.id, dcmaNumber: spec.dcmaNumber, label: spec.label,
        mode: spec.mode,
        status: shown > 0 ? "shacl-only" : "inconclusive",
        tsCount: null, shaclCount: shown,
        // Set-mode inconclusive rows still expose the offender list so
        // snapshot-diff can compute added/removed against them.
        ...(spec.mode === "set" ? { shaclOffenders: [...shaclCodes].sort() } : {}),
        note: ts.note ?? "TS engine reported inconclusive — SHACL ran independently.",
      });
      continue;
    }

    if (spec.mode === "count") {
      // Count-mode: TS reports a headline like "X.X% FS (N non-FS)" with no
      // per-edge offender list; SHACL emits one finding per offending edge.
      // Compare the raw finding total directly.
      const expected = tsCount ?? 0;
      checks.push({
        id: spec.id, dcmaNumber: spec.dcmaNumber, label: spec.label,
        mode: "count",
        status: expected === shaclRawCount ? "agree" : "disagree",
        tsCount: expected, shaclCount: shaclRawCount,
      });
      continue;
    }

    // Set-equality path: both sides report by activity-code set. Compare
    // unique TS codes against unique SHACL codes — never raw finding totals.
    const tsOffenderCodes = new Set(
      (ts.offenders ?? []).map(o => o.code ?? "").filter(Boolean)
    );
    const tsTotal = tsCount ?? tsOffenderCodes.size;
    // TS truncates offenders[] to 25 even when the headline reports more.
    // When capped we can't do a set diff (we don't have the full TS set);
    // fall back to count parity using the headline total vs unique SHACL codes.
    const tsCapped = tsOffenderCodes.size === 25 && tsTotal > 25;
    const shaclUniqueCount = shaclCodes.size;

    let onlyTs:    string[] = [];
    let onlyShacl: string[] = [];
    let status:    DeltaStatus;
    if (tsCapped) {
      status = tsTotal === shaclUniqueCount ? "agree" : "disagree";
    } else {
      onlyTs    = [...tsOffenderCodes].filter(c => !shaclCodes.has(c)).sort();
      onlyShacl = [...shaclCodes].filter(c => !tsOffenderCodes.has(c)).sort();
      status    = deriveStatus(onlyTs.length, onlyShacl.length, tsTotal, shaclUniqueCount);
    }
    checks.push({
      id: spec.id, dcmaNumber: spec.dcmaNumber, label: spec.label,
      mode: "set",
      status,
      // Set-mode: display unique-offender counts so the row's two columns
      // are on the same unit (activities) — matches what onlyTs/onlyShacl
      // enumerate. A Logic activity failing both subshapes is counted ONCE.
      tsCount: tsTotal, shaclCount: shaclUniqueCount,
      onlyTs, onlyShacl,
      shaclOffenders: [...shaclCodes].sort(),
      note: tsCapped
        ? "TS offender list capped at 25 — set diff suppressed; comparison is by count only."
        : undefined,
    });
  }

  // Inconclusive rows don't count against allAgree — SHACL had nothing to
  // disagree with on the TS side.
  const allAgree = checks.every(c => c.status === "agree" || c.status === "inconclusive");
  return { allAgree, checks };
}

function deriveStatus(onlyTs: number, onlyShacl: number, tsCount: number, shaclCount: number): DeltaStatus {
  if (onlyTs === 0 && onlyShacl === 0 && tsCount === shaclCount) return "agree";
  if (shaclCount === 0 && tsCount > 0) return "ts-only";
  if (tsCount === 0 && shaclCount > 0) return "shacl-only";
  return "disagree";
}
