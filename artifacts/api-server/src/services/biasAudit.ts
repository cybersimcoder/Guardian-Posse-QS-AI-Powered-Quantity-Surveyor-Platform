// ─────────────────────────────────────────────────────────────────────────────
//  Sovereign144 — LL144 / Uniform Guidelines bias audit math.
//
//  Pure, deterministic, no I/O. Every function is the textbook form of the
//  statistic cited in the legal page (NYC Local Law 144, 29 CFR 1607 four-
//  fifths rule, Fisher's exact for small N). Routes/services compose these
//  into a tenant-facing report; the math itself stays here so it can be
//  audited and unit-tested in isolation.
//
//  Why these specific statistics:
//  • Selection rate by group  — LL144 §5-301(b) requires reporting selection
//    rate for each demographic category for every selection stage.
//  • Impact ratio + 4/5ths    — Uniform Guidelines on Employee Selection
//    Procedures, 29 CFR 1607.4(D): "A selection rate for any race, sex, or
//    ethnic group which is less than four-fifths (4/5) (or eighty percent)
//    of the rate for the group with the highest rate will generally be
//    regarded by the Federal enforcement agencies as evidence of adverse
//    impact." LL144 §5-301(b)(2) imports this same threshold.
//  • Scored rate              — LL144 §5-301(b)(1) explicitly requires
//    reporting the average score by category for AEDTs that produce a
//    numeric output (scoutScoring.ts produces exactly that).
//  • Fisher's exact           — when any cell N is small, the χ² test the
//    Uniform Guidelines suggests becomes unreliable. Fisher's exact is the
//    standard small-sample replacement (Agresti, "Categorical Data
//    Analysis", 3rd ed., §3.5.1).
//  • Sensitivity gap          — actionable counterpart to the ratio: how
//    many additional selections from the disadvantaged group would the
//    employer need to push the ratio back above 0.80. Not an LL144
//    requirement; included because it's what an auditor actually asks.
// ─────────────────────────────────────────────────────────────────────────────

/** The four protected categories LL144 §5-301(b)(1) enumerates by reference
 *  to EEOC EEO-1 categories. We accept the EEO-1 short codes verbatim so the
 *  output report can be ingested by a third-party auditor's tooling without
 *  translation. Intersectional categories (e.g. "hispanic_female") are
 *  encoded by the caller — this module is agnostic about how groups are
 *  named beyond requiring a stable string key per group. */
export type GroupKey = string;

/** Per-group counts at a single stage. `n` = total people in the group who
 *  were eligible at this stage; `selected` = those who advanced to the next
 *  stage (or were hired, for the final stage). Both are integers; callers
 *  must coerce. */
export interface GroupCount {
  n: number;
  selected: number;
}

/** The Uniform Guidelines four-fifths threshold. Constants in this module
 *  match the legal text exactly — do not parameterize them. If LL144 or
 *  29 CFR 1607.4(D) change, that is a deliberate audit event, not a
 *  configuration tweak. */
export const FOUR_FIFTHS_THRESHOLD = 0.8;

/** Minimum group N below which the four-fifths comparison is statistically
 *  unstable. LL144 §5-301(c) lets you suppress categories with fewer than
 *  2 % of the total OR fewer than this many people; we surface the flag and
 *  let the auditor decide. */
export const SMALL_SAMPLE_THRESHOLD = 30;

/** ─────────────── Selection rate ─────────────────────────────────────────
 *  rate = selected / n.  Returns null when n=0 so the report can render "—"
 *  rather than a misleading 0%. */
export function selectionRate(g: GroupCount): number | null {
  if (g.n <= 0) return null;
  return g.selected / g.n;
}

/** Map of group → selection rate (null when N=0). */
export function selectionRateByGroup(
  groups: Record<GroupKey, GroupCount>,
): Record<GroupKey, number | null> {
  const out: Record<GroupKey, number | null> = {};
  for (const [k, v] of Object.entries(groups)) {
    out[k] = selectionRate(v);
  }
  return out;
}

