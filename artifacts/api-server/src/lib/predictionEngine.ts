/**
 * Predictive Signals engine.
 *
 * Three deterministic agents inspect the latest project data and produce
 * forward-looking signals:
 *   • scheduleSlipAgent   — float erosion, baseline drift, CP behind plan
 *   • costForecastAgent   — CPI/SPI trend, EAC projection vs BAC
 *   • riskCrystallizationAgent — open risks likely to hit given the above
 *
 * Each agent computes the signal facts deterministically (no LLM
 * hallucination on numbers), then an optional LLM "polish" pass writes the
 * plain-English rationale + predicted impact. If the LLM call fails the
 * deterministic facts still ship — we never block a signal on prose.
 */

import { db } from "@workspace/db";
import {
  scheduleSnapshotsTable,
  scheduleActivitiesTable,
  evmSnapshotsTable,
  riskRegisterTable,
  predictiveSignalsTable,
  type PredictiveSignal,
  type InsertPredictiveSignal,
} from "@workspace/db";
import { eq, and, desc, sql } from "drizzle-orm";
import { chatWithFallback } from "./aiClient.js";

export type SignalKind = "schedule_slip" | "cost_overrun" | "risk_crystallization";
export type Severity   = "high" | "medium" | "low";
export type Confidence = "high" | "medium" | "low";

