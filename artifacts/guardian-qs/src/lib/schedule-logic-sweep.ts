/**
 * Schedule Logic Sweep — DCMA 14-Point inspired schedule integrity assessment.
 *
 * Computes the full Defense Contract Management Agency 14-point schedule health
 * battery client-side from whatever activity data we have on hand (works for
 * both the rich XER snapshot shape persisted to qs_schedule_activities AND the
 * thinner CSV path that only gives counts).
 *
 * Each check returns one of:
 *   pass         — meets DCMA target threshold
 *   warn         — close to threshold (within 1.5x)
 *   fail         — exceeds threshold
 *   inconclusive — required data not present in this upload (e.g. baseline
 *                  dates are missing, so BEI/Missed Tasks can't be computed).
 *
 * Reference: DCMA 14-Point Schedule Assessment (DCMA-EA PAM 200.1), also
 * adopted by GAO Schedule Assessment Guide (GAO-16-89G) and DOE Order 413.3B
 * for federal capital asset projects.
 */

export type SweepStatus = "pass" | "warn" | "fail" | "inconclusive";

export interface SweepRelationship {
  taskCode?: string;
  type?: string;        // "FS" | "SS" | "FF" | "SF"
  lagHours?: number;
}

export interface SweepActivity {
  code?: string;
  name?: string;
  status?: string;                 // "TK_NotStart" | "TK_Active" | "TK_Complete"
  pct?: number | string;           // 0–100
  start?: string | null;
  end?: string | null;
  baselineStart?: string | null;
  baselineEnd?: string | null;
  actualStart?: string | null;
  actualEnd?: string | null;
  floatHours?: number | null;      // total float in hours (8 hr / day)
  durationDays?: number;
  isCritical?: boolean;
  constraintType?: string | null;  // "CS_MSO", "CS_MEO", "CS_MFO" etc.
  constraintDate?: string | null;
  predecessors?: number | SweepRelationship[];
  successors?:   number | SweepRelationship[];
  taskType?: string | null;        // "TT_Task" | "TT_Mile" | "TT_FinMile" | "TT_LOE" | ...
}

export interface SweepCheck {
  id: string;
  name: string;
  status: SweepStatus;
  /** Headline metric, e.g. "3.2%", "12 activities", "0.94". */
  value: string;
  /** DCMA target written so a PM can read it cold. */
  target: string;
  /** One-line plain-English interpretation. */
  description: string;
  /** Pulled examples of offending activities (capped). */
  offenders?: Array<{ code?: string; name?: string; detail?: string }>;
  /** Why "inconclusive" was returned, if applicable. */
  note?: string;
}