/** ─────────────── Impact ratio + 4/5ths flag ─────────────────────────────
 *  Per 29 CFR 1607.4(D): denominator is the group with the *highest*
 *  selection rate. We exclude groups with N=0 entirely so a missing
 *  category doesn't synthesize a 0 % rate and force a false flag.
 *
 *  Returns the worst-case ratio (min rate / max rate) and the per-group
 *  ratio relative to the reference (highest-rate) group. `flagged` mirrors
 *  the Uniform Guidelines language: a category is "flagged" when its
 *  ratio < 4/5 *and* the comparison is not suppressed for small-N. */
export interface ImpactReport {
  referenceGroup: GroupKey | null;
  referenceRate: number | null;
  worstRatio: number | null;
  /** Per-group: ratio vs the reference, plus the flag the Uniform
   *  Guidelines would draw. `null` ratio when the group has N=0. */
  perGroup: Record<GroupKey, {
    ratio: number | null;
    flagged: boolean;
    smallSample: boolean;
  }>;
}

export function impactRatio(
  groups: Record<GroupKey, GroupCount>,
): ImpactReport {
  // Compute rates; drop groups with N=0 from the reference search but keep
  // them in the per-group output so the report still names every category.
  const rates: Array<[GroupKey, number, GroupCount]> = [];
  for (const [k, v] of Object.entries(groups)) {
    if (v.n > 0) rates.push([k, v.selected / v.n, v]);
  }
  if (rates.length === 0) {
    return { referenceGroup: null, referenceRate: null, worstRatio: null, perGroup: {} };
  }
  // Reference = highest selection rate. Ties broken by alphabetical key for
  // determinism (a flipping reference between runs would be confusing).
  rates.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const [refKey, refRate] = rates[0];
  let worst: number | null = null;
  const perGroup: ImpactReport["perGroup"] = {};
  for (const [k, v] of Object.entries(groups)) {
    if (v.n === 0) {
      perGroup[k] = { ratio: null, flagged: false, smallSample: true };
      continue;
    }
    const rate = v.selected / v.n;
    const ratio = refRate > 0 ? rate / refRate : 1;
    const smallSample = v.n < SMALL_SAMPLE_THRESHOLD;
    // Suppress the flag when the group is below the small-sample
    // threshold — the Uniform Guidelines explicitly note that small-N
    // ratios are not by themselves evidence of adverse impact.
    const flagged = ratio < FOUR_FIFTHS_THRESHOLD && !smallSample;
    perGroup[k] = {
      ratio: Math.round(ratio * 1000) / 1000,
      flagged,
      smallSample,
    };
    if (worst === null || ratio < worst) worst = ratio;
  }
  return {
    referenceGroup: refKey,
    referenceRate: Math.round(refRate * 1000) / 1000,
    worstRatio: worst === null ? null : Math.round(worst * 1000) / 1000,
    perGroup,
  };
}

/** ─────────────── Sensitivity gap ────────────────────────────────────────
 *  For each flagged group: how many *additional* selections would lift its
 *  ratio back to 4/5ths, holding the reference group's rate fixed and
 *  assuming the added selections come from the group's existing N? Returns
 *  ceil((0.8 × refRate × n) − selected). Negative results clamp to 0.
 *
 *  This is the most useful number for an auditor's "what would it take to
 *  close the gap" question and is not itself an LL144 reporting field. */
export function sensitivityGap(
  groups: Record<GroupKey, GroupCount>,
): Record<GroupKey, number> {
  const impact = impactRatio(groups);
  const out: Record<GroupKey, number> = {};
  if (impact.referenceRate === null) return out;
  for (const [k, v] of Object.entries(groups)) {
    if (v.n === 0) { out[k] = 0; continue; }
    const target = FOUR_FIFTHS_THRESHOLD * impact.referenceRate * v.n;
    const additional = Math.max(0, Math.ceil(target - v.selected));
    out[k] = additional;
  }
  return out;
}

/** ─────────────── Average scored rate by group ───────────────────────────
 *  LL144 §5-301(b)(1) requires reporting "average score" by category for
 *  AEDTs that produce a numeric output. We expose a thin helper because
 *  callers will already have a per-contact score array. Returns null when
 *  scores is empty so the report renders "—" not "0.00". */
