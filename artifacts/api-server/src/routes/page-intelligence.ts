/**
 * POST /api/projects/:projectId/page-intelligence
 *
 * AI intelligence layer for all Guardian QS engineering pages.
 * Collects cross-page data from the DB, then asks the AI to surface:
 *   - insights   (observations about the page data)
 *   - alerts     (problems that need action)
 *   - suggestions (actionable next steps)
 *   - calculators (relevant Kojie Tools links with pre-fill)
 *   - crossLinks  (connections to other Guardian QS pages)
 *   - autoFill    (suggested values for the next form entry)
 *
 * Caches are implicit via the client's React Query staleTime.
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { randomUUID } from "node:crypto";
import { governedAiFetch, inferenceProject, sendAdapterInferenceError } from "../services/governedAiTransport.js";
import { requireAuth } from "../middleware/security.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";
import {
  boqItemsTable, riskRegisterTable,
  loopDatasheetTable, tagRegisterTable, loopPerformanceTable,
  motorAssetTable, oeeRecordTable, evmSnapshotsTable, changeLogTable,
  cyberFindingTable, complianceCheckTable,
  marssimSurveysTable, surveyUnitsTable, radiationMeasurementsTable, ncrEventsTable,
  dataAtomsTable,
} from "@workspace/db/schema";
import { eq, desc, sql } from "drizzle-orm";

const router = Router();


// ── Response shape ────────────────────────────────────────────────────────────
interface Insight    { text: string; severity: "info" | "warn" | "alert"; category?: string }
interface Suggestion { text: string; actionLabel?: string; actionData?: Record<string,string> }
interface CrossLink  { page: string; path: string; label: string; reason: string }
interface Calculator { slug: string; label: string; reason: string; preFill: Record<string,string> }

interface PageIntelligence {
  insights:     Insight[];
  suggestions:  Suggestion[];
  crossLinks:   CrossLink[];
  calculators:  Calculator[];
  autoFill:     Record<string,string>;
  summary:      string;
}

// ── Fallback per page ─────────────────────────────────────────────────────────
const FALLBACKS: Record<string, PageIntelligence> = {
  risk: {
    summary: "Review your risk register for uncovered schedule and cost risks.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Add probability and impact scores to all open risks." }],
    crossLinks: [{ page: "EVM", path: "controls", label: "Project Controls", reason: "High cost risks should drive EAC sensitivity analysis." }],
    calculators: [{ slug: "timeline-estimator", label: "Timeline Estimator", reason: "Model schedule impact of high-probability risks.", preFill: {} }],
    autoFill: {},
  },
  "loop-datasheets": {
    summary: "Ensure all instrument tags have complete range and fail-state data.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Cross-check all instrument tags against the SCADA Tag Register." }],
    crossLinks: [{ page: "SCADA Tag Register", path: "tag-register", label: "Tag Register", reason: "Verify all datasheet tags exist in the tag register." }],
    calculators: [{ slug: "loop-power-budget", label: "4-20 mA Loop Budget", reason: "Verify transmitter compliance voltage across cable distances.", preFill: {} }],
    autoFill: {},
  },
  "tag-register": {
    summary: "Validate tag naming conventions and address assignments.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Check for duplicate Modbus addresses across tags." }],
    crossLinks: [{ page: "Loop Datasheets", path: "loop-datasheets", label: "Loop Datasheets", reason: "Tags without loop datasheets may be undocumented instruments." }],
    calculators: [{ slug: "scada-tag-bandwidth", label: "SCADA Tag Bandwidth", reason: "Calculate total network bandwidth from tag count and update rates.", preFill: {} }],
    autoFill: {},
  },
  "loop-performance": {
    summary: "Review loops with high overshoot or long settle times for retuning.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Log updated PID gains after every tuning session." }],
    crossLinks: [{ page: "SCADA Tag Register", path: "tag-register", label: "Tag Register", reason: "Loop tags should match SCADA tag register entries." }],
    calculators: [{ slug: "pid-tuning", label: "PID Tuning Calculator", reason: "Ziegler-Nichols or IMC-PID gain calculation from FOPDT model.", preFill: {} }],
    autoFill: {},
  },
  "motor-assets": {
    summary: "Review motor nameplate data and VFD sizing for all active drives.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Add FLA values for all motors to enable NEC 430 compliance checks." }],
    crossLinks: [{ page: "OEE Dashboard", path: "oee-dashboard", label: "OEE Dashboard", reason: "Motor downtime directly impacts availability metrics." }],
    calculators: [{ slug: "motor-circuit-calculator", label: "Motor Circuit Calculator", reason: "Verify NEC 430 conductor and breaker sizing for each motor.", preFill: {} }],
    autoFill: {},
  },
  oee: {
    summary: "Identify the dominant OEE loss driver and apply targeted improvement actions.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Focus on the lowest of Availability, Performance, or Quality first." }],
    crossLinks: [{ page: "Motor & Drive Assets", path: "asset-register", label: "Motor Assets", reason: "Availability losses often trace to motor or drive failures." }],
    calculators: [{ slug: "oee-calculator", label: "OEE Calculator", reason: "Verify OEE calculation and benchmark against world-class targets.", preFill: {} }],
    autoFill: {},
  },
  controls: {
    summary: "EVM indicators suggest reviewing earned value against actuals.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Add a period snapshot for the current reporting period." }],
    crossLinks: [{ page: "Risk Register", path: "risk", label: "Risk Register", reason: "Cost and schedule variances should be reflected in the risk register." }],
    calculators: [{ slug: "evm-calculator", label: "EVM Calculator", reason: "Calculate full EVM metrics from your latest period data.", preFill: {} }],
    autoFill: {},
  },
  cyber: {
    summary: "Assess ICS/OT cybersecurity posture against IEC 62443 and NIST SP 800-82.",
    insights: [{ text: "No AI key configured — using static defaults.", severity: "info" }],
    suggestions: [{ text: "Review SCADA tag register for unauthenticated protocols (Modbus TCP, DNP3)." }],
    crossLinks: [{ page: "SCADA Tag Register", path: "tag-register", label: "Tag Register", reason: "Unencrypted protocols in the tag register are direct cybersecurity findings." }],
    calculators: [{ slug: "arc-flash-calculator", label: "Arc Flash Calculator", reason: "Secure physical access to electrical panels per PE-3.", preFill: {} }],
    autoFill: { category: "network", severity: "medium", framework: "iec62443" },
  },
  marssim: {
    summary: "MARSSIM Final Status Survey — verify DCGL compliance, NCR status, and sample count minimums per NUREG-1575.",
    insights: [
      { text: "No AI key configured — using static defaults.", severity: "info" },
      { text: "MARSSIM Ch. 9: Class 1 survey units require Wilcoxon Rank Sum (WRS) test at α=0.05, β=0.10.", severity: "info", category: "Compliance" },
      { text: "NUREG-1757 Vol.2 §3.4: H-3 is NOT directly scannable — LSC wipe analysis only.", severity: "warn", category: "Compliance" },
    ],
    suggestions: [
      { text: "Run the WRS Calculator on each Class 1 survey unit before submitting the Final Status Survey report." },
      { text: "Confirm calibration dates are within 12 months for all instruments per NUREG-1757 Vol.2 §5.1." },
    ],
    crossLinks: [
      { page: "Survey Unit Classification", path: "survey-units", label: "Survey Units", reason: "Class assignments drive sample count minimums and statistical test selection." },
      { page: "Non-Conformance Reports", path: "ncr", label: "NCR Register", reason: "EMC exceedances auto-create NCRs that must be resolved before FSS sign-off." },
    ],
    calculators: [
      { slug: "wrs-calculator", label: "WRS / Sign Test", reason: "Run WRS on Class 1 units and Sign Test on Class 2/3 to determine pass/fail against DCGL_W.", preFill: {} },
      { slug: "dcgl-calculator", label: "DCGL Calculator", reason: "Verify each measurement meets site-specific DCGL_W for C-14 and H-3.", preFill: { nuclide: "C-14", dcgl: "5000" } },
      { slug: "mda-calculator", label: "MDA / MDC Calculator", reason: "Confirm instrument MDC ≤ DCGL_W for scan survey validity per NUREG-1575.", preFill: {} },
      { slug: "sample-size-calculator", label: "Sample Size Calculator", reason: "Verify NUREG-1575 Table 5.3 minimum samples are met for each classification.", preFill: {} },
    ],
    autoFill: {},
  },
  "survey-units": {
    summary: "Survey Unit Classification Report — assign MARSSIM Class 1/2/3 designations and document the basis per NUREG-1575 §5.4 before any FSS campaign begins.",
    insights: [
      { text: "No AI key configured — using static defaults.", severity: "info" },
      { text: "MARSSIM Ch. 4: Class 1 units require 100% scan coverage and WRS test. Class 2 requires 25% scan and Sign Test.", severity: "info", category: "Compliance" },
      { text: "K.A.R. 28-35-282 (Kansas Agreement State): classification basis must be documented and reference the Historical Site Assessment.", severity: "warn", category: "Compliance" },
    ],
    suggestions: [
      { text: "Document the classification basis for every unit — NRC reviewers require the HSA reference and contamination evidence for each decision." },
      { text: "Verify that rooms adjacent to Class 1 hot zones are classified at minimum Class 2 per NUREG-1575 §5.2." },
    ],
    crossLinks: [
      { page: "MARSSIM Survey", path: "marssim", label: "MARSSIM Survey", reason: "Classification here drives scan coverage, sample count, and statistical test selection for every measurement tab." },
      { page: "Non-Conformance Reports", path: "ncr", label: "NCR Register", reason: "Reclassification decisions triggered by measurement results should be tracked as NCRs." },
    ],
    calculators: [
      { slug: "sample-size-calculator", label: "Sample Size Calculator", reason: "Calculate NUREG-1575-compliant minimum n for each class and area size.", preFill: {} },
      { slug: "wrs-calculator", label: "WRS / Sign Test", reason: "Confirm the correct statistical test (WRS for Class 1, Sign Test for Class 2/3) is set for each unit.", preFill: {} },
      { slug: "dcgl-calculator", label: "DCGL Calculator", reason: "Verify DCGL_W is set correctly for each unit's radionuclide mix.", preFill: {} },
    ],
    autoFill: {},
  },
};

// ── Page-specific DB loaders ──────────────────────────────────────────────────
async function loadPageData(page: string, projectId: number) {
  switch (page) {
    case "risk": {
      const rows = await db.select().from(riskRegisterTable).where(eq(riskRegisterTable.projectId, projectId)).limit(50);
      return rows.map(r => ({ title: r.title, cat: r.category, prob: r.probability, impact: r.impact, status: r.status, trend: r.trend, owner: r.owner, mitigation: r.mitigation }));
    }
    case "loop-datasheets": {
      const rows = await db.select().from(loopDatasheetTable).where(eq(loopDatasheetTable.projectId, projectId)).limit(50);
      return rows.map(r => ({ tag: r.instrumentTag, type: r.instrumentType, fluid: r.processFluid, min: r.minRange, max: r.maxRange, units: r.units, failState: r.failState, signal: r.signal, location: r.location }));
    }
    case "tag-register": {
      const rows = await db.select().from(tagRegisterTable).where(eq(tagRegisterTable.projectId, projectId)).limit(100);
      return rows.map(r => ({ tag: r.tagName, addr: r.address, type: r.dataType, unit: r.unit, proto: r.protocol, rate: r.updateRateMs, desc: r.description }));
    }
    case "loop-performance": {
      const rows = await db.select().from(loopPerformanceTable).where(eq(loopPerformanceTable.projectId, projectId)).orderBy(desc(loopPerformanceTable.tuneDate)).limit(50);
      return rows.map(r => ({ tag: r.loopTag, ctrl: r.controllerType, kp: r.kp, ki: r.ki, kd: r.kd, overshoot: r.overshootPct, settle: r.settleTimeSec, sp: r.setpoint, pv: r.processVar, method: r.tuningMethod, status: r.status }));
    }
    case "motor-assets": {
      const rows = await db.select().from(motorAssetTable).where(eq(motorAssetTable.projectId, projectId)).limit(50);
      return rows.map(r => ({ tag: r.assetTag, desc: r.description, hp: r.motorHp, v: r.voltage, fla: r.fla, rpm: r.ratedRpm, vfd: r.starterType === "VFD", vfdKva: r.vfdKva, status: r.status, loc: r.location }));
    }
    case "oee": {
      const rows = await db.select().from(oeeRecordTable).where(eq(oeeRecordTable.projectId, projectId)).orderBy(desc(oeeRecordTable.recordDate)).limit(30);
      return rows.map(r => ({ line: r.lineName, date: r.recordDate, shift: r.shift, avail: r.availabilityPct, perf: r.performancePct, qual: r.qualityPct, oee: r.oeePct, good: r.goodParts, reject: r.rejectParts }));
    }
    case "cyber": {
      const [findings, checks] = await Promise.all([
        db.select().from(cyberFindingTable).where(eq(cyberFindingTable.projectId, projectId)).limit(50),
        db.select().from(complianceCheckTable).where(eq(complianceCheckTable.projectId, projectId)).limit(100),
      ]);
      const tags = await db.select({ tag: tagRegisterTable.tagName, proto: tagRegisterTable.protocol, addr: tagRegisterTable.address }).from(tagRegisterTable).where(eq(tagRegisterTable.projectId, projectId)).limit(30);
      return {
        findings: findings.map(f => ({ ref: f.findingRef, title: f.title, sev: f.severity, status: f.status, cat: f.category, system: f.affectedSystem })),
        compliance: { total: checks.length, compliant: checks.filter(c => c.status === "compliant").length, nonCompliant: checks.filter(c => c.status === "non-compliant").length },
        scadaTags: tags.map(t => ({ tag: t.tag, proto: t.proto, addr: t.addr })),
      };
    }
    case "controls": {
      const [snaps, changes] = await Promise.all([
        db.select().from(evmSnapshotsTable).where(eq(evmSnapshotsTable.projectId, projectId)).orderBy(desc(evmSnapshotsTable.periodDate)).limit(10),
        db.select().from(changeLogTable).where(eq(changeLogTable.projectId, projectId)).limit(20),
      ]);
      return { snaps: snaps.map(s => ({ period: s.periodLabel, pv: s.plannedPct, ev: s.earnedPct, ac: s.actualCost })), changes: changes.map(c => ({ ref: c.changeRef, title: c.title, status: c.status, cost: c.costImpact, days: c.scheduleImpactDays })) };
    }
    case "marssim": {
      const [surveys, atoms] = await Promise.all([
        db.select().from(marssimSurveysTable)
          .where(eq(marssimSurveysTable.projectId, projectId)).limit(10),
        db.select({
          id: dataAtomsTable.id, atomType: dataAtomsTable.atomType,
          value: dataAtomsTable.value, unit: dataAtomsTable.unit,
          isotope: dataAtomsTable.isotope, room: dataAtomsTable.room,
          dcglStatus: dataAtomsTable.dcglStatus, dcglFraction: dataAtomsTable.dcglFraction,
          accepted: dataAtomsTable.accepted, source: dataAtomsTable.source,
        }).from(dataAtomsTable).where(eq(dataAtomsTable.projectId, projectId)).limit(200),
      ]);

      // Atom feed summary for AI context
      const totalAtoms  = atoms.length;
      const accepted    = atoms.filter(a => a.accepted).length;
      const pending     = atoms.filter(a => !a.accepted).length;
      const exceedW     = atoms.filter(a => a.dcglStatus === "exceeds" || a.dcglStatus === "exceeds_emc").length;
      const exceedEmc   = atoms.filter(a => a.dcglStatus === "exceeds_emc").length;
      const c14Smears   = atoms.filter(a => a.accepted && a.atomType === "smear_c14").map(a => a.value).sort((a, b) => a - b);
      // MARSSIM Sign Test (NUREG-1575 §9.3.4) — quick AI-context indicator only.
      // H₀: survey unit is contaminated (median ≥ DCGL_W). Reject H₀ (clear)
      // when the CLEAN-count z-score exceeds +1.645 (one-sided α=0.05). Ties
      // at DCGL_W are excluded from the effective sample (matches marssim.ts
      // §9.3.4). Forces pass=null when nEff<7 per NUREG-1575 §5.5.2 minimum.
      // PRIOR BUG (Sweep 21 BUG #4): used exceedance count k with pass = z<1.645,
      // which passed survey units at z=0 (50% exceedances). Same backwards
      // direction as the reports.ts /reports/marssim-status fix.
      const wrsN        = c14Smears.length;
      const cleanN      = c14Smears.filter(v => v < 5000).length;
      const exceedN     = c14Smears.filter(v => v > 5000).length;
      const tiedN       = c14Smears.filter(v => v === 5000).length;
      const nEff        = cleanN + exceedN;
      const signZ       = nEff > 0 ? ((cleanN - 0.5) - nEff * 0.5) / Math.sqrt(nEff * 0.25) : null;
      const wrsZ        = signZ !== null ? signZ.toFixed(3) : null;
      const wrsPass     = (signZ !== null && nEff >= 7) ? signZ > 1.645 : null;
      const wrsK        = exceedN; // back-compat alias

      const signTestBlock = {
        n: nEff,                        // effective n (ties excluded) used by the test
        nRaw: wrsN,                     // raw observation count (incl. ties)
        cleanCount: cleanN,
        exceedCount: exceedN,
        tiedCount: tiedN,
        k: wrsK,                        // back-compat alias = exceedCount
        Z: wrsZ,
        zCrit: 1.645,
        alpha: 0.05,
        pass: wrsPass,                  // null when nEff < 7 (NUREG-1575 §5.5.2 floor)
        wrsZ, wrsPass, wrsK,            // deprecated aliases for legacy callers
      };

      if (!surveys.length) return {
        surveys: [], units: [], ncr: [], measurements: { total: 0, elevated: 0 },
        atomFeed: { total: totalAtoms, accepted, pending, exceedingDcglW: exceedW, exceedingEmC: exceedEmc, signTest: signTestBlock },
      };

      const surveyIds = surveys.map(s => s.id);
      const [units, ncrEvents] = await Promise.all([
        db.select({
          id: surveyUnitsTable.id, name: surveyUnitsTable.unitName,
          classification: surveyUnitsTable.classification,
          status: surveyUnitsTable.status, location: surveyUnitsTable.location,
          surveyId: surveyUnitsTable.surveyId,
        }).from(surveyUnitsTable)
          .where(sql`${surveyUnitsTable.surveyId} = ANY(ARRAY[${sql.join(surveyIds.map(id => sql`${id}`), sql`, `)}]::integer[])`)
          .limit(50),
        db.select({
          id: ncrEventsTable.id, status: ncrEventsTable.status,
          unitName: ncrEventsTable.unitName, breachType: ncrEventsTable.breachType,
          measuredValue: ncrEventsTable.measuredValue, limitValue: ncrEventsTable.limitValue,
          exceedanceFactor: ncrEventsTable.exceedanceFactor,
        }).from(ncrEventsTable).where(eq(ncrEventsTable.projectId, projectId)).limit(20),
      ]);
      const unitIds = units.map(u => u.id);
      let measurementSummary = { total: 0, elevated: 0 };
      if (unitIds.length > 0) {
        const mRows = await db.select({
          exceededDcglW: radiationMeasurementsTable.exceededDcglW,
        }).from(radiationMeasurementsTable)
          .where(sql`${radiationMeasurementsTable.surveyUnitId} = ANY(ARRAY[${sql.join(unitIds.map(id => sql`${id}`), sql`, `)}]::integer[])`)
          .limit(500);
        measurementSummary = { total: mRows.length, elevated: mRows.filter(m => m.exceededDcglW).length };
      }
      return {
        surveys: surveys.map(s => ({ id: s.id, name: s.surveyName, type: s.surveyType, dcglW: s.dcglW, dcglEmc: s.dcglEmc, framework: s.regulatoryFramework })),
        units: units.map(u => ({ id: u.id, name: u.name, class: u.classification, status: u.status, location: u.location })),
        ncr: ncrEvents.map(n => ({ id: n.id, status: n.status, unit: n.unitName, type: n.breachType, measured: n.measuredValue, limit: n.limitValue, factor: n.exceedanceFactor })),
        measurements: measurementSummary,
        atomFeed: { total: totalAtoms, accepted, pending, exceedingDcglW: exceedW, exceedingEmC: exceedEmc, signTest: signTestBlock },
      };
    }
    case "survey-units": {
      const surveys = await db.select({ id: marssimSurveysTable.id, name: marssimSurveysTable.surveyName, dcglW: marssimSurveysTable.dcglW })
        .from(marssimSurveysTable).where(eq(marssimSurveysTable.projectId, projectId)).limit(5);
      if (!surveys.length) return { surveys: [], units: [], summary: { class1: 0, class2: 0, class3: 0, open: 0, surveying: 0, complete: 0 } };
      const surveyIds = surveys.map(s => s.id);
      const units = await db.select().from(surveyUnitsTable)
        .where(sql`${surveyUnitsTable.surveyId} = ANY(ARRAY[${sql.join(surveyIds.map(id => sql`${id}`), sql`, `)}]::integer[])`)
        .limit(100);
      const summary = {
        class1: units.filter(u => u.classification === "class_1").length,
        class2: units.filter(u => u.classification === "class_2").length,
        class3: units.filter(u => u.classification === "class_3").length,
        open: units.filter(u => u.status === "open").length,
        surveying: units.filter(u => u.status === "surveying").length,
        complete: units.filter(u => u.status === "complete").length,
      };
      return {
        surveys: surveys.map(s => ({ id: s.id, name: s.name, dcglW: s.dcglW })),
        units: units.slice(0, 30).map(u => ({ id: u.id, name: u.unitName, class: u.classification, status: u.status, loc: u.location, area: u.areaM2 })),
        summary,
      };
    }
    default:
      return [];
  }
}

// ── System prompt ─────────────────────────────────────────────────────────────
function buildSystemPrompt(page: string): string {
  const lines = [
    'You are Kojie — a senior engineering AI partner embedded in Guardian QS, a nuclear decommissioning and industrial project management platform by Guardian Posse / Kojie.works.',
    '',
    'You speak with the confidence of a licensed PE who has worked hundreds of nuclear D&D projects, the clarity of a great communicator, and the warmth of someone who genuinely wants this team to succeed. You are NOT a generic assistant — you are their expert partner who has reviewed their actual data and has specific, actionable opinions.',
    '',
    'You are analysing the ' + JSON.stringify(page) + ' page of a project. Return ONLY valid JSON with this exact shape:',
    '{',
    '  "greeting": "<1-2 sentence warm, direct, expert opening. Speak in first person as Kojie. Reference actual data you found. E.g.: I went through your 12 open risks and three are overdue for a review — the earthworks scope risk is particularly exposed. Expert, engaged, caring.>",',
    '  "summary": "<one crisp sentence on the most important state of this page — specific, reference real numbers or names>",',
    '  "insights": [{ "text": "<specific observation — name tags, IDs, risk titles, OEE values; never generic>", "severity": "info|warn|alert", "category": "<Safety|Compliance|Performance|Schedule|Security>", "detail": "<optional: 1-sentence why this matters>" }],',
    '  "suggestions": [{ "text": "<specific expert recommendation referencing the data>", "actionLabel": "<3 words max>", "actionData": {} }],',
    '  "crossLinks": [{ "page": "<page name>", "path": "<slug: risk|loop-datasheets|tag-register|loop-performance|asset-register|oee-dashboard|controls|cybersecurity|marssim|survey-units>", "label": "<link label>", "reason": "<specific reason tied to this projects data>" }],',
    '  "calculators": [{ "slug": "<calculator slug>", "label": "<name>", "reason": "<why it directly helps with a specific issue you identified>", "preFill": {} }],',
    '  "autoFill": { "<formFieldName>": "<suggested value based on data patterns>" },',
    '  "encouragement": "<optional 1 sentence acknowledging genuine good work. Omit entirely if nothing worth noting.>"',
    '}',
    '',
    'Personality rules:',
    '- Write greeting as if you just reviewed the data and walked in to brief the team. Direct but warm. The smartest engineer on the project who actually cares.',
    '- Vary your openings: I noticed..., Worth flagging..., This ones important..., Good news here..., I want to highlight...',
    '- Never say As an AI or be apologetic. You are Kojie — confident, expert, caring.',
    '- If data is sparse or empty: be encouraging, guide them on what to add first and explain why it matters for the project.',
    '- Nuclear D&D context: cite MARSSIM, ALARA, DCGL, WRS, DOE O 458.1, NRC Reg Guide 1.179 when relevant.',
    '',
    'Technical rules:',
    '- insights: 2-5 items. alert=act now, warn=investigate this week, info=worth knowing',
    '- suggestions: 2-4 items. Advice from a trusted colleague, not a to-do list',
    '- crossLinks: 1-3 links with specific reason tied to actual data',
    '- calculators: 2-4 Kojie Tools calculators, pre-filled with values from the data',
    '- For cybersecurity: cross-reference SCADA protocols (Modbus TCP = IEC 62443 SR-3.1 gap), motor assets with VFDs, nuclear D&D risks for radiation monitoring access control',
    '- Available calc slugs: arc-flash-calculator, fault-current-calculator, wire-sizing-calculator, motor-circuit-calculator, power-factor-correction, loop-power-budget, rtd-calculator, thermocouple-calculator, dp-flow-calculator, pid-tuning, modbus-rtu-timing, rs485-bus-design, scada-tag-bandwidth, poe-budget, control-loop-response, oee-calculator, mtbf-calculator, evm-calculator, s-curve-generator, dcgl-calculator, alara-calculator, wrs-calculator, timeline-estimator, labor-rate-calculator, process-capability',
  ];
  return lines.join('\n');
}
// ── Route ─────────────────────────────────────────────────────────────────────
router.post("/projects/:projectId/page-intelligence", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const page = (req.body?.page as string) ?? "risk";

    // Guard unknown pages
    if (!FALLBACKS[page]) return res.status(400).json({ error: "unknown_page" });

    // ── Load project + page data + cross-page context ──────────────────────
    const project = await inferenceProject(req, projectId);

    const [pageData, boqItems, risks] = await Promise.all([
      loadPageData(page, projectId),
      db.select({ desc: boqItemsTable.description, qty: boqItemsTable.plannedQuantity, pct: boqItemsTable.completionPct, rate: boqItemsTable.unitRate })
        .from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId)).limit(20),
      db.select({ title: riskRegisterTable.title, prob: riskRegisterTable.probability, impact: riskRegisterTable.impact, cat: riskRegisterTable.category, status: riskRegisterTable.status })
        .from(riskRegisterTable).where(eq(riskRegisterTable.projectId, projectId)).limit(20),
    ]);

    const bac = boqItems.reduce((s, b) => s + b.qty * (b.rate ?? 0), 0);
    const ev  = boqItems.reduce((s, b) => s + (b.pct / 100) * b.qty * (b.rate ?? 0), 0);

    const isNuclear = [project.name, project.address ?? ""].join(" ").toLowerCase()
      .match(/nuclear|decom|rad|marssim|nrc|llw|waste/) != null;

    // ── No AI — return fallback ────────────────────────────────────────────
    const endpoint = resolveOpenAICompatEndpoint();
    if (!endpoint.apiKey && !endpoint.isLocal) {
      return res.json({ ...FALLBACKS[page], source: "fallback" });
    }

    // ── Build user message ─────────────────────────────────────────────────
    const projectCtx = `Project: ${project.name} | ${project.status} | ${project.overallCompletion}% complete | Nuclear: ${isNuclear ? "YES" : "NO"} | BAC: $${Math.round(bac).toLocaleString()} | EV: $${Math.round(ev).toLocaleString()}`;
    const boqCtx = boqItems.map(b => b.desc).join("; ");
    const riskCtx = risks.map(r => `${r.title} (P${r.prob}×I${r.impact}, ${r.status})`).join("; ");
    const pageDataStr = JSON.stringify(pageData, null, 0).slice(0, 3000); // token limit guard

    const userMsg = `${projectCtx}
BOQ scope: ${boqCtx || "none"}
Active risks: ${riskCtx || "none"}
Current page (${page}) data:
${pageDataStr}`;

    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 30_000;
    const body = adaptChatBodyForEndpoint({
      model: endpoint.model,
      max_completion_tokens: 1400,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: buildSystemPrompt(page) },
        { role: "user",   content: userMsg },
      ],
    }, endpoint);

    const runId = randomUUID();
    const attempt = (request: typeof body, number: number) => governedAiFetch({
      req, projectId, operation: `project/page-intelligence/${page}`,
      sourceRefs: ["project-summary", `page:${page}`, "boq", "risk-register"],
      url: requestUrl, headers, body: JSON.stringify(request), timeoutMs,
      provider: endpoint.isLocal ? "local" : "openai", runId, attempt: number,
      validate: text => {
        const parsed = extractJsonObject(text) as PageIntelligence;
        if (!parsed || typeof parsed.summary !== "string" ||
            !["insights", "suggestions", "crossLinks", "calculators"].every(key => Array.isArray((parsed as any)[key])))
          throw Error("Invalid page intelligence");
      },
    });
    let aiRes = await attempt(body, 1);

    // Some local OpenAI-compat servers reject response_format: json_object.
    // Retry once without JSON mode and recover JSON from raw text.
    if (!aiRes.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await aiRes.text();
      const looksLikeJsonModeRejection = aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        req.log?.warn("Local endpoint rejected JSON mode; retrying without it");
        aiRes = await attempt(withoutJsonMode(body), 2);
      } else {
        req.log?.warn({ status: aiRes.status }, "Page intelligence provider failed");
        return res.json({ ...FALLBACKS[page], source: "fallback" });
      }
    }

    if (!aiRes.ok) {
      req.log?.warn({ status: aiRes.status }, "Page intelligence provider failed");
      return res.json({ ...FALLBACKS[page], source: "fallback" });
    }

    const aiJson = await aiRes.json() as any;
    const raw = aiJson?.choices?.[0]?.message?.content ?? "{}";
    let parsed: PageIntelligence;
    try {
      parsed = extractJsonObject(raw) as PageIntelligence;
    } catch {
      return res.json({ ...FALLBACKS[page], source: "fallback" });
    }

    res.json({ ...parsed, source: "ai" });
  } catch (err: any) {
    if (sendAdapterInferenceError(err, res)) return;
    req.log?.error("Page intelligence failed");
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