export interface SweepResult {
  /** 0–100 integrity score derived from the 14 checks (failed > warn > pass). */
  integrityScore: number;
  /** Letter grade A–F based on integrityScore. */
  grade: string;
  totals: {
    activities: number;
    relationships: number;
    milestones: number;
    completed: number;
    inProgress: number;
    notStarted: number;
  };
  /** Counts by status so the report has a quick scorecard. */
  counts: { pass: number; warn: number; fail: number; inconclusive: number };
  checks: SweepCheck[];
  dataDate: string;
  computedAt: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const isMile = (a: SweepActivity) =>
  (a.taskType ?? "").includes("Mile") ||
  (a.name ?? "").toLowerCase().includes("milestone");

const isLOE = (a: SweepActivity) => (a.taskType ?? "").includes("LOE");

const isComplete = (a: SweepActivity) => a.status === "TK_Complete" || toNum(a.pct) >= 100;
const isStarted  = (a: SweepActivity) => a.status === "TK_Active"   || (toNum(a.pct) > 0 && toNum(a.pct) < 100) || !!a.actualStart;

function toNum(v: unknown, fallback = 0): number {
  if (v == null) return fallback;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : fallback;
}
function parseDate(s?: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function predCount(a: SweepActivity): number {
  if (Array.isArray(a.predecessors)) return a.predecessors.length;
  return toNum(a.predecessors);
}
function succCount(a: SweepActivity): number {
  if (Array.isArray(a.successors)) return a.successors.length;
  return toNum(a.successors);
}
function relArray(a: SweepActivity, key: "predecessors" | "successors"): SweepRelationship[] {
  const v = a[key];
  return Array.isArray(v) ? v : [];
}

function pct(num: number, denom: number): number {
  return denom > 0 ? (num / denom) * 100 : 0;
}

function band(value: number, fail: number, warn: number, lowerIsBetter = true): SweepStatus {
  if (lowerIsBetter) {
    if (value > fail) return "fail";
    if (value > warn) return "warn";
    return "pass";
  }
  if (value < fail) return "fail";
  if (value < warn) return "warn";
  return "pass";
}

// ── Main entry ───────────────────────────────────────────────────────────────
export function runScheduleLogicSweep(
  activities: SweepActivity[],
  opts: {
    planStart?: string | null;
    planEnd?:   string | null;
    /** Data date — defaults to today's date if not supplied. */
    dataDate?:  string | null;
  } = {},
): SweepResult {
  const acts = (activities ?? []).filter(Boolean);
  const dataDate = parseDate(opts.dataDate) ?? new Date();
  const planEnd  = parseDate(opts.planEnd);

  // Eligible task set excludes milestones and LOE (DCMA convention).
  const taskActs = acts.filter(a => !isMile(a) && !isLOE(a));
  const completed   = acts.filter(isComplete);
  const inProgress  = acts.filter(a => !isComplete(a) && isStarted(a));
  const notStarted  = acts.filter(a => !isComplete(a) && !isStarted(a));
  const milestones  = acts.filter(isMile);

  // Sum total relationships (predecessor count is enough — each rel belongs
  // to exactly one task as a predecessor and one as a successor).
  const relCount = acts.reduce((s, a) => s + predCount(a), 0);
  const haveRelArrays = acts.some(a => Array.isArray(a.predecessors) || Array.isArray(a.successors));

  const checks: SweepCheck[] = [];

  // ── 1. Logic ──────────────────────────────────────────────────────────────
  // % of activities missing predecessor or successor. Milestones get a pass
  // (start milestone has no preds, end milestone has no succs).
  const missingLogic = taskActs.filter(a => {
    if (isComplete(a)) return false;
    return predCount(a) === 0 || succCount(a) === 0;
  });
  {
    const v = pct(missingLogic.length, taskActs.length);
    checks.push({
      id: "logic",
      name: "1 · Logic (Missing Predecessors / Successors)",
      status: band(v, 5, 1),
      value: `${v.toFixed(1)}% (${missingLogic.length} of ${taskActs.length})`,
      target: "≤ 5% per DCMA",
      description:
        "Open-ended (dangling) activities have no incoming or outgoing logic, so a slip cannot ripple downstream. Every task should be tied to a predecessor and successor.",
      offenders: missingLogic.slice(0, 25).map(a => ({
        code: a.code, name: a.name,
        detail: `${predCount(a) === 0 ? "no predecessor" : ""}${predCount(a) === 0 && succCount(a) === 0 ? " · " : ""}${succCount(a) === 0 ? "no successor" : ""}`,
      })),
    });
  }

  // ── 2. Leads (negative lag) ───────────────────────────────────────────────
  if (haveRelArrays) {
    const leads: Array<{ code?: string; name?: string; detail: string }> = [];
    for (const a of acts) {
      for (const p of relArray(a, "predecessors")) {
        if ((p.lagHours ?? 0) < 0) {
          leads.push({ code: a.code, name: a.name, detail: `Lead ${(p.lagHours! / 8).toFixed(1)}d ${p.type ?? "FS"} from ${p.taskCode}` });
        }
      }
    }
    checks.push({
      id: "leads",
      name: "2 · Leads (Negative Lag)",
      status: leads.length === 0 ? "pass" : leads.length <= 2 ? "warn" : "fail",
      value: `${leads.length} relationship${leads.length === 1 ? "" : "s"}`,
      target: "0 leads (DCMA prohibits negative lag)",
      description:
        "Negative lag (a 'lead') lets a successor start before the predecessor finishes, which distorts the critical path and hides true sequencing risk. Use overlapping activities instead.",
      offenders: leads.slice(0, 25),
    });
  } else {
    checks.push({
      id: "leads", name: "2 · Leads (Negative Lag)",
      status: "inconclusive", value: "—", target: "0 leads",
      description: "Cannot compute without per-relationship lag detail.",
      note: "Upload an XER (not CSV) to capture predecessor lag hours.",
    });
  }

  // ── 3. Lags (high positive lag) ───────────────────────────────────────────
  if (haveRelArrays && relCount > 0) {
    let lagsCount = 0;
    const offenders: Array<{ code?: string; name?: string; detail: string }> = [];
    for (const a of acts) {
      for (const p of relArray(a, "predecessors")) {
        if ((p.lagHours ?? 0) > 0) {
          lagsCount++;
          if (offenders.length < 25) {
            offenders.push({ code: a.code, name: a.name, detail: `Lag +${(p.lagHours! / 8).toFixed(1)}d ${p.type ?? "FS"} from ${p.taskCode}` });
          }
        }
      }
    }
    const v = pct(lagsCount, relCount);
    checks.push({
      id: "lags",
      name: "3 · Lags (Positive Lag on Relationships)",
      status: band(v, 5, 1),
      value: `${v.toFixed(1)}% (${lagsCount} of ${relCount})`,
      target: "≤ 5% of relationships",
      description:
        "Excessive lag hides real work behind 'wait' time. Replace lag with explicit activities so the work being waited on is visible, planned, and resourceable.",
      offenders,
    });
  } else {
    checks.push({
      id: "lags", name: "3 · Lags (Positive Lag)",
      status: "inconclusive", value: "—", target: "≤ 5%",
      description: "Cannot compute without per-relationship lag detail.",
      note: "Upload an XER to capture predecessor lag hours.",
    });
  }

  // ── 4. Relationship Types (FS vs other) ───────────────────────────────────
  if (haveRelArrays && relCount > 0) {
    let nonFS = 0;
    for (const a of acts) {
      for (const p of relArray(a, "predecessors")) {
        if ((p.type ?? "FS") !== "FS") nonFS++;
      }
    }
    const fsPct = pct(relCount - nonFS, relCount);
    checks.push({
      id: "rel_types",
      name: "4 · Relationship Types (FS dominance)",
      status: band(fsPct, 90, 95, /*lowerIsBetter*/ false),
      value: `${fsPct.toFixed(1)}% FS (${nonFS} non-FS)`,
      target: "≥ 90% Finish-to-Start",
      description:
        "Heavy SS/FF/SF use makes float and critical-path calculation unstable. Finish-to-Start should dominate; use other types only when the work physically demands it.",
    });
  } else {
    checks.push({
      id: "rel_types", name: "4 · Relationship Types",
      status: "inconclusive", value: "—", target: "≥ 90% FS",
      description: "Cannot compute without per-relationship type detail.",
      note: "Upload an XER to capture FS/SS/FF/SF flags.",
    });
  }

  // ── 5. Hard Constraints ───────────────────────────────────────────────────
  const hardConstraintTypes = ["CS_MSO", "CS_MEO", "CS_MFO", "CS_MAND", "CS_MANDSTART", "CS_MANDFIN"];
  const hardConstraints = taskActs.filter(a => hardConstraintTypes.includes(a.constraintType ?? ""));
  {
    const v = pct(hardConstraints.length, taskActs.length);
    const haveConstraintData = acts.some(a => a.constraintType != null);
    checks.push({
      id: "hard_constraints",
      name: "5 · Hard Constraints (MSO / MFO)",
      status: !haveConstraintData ? "inconclusive" : band(v, 5, 1),
      value: haveConstraintData ? `${v.toFixed(1)}% (${hardConstraints.length})` : "—",
      target: "≤ 5%",
      description:
        "Mandatory Start / Finish constraints override schedule logic. They should be rare — used only for true external commitments (contract dates, regulatory milestones).",
      offenders: hardConstraints.slice(0, 25).map(a => ({
        code: a.code, name: a.name, detail: `${a.constraintType} @ ${a.constraintDate ?? "—"}`,
      })),
      note: !haveConstraintData ? "Constraint metadata not present in this upload." : undefined,
    });
  }

  // ── 6. High Float (> 44 working days = 352 hours) ─────────────────────────
  {
    const haveFloat = acts.some(a => a.floatHours != null);
    const highFloat = taskActs.filter(a => !isComplete(a) && (a.floatHours ?? 0) > 352);
    const v = pct(highFloat.length, taskActs.length);
    checks.push({
      id: "high_float",
      name: "6 · High Float (> 44 working days)",
      status: !haveFloat ? "inconclusive" : band(v, 5, 1),
      value: haveFloat ? `${v.toFixed(1)}% (${highFloat.length})` : "—",
      target: "≤ 5%",
      description:
        "Activities with very high total float usually indicate broken or missing logic. The schedule looks 'healthy' because slack absorbs everything — until that slack disappears.",
      offenders: highFloat.slice(0, 25).map(a => ({
        code: a.code, name: a.name, detail: `${((a.floatHours ?? 0) / 8).toFixed(0)} days float`,
      })),
      note: !haveFloat ? "No float data in this upload." : undefined,
    });
  }

  // ── 7. Negative Float ─────────────────────────────────────────────────────
  {
    const haveFloat = acts.some(a => a.floatHours != null);
    const negFloat = taskActs.filter(a => !isComplete(a) && (a.floatHours ?? 0) < 0);
    checks.push({
      id: "neg_float",
      name: "7 · Negative Float",
      status: !haveFloat ? "inconclusive" : negFloat.length === 0 ? "pass" : negFloat.length <= 3 ? "warn" : "fail",
      value: haveFloat ? `${negFloat.length} activit${negFloat.length === 1 ? "y" : "ies"}` : "—",
      target: "0 (any negative float = unrecoverable slip)",
      description:
        "Negative float means the activity is already late against a constraint or finish milestone. Recovery actions (scope, sequence, resources) are needed immediately.",
      offenders: negFloat.slice(0, 25).map(a => ({
        code: a.code, name: a.name, detail: `${((a.floatHours ?? 0) / 8).toFixed(1)} days behind`,
      })),
      note: !haveFloat ? "No float data in this upload." : undefined,
    });
  }

  // ── 8. High Duration (> 44 working days) ──────────────────────────────────
  {
    const haveDur = acts.some(a => (a.durationDays ?? 0) > 0);
    const highDur = taskActs.filter(a => !isComplete(a) && (a.durationDays ?? 0) > 44);
    const v = pct(highDur.length, taskActs.length);
    checks.push({
      id: "high_duration",
      name: "8 · High Duration (> 44 working days)",
      status: !haveDur ? "inconclusive" : band(v, 5, 1),
      value: haveDur ? `${v.toFixed(1)}% (${highDur.length})` : "—",
      target: "≤ 5%",
      description:
        "Long-duration activities mask progress reporting. Break them into shorter, discretely measurable pieces so % complete can be earned in defensible chunks.",
      offenders: highDur.slice(0, 25).map(a => ({
        code: a.code, name: a.name, detail: `${Math.round(a.durationDays ?? 0)} days`,
      })),
      note: !haveDur ? "No duration data in this upload." : undefined,
    });
  }

  // ── 9. Invalid Dates (forecast in wrong direction vs data date) ───────────
  {
    const invalid: Array<{ code?: string; name?: string; detail: string }> = [];
    for (const a of acts) {
      const s = parseDate(a.start);
      const e = parseDate(a.end);
      // Forecast start in the past for an unstarted activity.
      if (!isStarted(a) && s && s < dataDate) {
        invalid.push({ code: a.code, name: a.name, detail: `Forecast start ${a.start} is before data date` });
      }
      // Started activity with forecast finish in the past but pct < 100.
      if (isStarted(a) && !isComplete(a) && e && e < dataDate) {
        invalid.push({ code: a.code, name: a.name, detail: `Forecast finish ${a.end} is in the past but pct < 100` });
      }
      // Actual start in the future.
      const as = parseDate(a.actualStart);
      if (as && as > dataDate) {
        invalid.push({ code: a.code, name: a.name, detail: `Actual start ${a.actualStart} is in the future` });
      }
    }
    checks.push({
      id: "invalid_dates",
      name: "9 · Invalid Dates",
      status: invalid.length === 0 ? "pass" : invalid.length <= 3 ? "warn" : "fail",
      value: `${invalid.length} activit${invalid.length === 1 ? "y" : "ies"}`,
      target: "0 (forecasts must respect the data date)",
      description:
        "Forecast or actual dates that contradict the data date indicate the schedule was not properly statused. Re-baseline progress at the next status cycle.",
      offenders: invalid.slice(0, 25),
    });
  }

  // ── 10. Resources on Critical Path ────────────────────────────────────────
  // We can only detect this if the activity object carries a `resources` array.
  // For now: report inconclusive when missing rather than misleading-pass.
  checks.push({
    id: "resources",
    name: "10 · Resources (Critical Path Coverage)",
    status: "inconclusive",
    value: "—",
    target: "100% of critical-path tasks have resources assigned",
    description:
      "Every critical-path activity should have at least one labor or equipment resource. Otherwise, cost/schedule integration is broken and EVM cannot be earned against it.",
    note: "Resource roll-up is reported in the Resource Summary section of the briefing; per-task assessment requires opening individual activity drilldowns.",
  });

  // ── 11. Missed Tasks (Actual finish > Baseline finish) ────────────────────
  {
    const haveBaseline = acts.some(a => a.baselineEnd);
    const missed = acts.filter(a => {
      const bEnd  = parseDate(a.baselineEnd);
      const aEnd  = parseDate(a.actualEnd) ?? parseDate(a.end);
      return bEnd && aEnd && isComplete(a) && aEnd > bEnd;
    });
    const denom = completed.length;
    const v = pct(missed.length, denom);
    checks.push({
      id: "missed_tasks",
      name: "11 · Missed Tasks (Late vs Baseline)",
      status: !haveBaseline ? "inconclusive" : band(v, 5, 1),
      value: haveBaseline ? `${v.toFixed(1)}% (${missed.length} of ${denom})` : "—",
      target: "≤ 5%",
      description:
        "Activities that finished after their baseline finish date. A rising number is the earliest warning sign of cumulative schedule slip.",
      offenders: missed.slice(0, 25).map(a => ({
        code: a.code, name: a.name,
        detail: `Baseline ${a.baselineEnd?.slice(0, 10)} → Actual ${(a.actualEnd ?? a.end)?.slice(0, 10)}`,
      })),
      note: !haveBaseline ? "No baseline dates in this upload — load an XER with a baseline." : undefined,
    });
  }

  // ── 12. Critical Path Test ────────────────────────────────────────────────
  // Quick health: % critical between 5–25% AND a critical-path exists.
  {
    const haveFloat = acts.some(a => a.floatHours != null);
    const cp = taskActs.filter(a => !isComplete(a) && (a.isCritical || (a.floatHours ?? 9999) <= 0));
    const cpPct = pct(cp.length, taskActs.length);
    let status: SweepStatus;
    let note: string | undefined;
    if (!haveFloat) { status = "inconclusive"; note = "No float data — cannot identify the critical path."; }
    else if (cp.length === 0) { status = "fail"; note = "No critical path detected. Schedule logic is broken or every task has positive float."; }
    else if (cpPct > 40)    { status = "fail"; note = "Too many activities critical — logic is probably over-constrained."; }
    else if (cpPct < 2)     { status = "warn"; note = "Very thin critical path — verify logic isn't shortcutting through milestones."; }
    else                    { status = "pass"; }
    checks.push({
      id: "critical_path",
      name: "12 · Critical Path Test",
      status,
      value: haveFloat ? `${cp.length} on CP (${cpPct.toFixed(1)}%)` : "—",
      target: "5–25% of tasks on the critical path",
      description:
        "A valid schedule must have one continuous critical path from data date to the project finish. If too few or too many activities show as critical, the logic is suspect.",
      note,
    });
  }

  // ── 13. CPLI — Critical Path Length Index ─────────────────────────────────
  // DCMA formula: CPLI = (CP Length + Total Float) / CP Length, where:
  //   • CP Length        = working days from data date to project baseline finish
  //   • Total Float      = float on the project finish milestone (-ve = behind)
  // Without a true critical-path traversal we approximate Total Float as the
  // float on whichever activity drives the forecast finish (smallest float
  // among activities ending on or near the forecast finish), or as the slip
  // between forecast and baseline (negative = behind) when no float data is
  // available. This is a defensible DCMA proxy used in most P6 add-ons.
  {
    const baselineEnd = parseDate(opts.planEnd);
    let forecastEnd: Date | null = null;
    let drivingFloatHr: number | null = null;
    for (const a of acts) {
      const e = parseDate(a.end);
      if (e && (!forecastEnd || e > forecastEnd)) {
        forecastEnd = e;
        drivingFloatHr = a.floatHours ?? null;
      }
    }
    if (!baselineEnd || !forecastEnd) {
      checks.push({
        id: "cpli", name: "13 · CPLI (Critical Path Length Index)",
        status: "inconclusive", value: "—", target: "≥ 0.95",
        description: "CPLI = (CP length + total float) / CP length. ≥ 0.95 = on-track.",
        note: "Need project plan end date and forecast finish to compute.",
      });
    } else {
      const cpLenDays = Math.max(1, Math.round((baselineEnd.getTime() - dataDate.getTime()) / 86400000));
      // Total Float: prefer the driving activity's float (in days); fall back
      // to the negative of the slip if float wasn't supplied.
      const totalFloatDays = drivingFloatHr != null
        ? drivingFloatHr / 8
        : -Math.round((forecastEnd.getTime() - baselineEnd.getTime()) / 86400000);
      const cpli = (cpLenDays + totalFloatDays) / cpLenDays;
      const slipDays = Math.round((forecastEnd.getTime() - baselineEnd.getTime()) / 86400000);
      checks.push({
        id: "cpli",
        name: "13 · CPLI (Critical Path Length Index)",
        status: band(cpli, 0.85, 0.95, /*lowerIsBetter*/ false),
        value: cpli.toFixed(2),
        target: "≥ 0.95 (on track)",
        description:
          "CPLI ≥ 1.0 = on plan or ahead. 0.95–1.0 = on plan. Below 0.95 = recovery plan required. Computed as (CP length + total float on finish) ÷ CP length per DCMA-EA PAM 200.1.",
        note: `CP length ${cpLenDays}d (data date → plan end) · driving float ${totalFloatDays.toFixed(1)}d · forecast finish ${slipDays >= 0 ? `${slipDays}d after` : `${-slipDays}d before`} baseline.`,
      });
    }
  }

  // ── 14. BEI — Baseline Execution Index ────────────────────────────────────
  {
    const haveBaseline = acts.some(a => a.baselineEnd);
    if (!haveBaseline) {
      checks.push({
        id: "bei", name: "14 · BEI (Baseline Execution Index)",
        status: "inconclusive", value: "—", target: "≥ 0.95",
        description: "BEI = tasks completed ÷ tasks baselined to finish by the data date.",
        note: "No baseline finish dates in this upload — load an XER with a baseline.",
      });
    } else {
      const shouldHaveCompleted = acts.filter(a => {
        const bEnd = parseDate(a.baselineEnd);
        return bEnd && bEnd <= dataDate;
      });
      const actuallyCompleted = shouldHaveCompleted.filter(isComplete);
      const bei = shouldHaveCompleted.length === 0 ? 1 : actuallyCompleted.length / shouldHaveCompleted.length;
      checks.push({
        id: "bei",
        name: "14 · BEI (Baseline Execution Index)",
        status: band(bei, 0.85, 0.95, /*lowerIsBetter*/ false),
        value: bei.toFixed(2),
        target: "≥ 0.95",
        description:
          "BEI measures throughput: of the activities that should be done by today per baseline, what fraction actually finished?",
        note: `${actuallyCompleted.length} of ${shouldHaveCompleted.length} baseline-due tasks complete by data date.`,
      });
    }
  }

  // ── Score / grade ─────────────────────────────────────────────────────────
  const counts = { pass: 0, warn: 0, fail: 0, inconclusive: 0 };
  for (const c of checks) counts[c.status]++;
  const computable = checks.length - counts.inconclusive;
  const earned = counts.pass * 1 + counts.warn * 0.5 + counts.fail * 0;
  const integrityScore = computable === 0 ? 0 : Math.round((earned / computable) * 100);

  let grade = "F";
  if (integrityScore >= 93) grade = "A";
  else if (integrityScore >= 85) grade = "B";
  else if (integrityScore >= 75) grade = "C";
  else if (integrityScore >= 65) grade = "D";

  return {
    integrityScore,
    grade,
    totals: {
      activities:   acts.length,
      relationships: relCount,
      milestones:   milestones.length,
      completed:    completed.length,
      inProgress:   inProgress.length,
      notStarted:   notStarted.length,
    },
    counts,
    checks,
    dataDate: dataDate.toISOString().slice(0, 10),
    computedAt: new Date().toISOString(),
  };
}

// ── Normalizer: result.allActivities (mixed shape) → SweepActivity[] ────────
export function normalizeActivitiesForSweep(raw: any[]): SweepActivity[] {
  return (raw ?? []).map((a: any) => {
    // The fresh-upload shape uses {name,code,start,end,pct,float,status}.
    // The persisted-snapshot shape uses {taskCode,taskName,startDate,...}.
    const code = a.code ?? a.taskCode;
    const name = a.name ?? a.taskName;
    const start = a.start ?? a.startDate ?? null;
    const end   = a.end   ?? a.endDate   ?? null;
    const floatHr = a.floatHours ?? a.totalFloatHours ??
                    (a.float != null ? toNum(a.float) : null);
    return {
      code, name,
      status: a.status,
      pct: a.pct ?? a.pctComplete,
      start, end,
      baselineStart: a.baselineStart ?? a.baselineStartDate ?? null,
      baselineEnd:   a.baselineEnd   ?? a.baselineEndDate   ?? null,
      actualStart:   a.actualStart   ?? a.actualStartDate   ?? null,
      actualEnd:     a.actualEnd     ?? a.actualEndDate     ?? null,
      floatHours: floatHr,
      durationDays: a.durationDays ?? 0,
      isCritical: a.isCritical ?? (floatHr != null && floatHr <= 0),
      constraintType: a.constraintType ?? null,
      constraintDate: a.constraintDate ?? null,
      predecessors: a.predecessors,
      successors:   a.successors,
      taskType:     a.taskType ?? null,
    };
  });
}