export function averageScoreByGroup(
  scoresByGroup: Record<GroupKey, number[]>,
): Record<GroupKey, { mean: number | null; n: number }> {
  const out: Record<GroupKey, { mean: number | null; n: number }> = {};
  for (const [k, arr] of Object.entries(scoresByGroup)) {
    if (arr.length === 0) { out[k] = { mean: null, n: 0 }; continue; }
    let sum = 0;
    for (const x of arr) sum += x;
    out[k] = { mean: Math.round((sum / arr.length) * 100) / 100, n: arr.length };
  }
  return out;
}

/** ─────────────── Fisher's exact (two-sided) ─────────────────────────────
 *  Two-by-two contingency:
 *      |  selected  |  not        |
 *    A |     a      |     b       |   nA = a+b
 *    B |     c      |     d       |   nB = c+d
 *
 *  Returns the two-sided p-value via summing all tables with hypergeometric
 *  probability ≤ the observed table's, conditional on the row & column
 *  totals (Agresti §3.5.1, exact two-sided). Cap N (a+b+c+d) at
 *  MAX_FISHER_N: for huge samples the chi-squared test is appropriate and
 *  cheaper. We don't pull in a Big-Number lib because for plausible
 *  recruiting volumes (N ≤ a few thousand) double-precision log-factorial
 *  is stable enough — see `logFactorial` below. */
const MAX_FISHER_N = 20000;

const LOG_FACT_CACHE: number[] = [0, 0];
function logFactorial(n: number): number {
  if (n < LOG_FACT_CACHE.length) return LOG_FACT_CACHE[n];
  // Fill cache up to n. logΓ(n+1) = logΓ(n) + log(n).
  for (let i = LOG_FACT_CACHE.length; i <= n; i++) {
    LOG_FACT_CACHE.push(LOG_FACT_CACHE[i - 1] + Math.log(i));
  }
  return LOG_FACT_CACHE[n];
}

function logHypergeom(a: number, b: number, c: number, d: number): number {
  const nA = a + b, nB = c + d, n1 = a + c, n2 = b + d, n = nA + nB;
  return (
    logFactorial(nA) + logFactorial(nB) + logFactorial(n1) + logFactorial(n2)
    - logFactorial(n) - logFactorial(a) - logFactorial(b) - logFactorial(c) - logFactorial(d)
  );
}

export function fishersExactTwoSided(a: number, b: number, c: number, d: number): {
  pValue: number | null;
  note?: string;
} {
  const n = a + b + c + d;
  if (n === 0) return { pValue: null, note: "empty_contingency" };
  if (a < 0 || b < 0 || c < 0 || d < 0) return { pValue: null, note: "negative_count" };
  if (n > MAX_FISHER_N) {
    return { pValue: null, note: `n_exceeds_${MAX_FISHER_N}_use_chi_squared` };
  }
  const nA = a + b, n1 = a + c;
  const logObs = logHypergeom(a, b, c, d);
  // Hypergeometric support for cell `a`, given fixed margins (nA, nB, n1, n2):
  //   aMin = max(0, n1 - n2) = max(0, nA + n1 - n)
  //   aMax = min(n1, nA)
  // The earlier form `max(0, n1 - nA)` was wrong on its face — it's only
  // correct when n2 ≥ nA, which is *not* the common case (reference group
  // bigger than candidate group). The dX < 0 guard inside the loop saved
  // the result, but the loop also iterated invalid rows for nothing.
  // Architect-flagged 2026-05; regression test in biasAudit.test.ts covers
  // the n1 > nA margin where the old formula could exclude the observed
  // table if the guard were ever removed.
  const aMin = Math.max(0, nA + n1 - n);
  const aMax = Math.min(n1, nA);
  let pSum = 0;
  // Sum probabilities of tables at least as extreme as observed.
  // 1e-12 slack on the log keeps the observed cell from being excluded by
  // floating-point drift when logP and logObs are mathematically equal.
  for (let x = aMin; x <= aMax; x++) {
    const bX = nA - x;
    const cX = n1 - x;
    const dX = n - nA - cX;
    // Defense in depth: bounds should make these nonnegative already.
    if (bX < 0 || cX < 0 || dX < 0) continue;
    const logP = logHypergeom(x, bX, cX, dX);
    if (logP <= logObs + 1e-12) pSum += Math.exp(logP);
  }
  // Clamp to [0,1] — accumulated floating error can push slightly above 1.
  const p = Math.min(1, Math.max(0, pSum));
  return { pValue: Math.round(p * 10000) / 10000 };
}

