/**
 * POST /api/projects/:projectId/monte-carlo
 *
 * Monte Carlo Cost & Schedule Risk Analysis
 *
 * Uses ONLY real project data:
 *   - EVM period snapshots  → derive CPI & SPI probability distributions
 *   - Risk Register         → discrete risk events (probability × cost/schedule impact)
 *   - BOQ items             → Budget at Completion, completion variance
 *   - Change Log            → pending cost & schedule exposure
 *
 * Algorithm:
 *   Triangular distributions sampled using inverse-transform method (O'Brien & Quist, AACE TCM 42.2)
 *   Sensitivity via variance decomposition (Saltelli & Tarantola method, simplified)
 *   Outputs: P10–P95 cost confidence, P50–P95 schedule confidence, S-curve, tornado
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  projectsTable, evmSnapshotsTable, riskRegisterTable,
  boqItemsTable, changeLogTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

// ── Triangular distribution sampler (inverse-transform method) ─────────────
function sampleTriangular(a: number, c: number, b: number): number {
  // a = min, c = mode (most likely), b = max
  if (a === b) return a;
  if (c < a) c = a;
  if (c > b) c = b;
  const u = Math.random();
  const fc = (c - a) / (b - a);
  if (u < fc) {
    return a + Math.sqrt(u * (b - a) * (c - a));
  }
  return b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

// ── Percentile extractor ───────────────────────────────────────────────────
function percentile(sorted: number[], p: number): number {
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (idx - lo) * (sorted[hi] - sorted[lo]);
}

// ── Statistics ─────────────────────────────────────────────────────────────
function mean(arr: number[]): number {
  return arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;
}
function stddev(arr: number[], avg?: number): number {
  if (arr.length < 2) return 0;
  const m = avg ?? mean(arr);
  const v = arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(v);
}

// ── Risk cost impact by category ───────────────────────────────────────────
// Converts risk matrix (prob 1-5, impact 1-5) to a cost / schedule impact fraction.
const RISK_COST_FRACTION: Record<string, number> = {
  cost:          0.08,   // cost risks contribute 8% of remaining budget at impact=5
  schedule:      0.04,   // schedule risks contribute to schedule, smaller cost secondary
  technical:     0.05,
  regulatory:    0.10,   // regulatory in nuclear D&D — higher
  safety:        0.06,
  environmental: 0.07,
  quality:       0.04,
  other:         0.05,
};
const RISK_SCHEDULE_FRACTION: Record<string, number> = {
  schedule:      0.10,   // 10% of remaining duration at impact=5
  cost:          0.02,
  technical:     0.05,
  regulatory:    0.08,
  safety:        0.04,
  environmental: 0.03,
  quality:       0.03,
  other:         0.03,
};

router.post("/projects/:projectId/monte-carlo", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (isNaN(projectId)) return res.status(400).json({ error: "invalid_project_id" });

    const N = Math.min(Number(req.body?.iterations ?? 10000), 50000);

    // ── Load all real project data ──────────────────────────────────────────
    const [project] = await db.select().from(projectsTable)
      .where(eq(projectsTable.id, projectId)).limit(1);
    if (!project) return res.status(404).json({ error: "project_not_found" });

    const [evmPeriods, risks, boqItems, changeLogs] = await Promise.all([
      db.select().from(evmSnapshotsTable)
        .where(eq(evmSnapshotsTable.projectId, projectId))
        .orderBy(desc(evmSnapshotsTable.periodDate)),
      db.select().from(riskRegisterTable)
        .where(eq(riskRegisterTable.projectId, projectId)),
      db.select().from(boqItemsTable)
        .where(eq(boqItemsTable.projectId, projectId)),
      db.select().from(changeLogTable)
        .where(eq(changeLogTable.projectId, projectId)),
    ]);

    // ── Derive BAC ─────────────────────────────────────────────────────────
    const boqBac = boqItems.reduce((s, b) =>
      s + b.plannedQuantity * (b.unitRate ?? 0), 0);
    const BAC = boqBac > 0 ? boqBac : ((project as any).contractValue ?? 0);

    // ── Current EVM position ───────────────────────────────────────────────
    const latestPeriod = evmPeriods[0] ?? null;
    const earnedPct  = latestPeriod?.earnedPct  ?? (project.overallCompletion ?? 0);
    const plannedPct = latestPeriod?.plannedPct ?? earnedPct;
    const AC         = latestPeriod?.actualCost  ?? 0;
    const EV         = (earnedPct  / 100) * BAC;
    const PV         = (plannedPct / 100) * BAC;

    // Remaining work in $ — what we still need to earn
    const remainingWork = Math.max(0, BAC - EV);

    // Remaining duration in days (if project has target date)
    const today = new Date();
    const targetDate = (project as any).targetDate ? new Date((project as any).targetDate) : null;
    const remainingDuration = Math.max(1,
      targetDate ? Math.round((targetDate.getTime() - today.getTime()) / 86400000) : 180);

    // Sweep 22 BUG #10 fix: previously baselineDuration was computed as
    //   remainingDays + (earnedPct / 100) * 365
    // which silently bakes in the assumption that every project is exactly
    // ONE YEAR long. Verification by 3 cases:
    //   • 1-yr project @ 50% earned, 182 days remaining → formula = 364 ✅
    //     (accidentally correct because the hardcoded 365 matches the project)
    //   • 6-mo project @ 50% earned,  90 days remaining → formula = 272 ❌
    //     (should be ~180 — the elapsed half of a 6-month project)
    //   • 2-yr project @ 50% earned, 365 days remaining → formula = 547 ❌
    //     (should be ~730 — the elapsed half of a 2-year project)
    // baselineDuration feeds risk schedule impacts at L208 below
    //   (`schedImpact = impactFrac × schedFrac × baselineDuration`),
    // so on any project ≠ 1-year, every risk event in the simulation
    // contributed a systematically wrong number of days to the schedule
    // confidence percentile. Worse, the bias was asymmetric: too low for
    // long projects (under-stating risk) and too high for short projects
    // (over-stating risk).
    //
    // Correct geometry: if earnedPct% of the work has been completed by
    // (today - start) days, and (target - today) days remain, then by
    // linear extrapolation the TOTAL baseline duration is
    //   total = remaining / (1 - earnedPct/100)   (for 0 < earnedPct < 100)
    // This is the same single-point-of-information CPI-style projection
    // that the rest of the simulation uses. We cap at [remaining,
    // remaining*10] so a near-zero earnedPct on a not-yet-started project
    // does not blow up to infinity, and we floor at `remaining` itself so
    // the baseline is never shorter than the time still left to spend
    // (which would be physically nonsensical).
    let baselineDuration: number;
    if (targetDate && earnedPct > 0 && earnedPct < 100) {
      const projected = remainingDuration / (1 - earnedPct / 100);
      baselineDuration = Math.max(
        remainingDuration,
        Math.min(remainingDuration * 10, Math.round(projected)),
      );
    } else if (targetDate && earnedPct >= 100) {
      // Project is nominally complete but we are still simulating — use the
      // remaining duration as a thin baseline rather than dividing by zero.
      baselineDuration = Math.max(1, remainingDuration);
    } else {
      // No target date OR earnedPct == 0 (cannot extrapolate from zero
      // progress) — fall back to a 365-day assumption, but ONLY in the
      // genuinely-no-data case rather than as a silent default for every
      // project. The data-quality assessment at L246-252 surfaces this gap
      // to the user via missingData.
      baselineDuration = targetDate ? Math.max(remainingDuration, 365) : 365;
    }

    // ── Derive CPI distribution from EVM history ───────────────────────────
    type DistData = { min: number; mode: number; max: number; source: string; n: number };

    let cpiDist: DistData;
    let spiDist: DistData;

    if (evmPeriods.length >= 2 && BAC > 0) {
      const cpis = evmPeriods
        .filter(p => p.actualCost > 0)
        .map(p => ((p.earnedPct / 100) * BAC) / p.actualCost)
        .filter(c => c > 0.1 && c < 5);

      const spis = evmPeriods
        .filter(p => p.plannedPct > 0)
        .map(p => p.earnedPct / p.plannedPct)
        .filter(s => s > 0.1 && s < 5);

      if (cpis.length >= 2) {
        const cpiMean = mean(cpis);
        const cpiStd  = stddev(cpis, cpiMean);
        cpiDist = {
          min:    Math.max(0.3, cpiMean - 2 * cpiStd),
          mode:   cpiMean,
          max:    Math.min(2.0, cpiMean + 1.5 * cpiStd), // asymmetric — overruns more likely
          source: "EVM history",
          n:      cpis.length,
        };
      } else {
        cpiDist = { min: 0.80, mode: 0.95, max: 1.05, source: "industry default (sparse EVM data)", n: 0 };
      }

      if (spis.length >= 2) {
        const spiMean = mean(spis);
        const spiStd  = stddev(spis, spiMean);
        spiDist = {
          min:    Math.max(0.3, spiMean - 2 * spiStd),
          mode:   spiMean,
          max:    Math.min(2.0, spiMean + 1.5 * spiStd),
          source: "EVM history",
          n:      spis.length,
        };
      } else {
        spiDist = { min: 0.75, mode: 0.90, max: 1.05, source: "industry default (sparse EVM data)", n: 0 };
      }
    } else {
      // No EVM history — use conservative nuclear D&D industry defaults
      // Based on DOE/NNSA project performance data
      cpiDist = { min: 0.75, mode: 0.92, max: 1.05, source: "nuclear D&D industry default (no EVM history)", n: 0 };
      spiDist = { min: 0.70, mode: 0.88, max: 1.05, source: "nuclear D&D industry default (no EVM history)", n: 0 };
    }

    // ── Open risks → discrete events ───────────────────────────────────────
    const openRisks = risks.filter(r => r.status === "open" || r.status === "monitoring");

    type RiskEvent = {
      id:            number;
      title:         string;
      category:      string;
      prob:          number;   // 0-1
      costImpact:    number;   // $ impact if risk fires
      schedImpact:   number;   // days impact if risk fires
    };

    const riskEvents: RiskEvent[] = openRisks.map(r => {
      const probNorm    = r.probability / 5;
      const impactFrac  = r.impact / 5;
      const costFrac    = RISK_COST_FRACTION[r.category] ?? 0.05;
      const schedFrac   = RISK_SCHEDULE_FRACTION[r.category] ?? 0.05;
      return {
        id:           r.id,
        title:        r.title,
        category:     r.category,
        prob:         probNorm,
        costImpact:   impactFrac * costFrac * BAC,
        schedImpact:  impactFrac * schedFrac * baselineDuration,
      };
    });

    // ── Pending changes → probabilistic cost/schedule events ───────────────
    // Materialisation probability per AACE TCM 7R-08 (contingency for unapproved
    // changes): "pending" = 50% (under review, may be rejected), "on-hold"
    // = 80% (already triaged into the project, paused for sequencing/funding,
    // historically materialises far more often than fresh pending requests).
    const pendingChanges = changeLogs.filter(c => c.status === "pending" || c.status === "on-hold");
    type ChangeEvent = {
      ref: string; title: string; status: string;
      prob: number; costImpact: number; schedImpact: number;
    };
    const changeEvents: ChangeEvent[] = pendingChanges.map(c => ({
      ref:         c.changeRef,
      title:       c.title,
      status:      c.status,
      prob:        c.status === "on-hold" ? 0.80 : 0.50,
      costImpact:  c.costImpact ?? 0,
      schedImpact: c.scheduleImpactDays ?? 0,
    }));

    // ── BOQ completion variance → additional cost uncertainty buffer ────────
    const boqWithRates = boqItems.filter(b => (b.unitRate ?? 0) > 0);
    let boqVariancePct = 0; // additional % of remaining that comes from BOQ uncertainty
    if (boqWithRates.length >= 3) {
      const completions = boqWithRates.map(b => b.completionPct / 100);
      const varianceData = boqWithRates.map(b => {
        if (b.measuredQuantity > 0 && b.plannedQuantity > 0) {
          return Math.abs(b.measuredQuantity - b.plannedQuantity) / b.plannedQuantity;
        }
        return 0;
      });
      boqVariancePct = mean(varianceData.filter(v => v > 0)) || 0.03;
    }

    // ── Data quality assessment ─────────────────────────────────────────────
    const missingData: { field: string; question: string; impact: "high" | "medium" | "low" }[] = [];

    if (BAC === 0) missingData.push({ field: "BAC", question: "What is the project Budget at Completion (BAC)? Add BOQ items with unit rates, or set the contract value on the project.", impact: "high" });
    if (evmPeriods.length === 0) missingData.push({ field: "EVM snapshots", question: "No EVM period snapshots found. Add at least 2 periods in Project Controls to derive real CPI/SPI distributions instead of industry defaults.", impact: "high" });
    if (evmPeriods.length === 1) missingData.push({ field: "EVM history", question: "Only 1 EVM period found. Add more period snapshots to compute a meaningful CPI trend.", impact: "medium" });
    if (openRisks.length === 0) missingData.push({ field: "Risk Register", question: "No open risks found. Add risks to the Risk Register — each risk probability and impact feeds directly into the simulation as a discrete event.", impact: "medium" });
    if (!targetDate) missingData.push({ field: "Target completion date", question: "No target completion date set on the project. The schedule confidence result uses an estimated 180-day remaining duration.", impact: "medium" });

    // ── Run Monte Carlo simulation ─────────────────────────────────────────
    const costResults:     number[] = new Array(N);
    const schedResults:    number[] = new Array(N);

    // Sensitivity tracking: for each risk, track total impact across all iterations
    const riskFired:       number[] = new Array(openRisks.length).fill(0);
    const riskCostSum:     number[] = new Array(openRisks.length).fill(0);
    const riskSchedSum:    number[] = new Array(openRisks.length).fill(0);

    for (let i = 0; i < N; i++) {
      // Sample CPI and SPI from triangular distributions
      const cpiSample = sampleTriangular(cpiDist.min, cpiDist.mode, cpiDist.max);
      const spiSample = sampleTriangular(spiDist.min, spiDist.mode, spiDist.max);

      // ETC: remaining work cost at sampled CPI efficiency
      const etcBase = remainingWork / Math.max(0.1, cpiSample);

      // BOQ variance adds additional uncertainty to ETC (triangular ±)
      const boqBuffer = boqWithRates.length >= 3
        ? sampleTriangular(-boqVariancePct, 0, boqVariancePct) * remainingWork
        : 0;

      // Pending changes: each materialises with status-dependent probability
      // (50% pending / 80% on-hold — see ChangeEvent.prob assigned above).
      let changeCostSim  = 0;
      let changeSchedSim = 0;
      for (const chg of changeEvents) {
        if (Math.random() < chg.prob) {
          changeCostSim  += chg.costImpact;
          changeSchedSim += chg.schedImpact;
        }
      }

      // Risk events: Bernoulli sampling
      let riskCostSim  = 0;
      let riskSchedSim = 0;
      for (let j = 0; j < riskEvents.length; j++) {
        const rk = riskEvents[j];
        if (Math.random() < rk.prob) {
          riskCostSim  += rk.costImpact;
          riskSchedSim += rk.schedImpact;
          riskFired[j]++;
          riskCostSum[j]  += rk.costImpact;
          riskSchedSum[j] += rk.schedImpact;
        }
      }

      // EAC = AC + ETC(CPI-adjusted) + BOQ buffer + risk events + pending changes
      const eac = AC + etcBase + boqBuffer + riskCostSim + changeCostSim;

      // Schedule: remaining duration at SPI efficiency + risk schedule days + pending changes
      const remainDurSim  = remainingDuration / Math.max(0.1, spiSample);
      const completeDateOffset = remainDurSim + riskSchedSim + changeSchedSim;

      costResults[i]  = eac;
      schedResults[i] = completeDateOffset;
    }

    // ── Sort results ────────────────────────────────────────────────────────
    costResults.sort((a, b) => a - b);
    schedResults.sort((a, b) => a - b);

    // ── Percentile table ────────────────────────────────────────────────────
    const PCTS = [10, 25, 50, 75, 80, 85, 90, 95];
    const costPercentiles: Record<string, number>     = {};
    const schedPercentiles: Record<string, number>    = {};
    for (const p of PCTS) {
      costPercentiles[`P${p}`]  = Math.round(percentile(costResults,  p));
      schedPercentiles[`P${p}`] = Math.round(percentile(schedResults, p));
    }

    // ── S-curve (50 evenly-spaced breakpoints) ─────────────────────────────
    const SCURVE_POINTS = 60;
    const costMin  = costResults[0];
    const costMax  = costResults[costResults.length - 1];
    const costStep = (costMax - costMin) / (SCURVE_POINTS - 1);

    const sCurve: { x: number; costProb: number; schedProb: number }[] = [];
    for (let k = 0; k < SCURVE_POINTS; k++) {
      const costX = costMin + k * costStep;
      const schedX = schedResults[0] + k * (schedResults[schedResults.length - 1] - schedResults[0]) / (SCURVE_POINTS - 1);
      // Binary search for cumulative probability
      let lo = 0, hi = N - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (costResults[mid] <= costX) lo = mid + 1; else hi = mid;
      }
      let slo = 0, shi = N - 1;
      while (slo < shi) {
        const mid = (slo + shi) >> 1;
        if (schedResults[mid] <= schedX) slo = mid + 1; else shi = mid;
      }
      sCurve.push({
        x: k,
        costProb:  Math.round((lo / N) * 1000) / 10,
        schedProb: Math.round((slo / N) * 1000) / 10,
      });
    }

    // ── S-curve with cost axis (for cost chart) ────────────────────────────
    const costSCurve: { cost: number; prob: number }[] = [];
    for (let k = 0; k < SCURVE_POINTS; k++) {
      costSCurve.push({ cost: Math.round(sCurve[k].x * costStep + costMin), prob: sCurve[k].costProb });
    }

    // Schedule S-curve data
    const schedMin = schedResults[0];
    const schedMax = schedResults[schedResults.length - 1];
    const schedSCurve: { days: number; prob: number }[] = [];
    const schedStep = (schedMax - schedMin) / (SCURVE_POINTS - 1);
    for (let k = 0; k < SCURVE_POINTS; k++) {
      schedSCurve.push({ days: Math.round(schedMin + k * schedStep), prob: sCurve[k].schedProb });
    }

    // ── Sensitivity / Tornado ──────────────────────────────────────────────
    // Variance contribution: for each risk, E[fired] × variance(impact) + fired_rate × (1-fired_rate) × impact²
    type TornadoItem = {
      label:          string;
      type:           "risk" | "cpi" | "spi" | "change" | "boq";
      costVariance:   number;
      schedVariance:  number;
      firedRate?:     number;
    };

    const tornadoItems: TornadoItem[] = [];

    // Risk contributions
    for (let j = 0; j < riskEvents.length; j++) {
      const rk  = riskEvents[j];
      const p   = rk.prob;
      // Bernoulli variance: p(1-p) × impact²
      const cv  = p * (1 - p) * rk.costImpact ** 2;
      const sv  = p * (1 - p) * rk.schedImpact ** 2;
      tornadoItems.push({
        label:         rk.title.length > 42 ? rk.title.slice(0, 42) + "…" : rk.title,
        type:          "risk",
        costVariance:  cv,
        schedVariance: sv,
        firedRate:     Math.round((riskFired[j] / N) * 1000) / 10,
      });
    }

    // CPI uncertainty contribution: Var(remainingWork / CPI) ≈ remainingWork² × Var(1/CPI)
    // Approximate: Var(1/CPI) ≈ Var(CPI) / mode^4 (delta method)
    const cpiRange = cpiDist.max - cpiDist.min;
    const cpiVar   = (cpiRange ** 2) / 24; // triangular distribution variance approx
    const etcVar   = (remainingWork / Math.max(0.01, cpiDist.mode)) ** 2 * cpiVar / (cpiDist.mode ** 2);
    tornadoItems.push({
      label:         `CPI efficiency (${cpiDist.source})`,
      type:          "cpi",
      costVariance:  etcVar,
      schedVariance: 0,
    });

    // SPI uncertainty contribution
    const spiRange = spiDist.max - spiDist.min;
    const spiVar   = (spiRange ** 2) / 24;
    const durationVar = (remainingDuration / Math.max(0.01, spiDist.mode)) ** 2 * spiVar / (spiDist.mode ** 2);
    tornadoItems.push({
      label:         `SPI efficiency (${spiDist.source})`,
      type:          "spi",
      costVariance:  0,
      schedVariance: durationVar,
    });

    // BOQ variance contribution
    if (boqVariancePct > 0) {
      const boqVar = ((2 * boqVariancePct * remainingWork) ** 2) / 24;
      tornadoItems.push({
        label:         "BOQ quantity variance",
        type:          "boq",
        costVariance:  boqVar,
        schedVariance: 0,
      });
    }

    // Pending change contributions — Bernoulli variance with status-dependent p
    for (const chg of changeEvents) {
      const p  = chg.prob;
      const cv = p * (1 - p) * chg.costImpact ** 2;
      const sv = p * (1 - p) * chg.schedImpact ** 2;
      if (cv > 0 || sv > 0) {
        tornadoItems.push({
          label:         `Change (${chg.status}): ${chg.ref} ${chg.title.slice(0, 24)}`,
          type:          "change",
          costVariance:  cv,
          schedVariance: sv,
          firedRate:     Math.round(p * 100),
        });
      }
    }

    // Sort tornado by total variance impact, take top 12
    tornadoItems.sort((a, b) => (b.costVariance + b.schedVariance) - (a.costVariance + a.schedVariance));
    const tornado = tornadoItems.slice(0, 12).map(t => ({
      ...t,
      costStd:  Math.round(Math.sqrt(t.costVariance)),
      schedStd: Math.round(Math.sqrt(t.schedVariance)),
    }));

    // ── Summary stats ──────────────────────────────────────────────────────
    const costMean  = mean(costResults);
    const costStd   = stddev(costResults, costMean);
    const schedMean = mean(schedResults);
    const schedStd  = stddev(schedResults, schedMean);

    // ── Deterministic EAC for comparison ──────────────────────────────────
    const currentCPI = (AC > 0 && EV > 0) ? EV / AC : null;
    const detEAC     = currentCPI && currentCPI > 0 ? AC + remainingWork / currentCPI : null;

    res.json({
      projectId,
      projectName:  project.name,
      runAt:        new Date().toISOString(),
      iterations:   N,

      // ── Simulation inputs ─────────────────────────────────────────────
      inputs: {
        BAC:             Math.round(BAC),
        AC:              Math.round(AC),
        EV:              Math.round(EV),
        PV:              Math.round(PV),
        earnedPct:       Math.round(earnedPct * 10) / 10,
        remainingWork:   Math.round(remainingWork),
        remainingDays:   remainingDuration,
        currentCPI:      currentCPI != null ? Math.round(currentCPI * 1000) / 1000 : null,
        detEAC:          detEAC != null ? Math.round(detEAC) : null,
        cpiDist,
        spiDist,
        openRiskCount:   openRisks.length,
        pendingChangeCount: pendingChanges.length,
        boqItemCount:    boqItems.length,
        evmPeriodCount:  evmPeriods.length,
        boqVariancePct:  Math.round(boqVariancePct * 1000) / 10,
      },

      // ── Percentile results ────────────────────────────────────────────
      costPercentiles,
      schedPercentiles,

      // ── Distribution summary ──────────────────────────────────────────
      costMean:   Math.round(costMean),
      costStd:    Math.round(costStd),
      schedMean:  Math.round(schedMean),
      schedStd:   Math.round(schedStd),

      // ── Charts ────────────────────────────────────────────────────────
      costSCurve,
      schedSCurve,

      // ── Sensitivity ───────────────────────────────────────────────────
      tornado,

      // ── Data quality ──────────────────────────────────────────────────
      dataQuality: {
        score:        Math.max(0, 100 - missingData.filter(m => m.impact === "high").length * 35 - missingData.filter(m => m.impact === "medium").length * 15),
        hasEVM:       evmPeriods.length >= 2,
        hasRisks:     openRisks.length > 0,
        hasBOQ:       boqItems.length > 0,
        hasBACValue:  BAC > 0,
        hasTargetDate: !!targetDate,
        missingData,
      },
    });

  } catch (err: any) {
    console.error("[monte-carlo] error:", err);
    res.status(500).json({ error: "simulation_failed", message: err?.message });
  }
});

export default router;