interface DraftSignal {
  kind:              SignalKind;
  agentName:         string;
  severity:          Severity;
  confidence:        Confidence;
  title:             string;
  signal:            string;
  predictedImpact:   string;
  recommendedAction: string;
  evidence:          Record<string, any>;
  dataSource:        string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Schedule-slip agent
// ─────────────────────────────────────────────────────────────────────────────
async function scheduleSlipAgent(projectId: number, snapshotId?: string | null): Promise<DraftSignal[]> {
  // Pick the snapshot to analyse: explicit one if given, else most recent for the project.
  let snapshot;
  if (snapshotId) {
    const rows = await db.select().from(scheduleSnapshotsTable).where(eq(scheduleSnapshotsTable.id, snapshotId)).limit(1);
    snapshot = rows[0];
  } else {
    const rows = await db.select().from(scheduleSnapshotsTable)
      .where(eq(scheduleSnapshotsTable.projectId, projectId))
      .orderBy(desc(scheduleSnapshotsTable.uploadedAt))
      .limit(1);
    snapshot = rows[0];
  }
  if (!snapshot) {
    return [{
      kind: "schedule_slip", agentName: "schedule",
      severity: "low", confidence: "low",
      title: "No schedule uploaded",
      signal: "No XER/Excel schedule snapshot is available for this project.",
      predictedImpact: "Schedule-slip predictions cannot be generated until a schedule is uploaded.",
      recommendedAction: "Upload a P6 XER export or Excel schedule on the Schedule Snapshot page.",
      evidence: {}, dataSource: "qs_schedule_snapshots (empty for project)",
    }];
  }

  const activities = await db.select().from(scheduleActivitiesTable)
    .where(eq(scheduleActivitiesTable.snapshotId, snapshot.id));

  if (activities.length === 0) {
    return [{
      kind: "schedule_slip", agentName: "schedule",
      severity: "low", confidence: "low",
      title: "Schedule snapshot has no activities",
      signal: `Snapshot ${snapshot.id} (${snapshot.filename}) parsed without any activity rows.`,
      predictedImpact: "Cannot analyse without activity-level data.",
      recommendedAction: "Re-upload the XER — the previous parse may have failed silently.",
      evidence: { snapshotId: snapshot.id },
      dataSource: `Snapshot ${snapshot.id}`,
    }];
  }

  const drafts: DraftSignal[] = [];
  const source = `Schedule snapshot ${snapshot.id} (${snapshot.filename}, ${activities.length} activities)`;

  // 1. Negative-float activities → already-slipping critical path.
  const negativeFloat = activities
    .filter(a => typeof a.totalFloatHours === "number" && (a.totalFloatHours ?? 0) < 0)
    .sort((a, b) => (a.totalFloatHours ?? 0) - (b.totalFloatHours ?? 0))
    .slice(0, 10);
  if (negativeFloat.length > 0) {
    const worstDays = Math.abs(Math.min(...negativeFloat.map(a => (a.totalFloatHours ?? 0) / 8)));
    drafts.push({
      kind: "schedule_slip", agentName: "schedule",
      severity: worstDays >= 10 ? "high" : worstDays >= 3 ? "medium" : "low",
      confidence: "high",
      title: `${negativeFloat.length} activity(ies) with negative float`,
      signal: `${negativeFloat.length} activity(ies) currently show negative total float. Worst is ${negativeFloat[0].taskCode} (${negativeFloat[0].taskName}) at ${((negativeFloat[0].totalFloatHours ?? 0) / 8).toFixed(1)} days of float.`,
      predictedImpact: `Project finish is likely to slip by approximately ${worstDays.toFixed(1)} working days unless the critical chain is recovered.`,
      recommendedAction: "Crash the worst-float activity, re-sequence successors, or absorb scope via concurrent work where safe.",
      evidence: { activities: negativeFloat.map(a => ({ code: a.taskCode, name: a.taskName, floatDays: ((a.totalFloatHours ?? 0) / 8) })) },
      dataSource: source,
    });
  }

  // 2. Critical-path activities behind schedule (status started but % complete trails plan).
  const cpBehind = activities.filter(a => {
    if (!a.isCritical) return false;
    if (a.pctComplete >= 100) return false;
    if (!a.startDate || !a.endDate) return false;
    // If we've passed the planned start and pct complete is low → behind.
    const today = new Date();
    const planStart = new Date(a.startDate);
    const planEnd   = new Date(a.endDate);
    if (today < planStart || today > planEnd) return false;
    const elapsedFraction = (today.getTime() - planStart.getTime()) / Math.max(1, planEnd.getTime() - planStart.getTime());
    const expectedPct = elapsedFraction * 100;
    return (a.pctComplete + 15) < expectedPct;  // 15-pt grace window
  }).slice(0, 10);
  if (cpBehind.length > 0) {
    drafts.push({
      kind: "schedule_slip", agentName: "schedule",
      severity: cpBehind.length >= 5 ? "high" : "medium",
      confidence: "medium",
      title: `${cpBehind.length} critical-path activity(ies) trailing planned progress`,
      signal: `${cpBehind.length} critical-path activity(ies) are reporting less progress than the plan curve expects.`,
      predictedImpact: "If the burn-rate gap is not closed within the next reporting period, total float will erode and downstream milestones will move right.",
      recommendedAction: "Daily look-ahead on these activities, confirm crew and material availability, and request status update from responsible parties.",
      evidence: { activities: cpBehind.map(a => ({ code: a.taskCode, name: a.taskName, pct: a.pctComplete })) },
      dataSource: source,
    });
  }

  // 3. Baseline drift — actual/forecast end pushed past baseline end.
  const drifted = activities.filter(a => {
    if (!a.baselineEndDate || !a.endDate) return false;
    return new Date(a.endDate).getTime() > new Date(a.baselineEndDate).getTime() + 86400000;  // > 1 day past baseline
  });
  if (drifted.length >= 3) {
    const totalDriftDays = drifted.reduce((sum, a) => {
      const d = (new Date(a.endDate!).getTime() - new Date(a.baselineEndDate!).getTime()) / 86400000;
      return sum + Math.max(0, d);
    }, 0);
    const avgDrift = totalDriftDays / drifted.length;
    const sample = drifted.slice(0, 5).map(a => ({ code: a.taskCode, name: a.taskName, baselineEnd: a.baselineEndDate, forecastEnd: a.endDate }));
    drafts.push({
      kind: "schedule_slip", agentName: "schedule",
      severity: avgDrift >= 14 ? "high" : avgDrift >= 5 ? "medium" : "low",
      confidence: "high",
      title: `${drifted.length} activity(ies) have drifted past baseline finish`,
      signal: `${drifted.length} activity(ies) now forecast a finish date later than their baseline finish. Average drift is ${avgDrift.toFixed(1)} calendar days.`,
      predictedImpact: `Cumulative downstream impact compounds — earliest exposed milestones in the WBS chain will likely slip by at least ${Math.ceil(avgDrift)} days.`,
      recommendedAction: "Re-baseline the affected WBS branches if drift is permanent, or document recovery in the next variance report.",
      evidence: { driftedSample: sample, totalDrifted: drifted.length, avgDriftDays: avgDrift },
      dataSource: source,
    });
  }

  // 4. Missing baseline → confidence-gating warning.
  const withBaseline = activities.filter(a => a.baselineStartDate || a.baselineEndDate).length;
  if (withBaseline / activities.length < 0.5) {
    drafts.push({
      kind: "schedule_slip", agentName: "schedule",
      severity: "low", confidence: "low",
      title: "Schedule has limited baseline coverage",
      signal: `Only ${withBaseline} of ${activities.length} activities carry baseline dates.`,
      predictedImpact: "Slip detection is degraded — drift analysis cannot fire on activities without baseline anchors.",
      recommendedAction: "Re-export the XER with the baseline projected, or attach the original baseline schedule.",
      evidence: { withBaseline, total: activities.length },
      dataSource: source,
    });
  }

  return drafts;
}

// ─────────────────────────────────────────────────────────────────────────────
// Cost / EVMS-forecast agent
// ─────────────────────────────────────────────────────────────────────────────
async function costForecastAgent(projectId: number): Promise<DraftSignal[]> {
  const periods = await db.select().from(evmSnapshotsTable)
    .where(eq(evmSnapshotsTable.projectId, projectId))
    .orderBy(evmSnapshotsTable.periodDate);

  if (periods.length === 0) {
    return [{
      kind: "cost_overrun", agentName: "cost",
      severity: "low", confidence: "low",
      title: "No EVMS data available",
      signal: "No earned-value snapshots have been recorded for this project.",
      predictedImpact: "Cost-forecast predictions cannot be generated without CPI/SPI inputs.",
      recommendedAction: "Add period EVMS data on the EVMS / S-Curve page to enable cost predictions.",
      evidence: {}, dataSource: "qs_evm_snapshots (empty for project)",
    }];
  }

  const drafts: DraftSignal[] = [];
  const source = `${periods.length} EVMS period(s) — ${periods[0].periodLabel} → ${periods[periods.length-1].periodLabel}`;
  const latest = periods[periods.length - 1];

  // The schema stores EV/PV as fractions of BAC (%) and AC as raw dollars.
  // Without an explicit BAC field we cannot compute true CPI (= EV$ / AC$).
  // We can however compute SPI directly (= EV% / PV%) and detect cost-efficiency
  // *trend* by comparing AC-growth vs EV-growth period-over-period.
  const ev = (latest.earnedPct ?? 0) / 100;
  const pv = (latest.plannedPct ?? 0) / 100;
  const ac = latest.actualCost ?? 0;
  const spi = pv > 0 ? ev / pv : null;

  // Period-over-period AC vs EV burn-rate (cost-efficiency proxy).
  let cpiTrend: "improving" | "stable" | "declining" | "unknown" = "unknown";
  if (periods.length >= 3) {
    const recent = periods.slice(-3);
    const evDeltas = recent.slice(1).map((p, i) => (p.earnedPct ?? 0) - (recent[i].earnedPct ?? 0));
    const acDeltas = recent.slice(1).map((p, i) => (p.actualCost ?? 0) - (recent[i].actualCost ?? 0));
    const evGrowth = evDeltas.reduce((s, v) => s + v, 0);
    const acGrowth = acDeltas.reduce((s, v) => s + v, 0);
    if (evGrowth > 0 && acGrowth > 0) {
      const ratio = acGrowth / evGrowth;  // $ spent per % earned
      const prevRatio = (recent[0].actualCost ?? 0) / Math.max(0.0001, recent[0].earnedPct ?? 0.0001);
      cpiTrend = ratio < prevRatio * 0.9 ? "improving"
               : ratio > prevRatio * 1.1 ? "declining"
               : "stable";
    }
  }

  // 1. SPI breach.
  if (spi !== null && spi < 0.95) {
    drafts.push({
      kind: "cost_overrun", agentName: "cost",
      severity: spi < 0.8 ? "high" : spi < 0.9 ? "medium" : "low",
      confidence: periods.length >= 3 ? "high" : "medium",
      title: `Schedule Performance Index below 1.00 (SPI = ${spi.toFixed(2)})`,
      signal: `At ${latest.periodLabel}: EV ${(ev*100).toFixed(1)}% vs PV ${(pv*100).toFixed(1)}% → SPI ${spi.toFixed(2)}.`,
      predictedImpact: `Project is earning value slower than planned. Forecast finish slips by roughly ${((1 - spi) * 100).toFixed(0)}% of remaining duration unless productivity recovers.`,
      recommendedAction: "Investigate which CAs are under-earning, validate progress claims, and confirm planning assumptions are still valid.",
      evidence: { period: latest.periodLabel, ev_pct: ev * 100, pv_pct: pv * 100, spi },
      dataSource: source,
    });
  }

  // 2. CPI trend declining (cost efficiency eroding).
  if (cpiTrend === "declining") {
    drafts.push({
      kind: "cost_overrun", agentName: "cost",
      severity: "medium", confidence: "medium",
      title: "Cost efficiency declining over last 3 periods",
      signal: `Actual-cost growth is outpacing earned-value growth in the last three EVMS periods. CPI trend is declining.`,
      predictedImpact: "If the trend persists for two more periods, EAC (estimate at completion) will likely exceed BAC and trigger an EVMS variance threshold breach (per DOE Order 413.3B EVMS guidance — 10 % CPI variance).",
      recommendedAction: "Run a root-cause CAR on the worst CA(s), validate hour reporting, and check for unbooked commitments.",
      evidence: { trendWindow: periods.slice(-3).map(p => ({ period: p.periodLabel, ev: p.earnedPct, ac: p.actualCost })) },
      dataSource: source,
    });
  }

  // 3. Schedule-based Independent EAC (IEAC_sch = BAC ÷ SPI).
  // This is the schedule-throughput variant of IEAC — it projects budget exposure
  // *assuming* schedule slip translates into proportional burn. It is NOT a true
  // cost-performance EAC (which would require EV$/AC$). We label it accordingly.
  if (spi !== null && ev > 0.05) {
    const eacRatio = 1 / spi;
    if (eacRatio > 1.05) {
      drafts.push({
        kind: "cost_overrun", agentName: "cost",
        severity: eacRatio > 1.2 ? "high" : "medium",
        confidence: "medium",
        title: `Schedule-based IEAC projects ${((eacRatio - 1) * 100).toFixed(0)}% over BAC`,
        signal: `Schedule-based Independent EAC = BAC ÷ SPI = ${eacRatio.toFixed(2)} × BAC. This is a throughput-based projection — at the current rate of earning value, completing the remaining scope will consume proportionally more time, and therefore (assuming proportional burn) more budget.`,
        predictedImpact: `If the current schedule throughput holds, expect schedule-driven budget exposure on the order of ${((eacRatio - 1) * 100).toFixed(0)}% of BAC. A true cost EAC requires CPI from EV$/AC$ — add BAC or EV$ fields to qs_evm_snapshots to harden this signal.`,
        recommendedAction: "Compute a CPI-based IEAC for confirmation, update the formal EAC, and brief the change-control board if both indicators agree.",
        evidence: { spi, eacFactor: eacRatio, latestPeriod: latest.periodLabel, formula: "BAC / SPI", note: "schedule-throughput-based, not CPI-based" },
        dataSource: source,
      });
    }
  }

  return drafts;
}

// ─────────────────────────────────────────────────────────────────────────────
// Risk-crystallization agent — cross-references open risks vs schedule/cost signals
// ─────────────────────────────────────────────────────────────────────────────
async function riskCrystallizationAgent(projectId: number, scheduleDrafts: DraftSignal[], costDrafts: DraftSignal[]): Promise<DraftSignal[]> {
  const risks = await db.select().from(riskRegisterTable)
    .where(and(eq(riskRegisterTable.projectId, projectId), eq(riskRegisterTable.status, "open")));

  if (risks.length === 0) {
    return [{
      kind: "risk_crystallization", agentName: "risk",
      severity: "low", confidence: "low",
      title: "No open risks in the register",
      signal: "No open risks were found in the project risk register.",
      predictedImpact: "No crystallization analysis possible — register is empty.",
      recommendedAction: "Populate the project risk register so the agent can correlate risks with active schedule/cost signals.",
      evidence: {}, dataSource: "qs_risk_register (no open risks)",
    }];
  }

  const drafts: DraftSignal[] = [];
  const source = `${risks.length} open risk(s)`;

  // Active schedule-slip / cost-overrun signal context for cross-reference.
  const haveScheduleSlip = scheduleDrafts.some(d => d.kind === "schedule_slip" && d.severity !== "low" && !d.title.startsWith("No "));
  const haveCostOverrun  = costDrafts.some(d => d.kind === "cost_overrun" && d.severity !== "low" && !d.title.startsWith("No "));

  // 1. High prob×impact open risks → always surface.
  const highExposure = risks
    .map(r => ({ ...r, score: (r.probability ?? 0) * (r.impact ?? 0) }))
    .filter(r => r.score >= 12)  // e.g. 4×3 or 3×4 on a 5-pt scale
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  for (const r of highExposure) {
    // Boost severity when corroborated by independent schedule/cost signal.
    const corroborated = (r.scheduleImpact && r.scheduleImpact > 0 && haveScheduleSlip)
                      || (r.costImpact && r.costImpact > 0 && haveCostOverrun);
    drafts.push({
      kind: "risk_crystallization", agentName: "risk",
      severity: corroborated ? "high" : r.score >= 16 ? "high" : "medium",
      confidence: corroborated ? "high" : "medium",
      title: `${corroborated ? "Corroborated " : ""}High-exposure risk: ${r.title}`,
      signal: `Risk "${r.title}" carries P${r.probability}×I${r.impact} = ${r.score}. ${corroborated ? "Independent " + (haveScheduleSlip ? "schedule" : "cost") + " signals on this project corroborate the trigger conditions." : "No corroborating live signals yet."}`,
      predictedImpact: corroborated
        ? `This risk is materially more likely to crystallize this reporting period — expected impact: ${r.scheduleImpact ?? 0} day(s) and $${(r.costImpact ?? 0).toLocaleString()}.`
        : `If triggered, expected impact: ${r.scheduleImpact ?? 0} day(s) and $${(r.costImpact ?? 0).toLocaleString()}.`,
      recommendedAction: r.mitigation && r.mitigation.length > 0
        ? `Execute existing mitigation: ${r.mitigation}`
        : "Document and assign a mitigation owner — currently no mitigation on file.",
      evidence: { riskId: r.id, title: r.title, probability: r.probability, impact: r.impact, scheduleImpactDays: r.scheduleImpact, costImpact: r.costImpact, corroboratedBy: corroborated ? (haveScheduleSlip ? "schedule_slip" : "cost_overrun") : null },
      dataSource: source,
    });
  }

  // 2. If we have a strong schedule signal but NO risk in the register matches it → flag a gap.
  if (haveScheduleSlip && !risks.some(r => (r.scheduleImpact ?? 0) > 0)) {
    drafts.push({
      kind: "risk_crystallization", agentName: "risk",
      severity: "medium", confidence: "medium",
      title: "Schedule-slip signal not represented in risk register",
      signal: "An active schedule-slip signal is firing, but no open risk in the register carries a positive schedule_impact.",
      predictedImpact: "Risk register may be stale — the project is exposed to schedule slip that is not formally tracked, mitigated, or escalated.",
      recommendedAction: "Add or update a risk entry capturing the observed slip driver and assign an owner.",
      evidence: { gap: "schedule_signal_without_matching_risk" },
      dataSource: source,
    });
  }

  return drafts;
}

// ─────────────────────────────────────────────────────────────────────────────
// Optional LLM polish — turn deterministic facts into reviewer-grade rationale.
// Best-effort: every draft ships even if the LLM call fails or is unavailable.
// ─────────────────────────────────────────────────────────────────────────────
async function polishWithLLM(draft: DraftSignal, projectId: number): Promise<{ rationale: string; predictedImpact: string }> {
  const fallbackRationale = `Heuristic finding from the ${draft.agentName} agent. ${draft.signal} Severity assessed as ${draft.severity} based on the magnitude of the underlying metric; confidence ${draft.confidence} reflects the completeness of the supporting data.`;
  const fallbackImpact = draft.predictedImpact;
  const localDefault = (process.env.AI_PROVIDER_DEFAULT ?? "").trim().toLowerCase() === "local";
  if (!localDefault && !process.env.AI_INTEGRATIONS_OPENAI_API_KEY && !process.env.OPENAI_API_KEY && !process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY) {
    return { rationale: fallbackRationale, predictedImpact: fallbackImpact };
  }
  try {
    const result = await chatWithFallback<{ rationale: string; predicted_impact: string }>(
      [
        { role: "system", content: "You are an EVMS / project-controls analyst. Rewrite the given signal as a short reviewer-grade rationale (3–5 sentences) explaining HOW the agent reached this conclusion from the source data. Use plain English, no jargon-stuffing. Then write a 1–2 sentence predicted impact. Return strict JSON: { rationale, predicted_impact }." },
        { role: "user", content: JSON.stringify({
          kind: draft.kind, agent: draft.agentName, severity: draft.severity, confidence: draft.confidence,
          title: draft.title, signal: draft.signal,
          factsForReasoning: draft.evidence, dataSource: draft.dataSource,
          baselineImpact: draft.predictedImpact,
        })},
      ],
      "grok-fast", "openai",
      // grok-4.3 (current xAI model after grok-4-fast was deprecated) is a
      // heavier reasoning model and routinely needs >10 s for a polish call.
      // 45 s total budget → ~22 s primary, ~22 s fallback, leaving headroom
      // under the 55 s edge-proxy cutoff. Polish failures are non-fatal
      // (we return the heuristic fallback) so the budget is safe to widen.
      { jsonMode: true, temperature: 0.2, maxTokens: 400, timeoutMs: 45_000,
        projectId, operation: `project/prediction-polish/${draft.agentName}`,
        sourceRefs: ["deterministic-prediction-signal"] },
    );
    const j = result.json;
    if (j && typeof j.rationale === "string" && typeof j.predicted_impact === "string") {
      return { rationale: j.rationale.trim(), predictedImpact: j.predicted_impact.trim() };
    }
  } catch (e) {
    console.warn("[predictionEngine] LLM polish failed:", e instanceof Error ? e.message : e);
  }
  return { rationale: fallbackRationale, predictedImpact: fallbackImpact };
}

// ─────────────────────────────────────────────────────────────────────────────
// Public entry point — run all agents, persist as active signals.
// Replaces previous "active" signals (status="active") for the project so a
// re-run doesn't accumulate stale duplicates; promoted/dismissed are kept.
// ─────────────────────────────────────────────────────────────────────────────
export async function runPredictionEngine(args: {
  projectId:  number;
  userEmail?: string;
  snapshotId?: string | null;
  /** Skip LLM polish for unit tests / very cold environments. */
  skipPolish?: boolean;
}): Promise<PredictiveSignal[]> {
  const { projectId, userEmail, snapshotId, skipPolish } = args;

  // 1. Run agents.
  const scheduleDrafts = await scheduleSlipAgent(projectId, snapshotId);
  const costDrafts     = await costForecastAgent(projectId);
  const riskDrafts     = await riskCrystallizationAgent(projectId, scheduleDrafts, costDrafts);
  const allDrafts = [...scheduleDrafts, ...costDrafts, ...riskDrafts];

  // 2. Polish in parallel (capped — guard against unbounded LLM concurrency).
  const polished: Array<DraftSignal & { rationale: string }> = [];
  if (skipPolish) {
    for (const d of allDrafts) polished.push({ ...d, rationale: `Heuristic finding from the ${d.agentName} agent. ${d.signal}` });
  } else {
    const BATCH = 4;
    for (let i = 0; i < allDrafts.length; i += BATCH) {
      const slice = allDrafts.slice(i, i + BATCH);
      const results = await Promise.all(slice.map(d => polishWithLLM(d, projectId).then(p => ({ d, p }))));
      for (const { d, p } of results) {
        polished.push({ ...d, rationale: p.rationale, predictedImpact: p.predictedImpact });
      }
    }
  }

  // 3. Atomically replace ACTIVE signals (preserve promoted + dismissed history).
  // Concurrency: wrap in a transaction AND take a PostgreSQL advisory lock keyed
  // on (table-id, projectId) so concurrent re-runs for the same project serialize
  // rather than racing the delete-then-insert. The advisory key uses a stable
  // namespace constant to avoid collisions with other features.
  if (polished.length === 0) {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(942100, ${projectId})`);
      await tx.delete(predictiveSignalsTable)
        .where(and(eq(predictiveSignalsTable.projectId, projectId), eq(predictiveSignalsTable.status, "active")));
    });
    return [];
  }

  const rows: InsertPredictiveSignal[] = polished.map(d => ({
    projectId, kind: d.kind, agentName: d.agentName,
    severity: d.severity, confidence: d.confidence,
    title: d.title, signal: d.signal, rationale: d.rationale,
    predictedImpact: d.predictedImpact, recommendedAction: d.recommendedAction,
    evidence: d.evidence, dataSource: d.dataSource,
    status: "active", sourceSnapshotId: snapshotId ?? null,
    createdBy: userEmail ?? null,
  }));

  const inserted = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(942100, ${projectId})`);
    await tx.delete(predictiveSignalsTable)
      .where(and(eq(predictiveSignalsTable.projectId, projectId), eq(predictiveSignalsTable.status, "active")));
    return await tx.insert(predictiveSignalsTable).values(rows).returning();
  });
  return inserted;
}
