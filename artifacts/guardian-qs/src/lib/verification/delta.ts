// Phase 3 — Engine-drift detector.
//
// We now have two engines computing the same DCMA checks: the original TS
// sweep and the new SHACL pipeline. When they disagree, that's either (a) a
// bug we want to surface or (b) an intentional difference we want to make
// visible so reviewers don't quietly trust one over the other. This module
// computes per-check deltas for the three checks both engines compute
// (Logic, Leads, Lags) and returns a small, presentation-ready shape.
import type { SweepResult } from "../schedule-logic-sweep";
import type { ShaclReport } from "./validate";

export type DeltaStatus = "agree" | "disagree" | "ts-only" | "shacl-only";

export interface CheckDelta {
  id:        "logic" | "leads" | "lags";
  label:     string;
  status:    DeltaStatus;
  tsCount:   number | null;     // null = TS reported inconclusive / not run
  shaclCount: number;
  /** Activity codes flagged by TS but not SHACL (Logic only). */
  onlyTs?:    string[];
  /** Activity codes flagged by SHACL but not TS (Logic only). */
  onlyShacl?: string[];
  note?:     string;
}

export interface EngineDelta {
  /** True only when every comparable check agrees. */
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

export function computeEngineDelta(sweep: SweepResult, shacl: ShaclReport): EngineDelta {
  const checks: CheckDelta[] = [];

  // ── 1. Logic ────────────────────────────────────────────────────────────
  const tsLogic   = sweep.checks.find(c => c.id === "logic");
  const tsCodes   = new Set((tsLogic?.offenders ?? []).map(o => o.code ?? "").filter(Boolean));
  const shaclCodes = new Set<string>();
  for (const b of shacl.buckets) {
    if (b.label === "Logic-Predecessor" || b.label === "Logic-Successor") {
      for (const f of b.findings) shaclCodes.add(codeFromIri(f.focusNode));
    }
  }
  // TS caps the offender array at 25 entries even when the headline ("N of
  // M") reports more. If we naively diff the capped TS set against the full
  // SHACL set we manufacture phantom "shacl-only" codes for every TS
  // offender that got truncated — a false-disagree. When capped, fall back
  // to count-based comparison and DROP the set-diff lists entirely.
  const tsLogicTotal = nOfM(tsLogic?.value ?? "") ?? tsCodes.size;
  const tsCapped     = tsCodes.size === 25 && tsLogicTotal > 25;

  let onlyTs:    string[] = [];
  let onlyShacl: string[] = [];
  let status: DeltaStatus;
  if (tsCapped) {
    // Count-only comparison. The note below explains why the set lists are blank.
    status = tsLogicTotal === shaclCodes.size ? "agree" : "disagree";
  } else {
    onlyTs    = [...tsCodes].filter(c => !shaclCodes.has(c)).sort();
    onlyShacl = [...shaclCodes].filter(c => !tsCodes.has(c)).sort();
    status    = deriveStatus(onlyTs.length, onlyShacl.length, tsLogicTotal, shaclCodes.size);
  }

  checks.push({
    id: "logic",
    label: "Logic (missing predecessor / successor)",
    status,
    tsCount: tsLogicTotal,
    shaclCount: shaclCodes.size,
    onlyTs, onlyShacl,
    note: tsCapped
      ? "TS offender list capped at 25 — set diff suppressed; comparison is by count only."
      : undefined,
  });

  // ── 2 & 3. Leads / Lags ─────────────────────────────────────────────────
  for (const id of ["leads", "lags"] as const) {
    const ts          = sweep.checks.find(c => c.id === id);
    const isLeads     = id === "leads";
    const shaclBucket = shacl.buckets.find(b => b.label === (isLeads ? "Leads" : "Lags"));
    const shaclCount  = shaclBucket?.findingCount ?? 0;
    const tsCount     = ts?.status === "inconclusive"
      ? null
      : isLeads ? leadingInt(ts?.value ?? "") : nOfM(ts?.value ?? "");
    checks.push({
      id,
      label: isLeads ? "Leads (negative lag)" : "Lags (positive lag on relationships)",
      status: tsCount === null
        ? "shacl-only"
        : tsCount === shaclCount ? "agree" : "disagree",
      tsCount, shaclCount,
      note: tsCount === null
        ? "TS reported inconclusive (CSV upload — no per-relationship lag detail). SHACL still runs against whatever lag data was present."
        : undefined,
    });
  }

  return { allAgree: checks.every(c => c.status === "agree"), checks };
}

function deriveStatus(onlyTs: number, onlyShacl: number, tsCount: number, shaclCount: number): DeltaStatus {
  if (onlyTs === 0 && onlyShacl === 0 && tsCount === shaclCount) return "agree";
  if (shaclCount === 0 && tsCount > 0) return "ts-only";
  if (tsCount === 0 && shaclCount > 0) return "shacl-only";
  return "disagree";
}