/** ─────────────── Composite audit report ────────────────────────────────
 *  One call → the full LL144 §5-301(b) shape, augmented with sensitivity
 *  gaps and per-group Fisher exact p-values vs the reference group. The
 *  shape matches what an independent auditor's tooling would consume; we
 *  intentionally do NOT redact small-N rows (LL144 redaction is the
 *  *deploying employer's* call, not ours — we surface `smallSample: true`
 *  and let them decide). */
export interface AuditReport {
  /** ISO-8601 window the report covers. `null` end means "as of now". */
  windowStart: string;
  windowEnd: string | null;
  /** Stage label this slice represents (e.g. "screen → contacted",
   *  "interview → offer", "overall"). */
  stage: string;
  /** Raw counts per group, exactly as fed in. */
  counts: Record<GroupKey, GroupCount>;
  /** rate = selected/n. */
  selectionRates: Record<GroupKey, number | null>;
  /** 4/5ths analysis + per-group flags. */
  impact: ImpactReport;
  /** Per-flagged-group: how many extra selections close the gap. */
  sensitivity: Record<GroupKey, number>;
  /** Average AEDT score per group (LL144 §5-301(b)(1)). */
  scoredRate: Record<GroupKey, { mean: number | null; n: number }>;
  /** Per-group Fisher exact p-value vs the reference group. Null when
   *  the reference is undefined or N exceeds MAX_FISHER_N. */
  fishersExact: Record<GroupKey, { pValue: number | null; note?: string }>;
  /** Anything the math wants to surface to the auditor — empty when
   *  nothing notable. */
  notes: string[];
}

export function generateAuditReport(input: {
  windowStart: string;
  windowEnd: string | null;
  stage: string;
  counts: Record<GroupKey, GroupCount>;
  scoresByGroup?: Record<GroupKey, number[]>;
}): AuditReport {
  const rates = selectionRateByGroup(input.counts);
  const impact = impactRatio(input.counts);
  const sensitivity = sensitivityGap(input.counts);
  const scoredRate = averageScoreByGroup(input.scoresByGroup ?? {});
  const fishers: AuditReport["fishersExact"] = {};
  const notes: string[] = [];

  if (impact.referenceGroup !== null) {
    const ref = input.counts[impact.referenceGroup]!;
    for (const [k, v] of Object.entries(input.counts)) {
      if (k === impact.referenceGroup) { fishers[k] = { pValue: null, note: "reference_group" }; continue; }
      const a = v.selected;
      const b = v.n - v.selected;
      const c = ref.selected;
      const d = ref.n - ref.selected;
      fishers[k] = fishersExactTwoSided(a, b, c, d);
    }
  }

  // Auditor-useful narrative notes.
  const totalN = Object.values(input.counts).reduce((s, g) => s + g.n, 0);
  if (totalN === 0) notes.push("no_observations_in_window");
  const flagged = Object.entries(impact.perGroup).filter(([, v]) => v.flagged).map(([k]) => k);
  if (flagged.length > 0) {
    notes.push(`adverse_impact_flagged:${flagged.join(",")}`);
  }
  const smallN = Object.entries(impact.perGroup)
    .filter(([k, v]) => v.smallSample && (input.counts[k]?.n ?? 0) > 0)
    .map(([k]) => k);
  if (smallN.length > 0) {
    notes.push(`small_sample_suppressed:${smallN.join(",")}`);
  }

  return {
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    stage: input.stage,
    counts: input.counts,
    selectionRates: rates,
    impact,
    sensitivity,
    scoredRate,
    fishersExact: fishers,
    notes,
  };
}
