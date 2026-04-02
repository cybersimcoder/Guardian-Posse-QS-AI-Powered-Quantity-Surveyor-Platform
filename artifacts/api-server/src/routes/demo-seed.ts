/**
 * POST /api/demo/seed
 *
 * Creates a fully-populated nuclear D&D demo project so new users land on a
 * living, breathing project with the complete intelligence layer running.
 * "Elk Creek Generating Station — Unit 1 D&D" — NRC License R-99541.
 *
 * Idempotent per user: if a demo project already exists for that email, returns it.
 * Marks the project with clientName="DEMO_PROJECT" so the frontend can show the demo banner.
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  projectsTable, boqItemsTable, riskRegisterTable,
  loopDatasheetTable, tagRegisterTable, loopPerformanceTable,
  motorAssetTable, oeeRecordTable, evmSnapshotsTable, changeLogTable,
  cyberFindingTable, complianceCheckTable,
} from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

const router = Router();

// ── Date helpers ──────────────────────────────────────────────────────────────
function weeksAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n * 7);
  return d.toISOString().split("T")[0];
}
function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().split("T")[0];
}

router.post("/demo/seed", async (req, res) => {
  try {
    const userEmail: string = (req.body?.email as string) || "demo@kojie.works";

    // ── Idempotency: return existing demo project for this email ──────────
    const existing = await db.select().from(projectsTable)
      .where(and(eq(projectsTable.ownerEmail, userEmail), eq(projectsTable.clientName, "DEMO_PROJECT")))
      .limit(1);

    if (existing.length > 0) {
      return res.json({ projectId: existing[0].id, existed: true });
    }

    // ── Create project ─────────────────────────────────────────────────────
    const [project] = await db.insert(projectsTable).values({
      name:              "Elk Creek Generating Station — Unit 1 D&D",
      address:           "Elk Creek, NE | NRC License R-99541 | DOE FUSRAP",
      clientName:        "DEMO_PROJECT",
      status:            "active",
      overallCompletion: 38,
      ownerEmail:        userEmail,
    }).returning();

    const pid = project.id;

    // ── BOQ / Measurements ──────────────────────────────────────────────────
    await db.insert(boqItemsTable).values([
      { projectId: pid, itemCode: "D-101", description: "Reactor Building — Interior Decontamination", unit: "SQFT", plannedQuantity: 24000, measuredQuantity: 18400, approvedQuantity: 17900, unitRate: 12.50, completionPct: 76.7, trade: "Decon" },
      { projectId: pid, itemCode: "D-102", description: "Turbine Building — Structural Demolition", unit: "CY",   plannedQuantity: 850,   measuredQuantity: 280,   approvedQuantity: 275,   unitRate: 285,  completionPct: 32.9, trade: "Demo" },
      { projectId: pid, itemCode: "S-201", description: "Auxiliary Building — MARSSIM Class 1 Survey", unit: "Hrs", plannedQuantity: 2400, measuredQuantity: 1640, approvedQuantity: 1620, unitRate: 145, completionPct: 68.3, trade: "Survey" },
      { projectId: pid, itemCode: "D-301", description: "Spent Fuel Pool — Dewatering & Liner Prep", unit: "LS",   plannedQuantity: 1,     measuredQuantity: 0.45,  approvedQuantity: 0.4,   unitRate: 285000, completionPct: 45.0, trade: "Decon" },
      { projectId: pid, itemCode: "E-401", description: "Underground Piping — Excavation & Removal", unit: "LF",   plannedQuantity: 3200,  measuredQuantity: 740,   approvedQuantity: 710,   unitRate: 185,  completionPct: 23.1, trade: "Civil" },
      { projectId: pid, itemCode: "D-501", description: "HVAC Decontamination — Reactor Bldg Ductwork", unit: "LB", plannedQuantity: 18500, measuredQuantity: 14200, approvedQuantity: 14100, unitRate: 8.50, completionPct: 76.8, trade: "Decon" },
      { projectId: pid, itemCode: "E-601", description: "Contaminated Soil Excavation — LLRW Class B", unit: "CY",  plannedQuantity: 2800,  measuredQuantity: 0,     approvedQuantity: 0,     unitRate: 450,  completionPct: 0,    trade: "Civil" },
      { projectId: pid, itemCode: "S-701", description: "Final Status Survey — Class 1 Accessible Areas", unit: "Points", plannedQuantity: 4800, measuredQuantity: 1840, approvedQuantity: 1840, unitRate: 22, completionPct: 38.3, trade: "Survey" },
    ]);

    // ── Risk Register ───────────────────────────────────────────────────────
    await db.insert(riskRegisterTable).values([
      { projectId: pid, title: "MARSSIM survey schedule slip — Class 1 areas 3 weeks behind baseline", category: "schedule", probability: 4, impact: 4, owner: "Survey Mgr", reviewDate: daysAgo(-14), status: "open", trend: "increasing", mitigation: "Add second survey crew; negotiate LSC lab priority processing.", description: "Class 1 area survey progress tracking 18% behind S-curve. Lab turnaround averaging 19 days vs. 10-day baseline." },
      { projectId: pid, title: "Groundwater contamination — Tritium above MCL at monitoring well MW-07", category: "safety", probability: 4, impact: 5, owner: "RSO", reviewDate: daysAgo(-7), status: "open", trend: "increasing", mitigation: "Install interceptor trench; notify NRC per 10 CFR 50.72; engage groundwater consultant.", description: "MW-07 Tritium at 24,800 pCi/L — above 20,000 pCi/L MCL. Three consecutive samples confirm the trend." },
      { projectId: pid, title: "SFP Pump P-101 vibration anomaly — bearing wear signature", category: "safety", probability: 3, impact: 5, owner: "Mech Eng", reviewDate: daysAgo(-3), status: "open", trend: "stable", mitigation: "Schedule bearing inspection during next planned outage; activate P-102 standby protocol.", description: "VFD diagnostic data shows 4.2 mm/s RMS vibration at 148 Hz — consistent with outer race bearing defect. P-102 is standby-ready." },
      { projectId: pid, title: "NRC license amendment backlog — 45-day processing delay confirmed", category: "regulatory", probability: 3, impact: 4, owner: "PM", reviewDate: daysAgo(-10), status: "open", trend: "stable", mitigation: "Pre-position PSDAR update; accelerate Phase 1 completion within existing license scope.", description: "NRC Region IV has confirmed 45-day amendment processing backlog, impacting SAFSTOR→DECON transition authorization." },
      { projectId: pid, title: "PCO-002 scope dispute — HVAC decon Levels 4&5 contract ambiguity", category: "cost", probability: 4, impact: 3, owner: "Contract Mgr", reviewDate: daysAgo(-5), status: "open", trend: "stable", mitigation: "Escalate to DRB; prepare detailed quantity backup; engage subcontractor exec team.", description: "Subcontractor claims Level 4/5 HVAC decon is out of scope. GC position: included in 'all contaminated ductwork' language. $124K dispute." },
      { projectId: pid, title: "Reactor vessel segmentation tooling — 16-week lead time risk", category: "schedule", probability: 3, impact: 4, owner: "Lead Engineer", reviewDate: daysAgo(-21), status: "open", trend: "stable", mitigation: "Issue LOI to tooling vendor now; evaluate rental vs. purchase; review critical path.", description: "RV segmentation tooling (plasma arc) has 16-week delivery. Current schedule allows 18 weeks, leaving 2-week float only." },
      { projectId: pid, title: "ALARA dose rate exceedance — RB Zone 3 elevation 600 (24 mR/hr)", category: "safety", probability: 3, impact: 4, owner: "RP Tech", reviewDate: daysAgo(-2), status: "open", trend: "decreasing", mitigation: "Temporary shielding installed; reduce stay time to 30 min; ALARA review complete.", description: "Zone 3 at El. 600 showing 24 mR/hr vs. 15 mR/hr design limit. Shielding blankets installed; dose rate now 17 mR/hr and trending down." },
      { projectId: pid, title: "Legacy drawing digitization gap — 847 drawings not in current DMS", category: "quality", probability: 2, impact: 2, owner: "Doc Control", reviewDate: daysAgo(-30), status: "open", trend: "stable", mitigation: "Deploy scanning contractor; prioritize P&IDs and structural drawings.", description: "Document management system shows 847 legacy drawings (pre-1985) in paper format only. FSS report requires traceable as-built references." },
    ]);

    // ── SCADA Tag Register ──────────────────────────────────────────────────
    await db.insert(tagRegisterTable).values([
      { projectId: pid, tagName: "RM-101",  address: "1:40001", dataType: "REAL", unit: "mR/hr",    protocol: "Modbus TCP", updateRateMs: 1000, description: "Gamma monitor — RB Floor El. 580" },
      { projectId: pid, tagName: "RM-102",  address: "1:40003", dataType: "REAL", unit: "mR/hr",    protocol: "Modbus TCP", updateRateMs: 1000, description: "Gamma monitor — SFP area" },
      { projectId: pid, tagName: "AT-201",  address: "3:0x0001",dataType: "REAL", unit: "Bq/m³",   protocol: "DNP3",       updateRateMs: 5000, description: "Air particulate monitor — RB HVAC inlet" },
      { projectId: pid, tagName: "TT-301",  address: "1:40010", dataType: "REAL", unit: "°F",       protocol: "Modbus TCP", updateRateMs: 2000, description: "SFP water temperature — East wall RTD" },
      { projectId: pid, tagName: "LT-401",  address: "1:40012", dataType: "REAL", unit: "ft",       protocol: "Modbus TCP", updateRateMs: 2000, description: "SFP water level — North ultrasonic" },
      { projectId: pid, tagName: "FT-501",  address: "1:40020", dataType: "REAL", unit: "gpm",      protocol: "Modbus TCP", updateRateMs: 1000, description: "Reactor coolant flow — vortex meter" },
      { projectId: pid, tagName: "PT-601",  address: "1:40030", dataType: "REAL", unit: "inWC",     protocol: "Modbus TCP", updateRateMs: 500,  description: "RB HVAC negative pressure differential" },
      { projectId: pid, tagName: "AH-701",  address: "1:40035", dataType: "REAL", unit: "inWC",     protocol: "Modbus TCP", updateRateMs: 1000, description: "HEPA filter differential pressure" },
      { projectId: pid, tagName: "CH-801",  address: "1:40040", dataType: "REAL", unit: "µS/cm",    protocol: "Modbus TCP", updateRateMs: 3000, description: "Process water conductivity" },
      { projectId: pid, tagName: "V-901",   address: "1:00001", dataType: "BOOL", unit: "Open/Shut",protocol: "Modbus TCP", updateRateMs: 500,  description: "SFP isolation valve — position feedback" },
      { projectId: pid, tagName: "AIT-102", address: "3:0x0010",dataType: "REAL", unit: "Bq/m³",   protocol: "DNP3",       updateRateMs: 5000, description: "Continuous air monitor — RB Basement" },
      { projectId: pid, tagName: "PS-1001", address: "1:40050", dataType: "REAL", unit: "inWC",     protocol: "Modbus TCP", updateRateMs: 500,  description: "Building pressure differential — main entry" },
    ]);

    // ── Loop Datasheets ─────────────────────────────────────────────────────
    await db.insert(loopDatasheetTable).values([
      { projectId: pid, instrumentTag: "RM-101",  instrumentType: "Radiation Monitor",   manufacturer: "Ludlum",          model: "2241-2",        location: "RB El. 580 — Zone 2",    processFluid: "Air",       minRange: "0",     maxRange: "1000",  units: "mR/hr",   failState: "Fail-High",  signal: "4–20 mA", notes: "Alarmed at 15 mR/hr. SIL-2 rated." },
      { projectId: pid, instrumentTag: "AT-201",  instrumentType: "Air Particulate",     manufacturer: "Eberline",        model: "ESP-1",         location: "RB HVAC inlet duct",     processFluid: "Air",       minRange: "0",     maxRange: "50",    units: "Bq/m³",   failState: "Fail-High",  signal: "4–20 mA", notes: "Filter change every 72 hrs or >10 Bq/m³." },
      { projectId: pid, instrumentTag: "TT-301",  instrumentType: "Temperature (RTD)",   manufacturer: "Rosemount",       model: "3144P",         location: "SFP East wall, 2ft depth",processFluid: "Borated H₂O",minRange: "50",   maxRange: "200",   units: "°F",      failState: "Fail-High",  signal: "4–20 mA", notes: "High-temp alarm at 165°F." },
      { projectId: pid, instrumentTag: "LT-401",  instrumentType: "Level (Ultrasonic)",  manufacturer: "Milltronics",     model: "MultiRanger 100",location: "SFP North deck",         processFluid: "Borated H₂O",minRange: "0",    maxRange: "35",    units: "ft",      failState: "Fail-Low",   signal: "4–20 mA", notes: "Low-level alarm at 23 ft — minimum shielding." },
      { projectId: pid, instrumentTag: "FT-501",  instrumentType: "Flow (Vortex)",       manufacturer: "Endress+Hauser",  model: "Prowirl F200",  location: "Reactor coolant line 2",  processFluid: "Demin H₂O", minRange: "0",    maxRange: "800",   units: "gpm",     failState: "Fail-Low",   signal: "4–20 mA", notes: "High-overshoot loop — retuning required." },
      { projectId: pid, instrumentTag: "PT-601",  instrumentType: "Pressure (Gauge)",    manufacturer: "Yokogawa",        model: "EJA110E",       location: "HVAC main supply duct",  processFluid: "Air",       minRange: "-2",    maxRange: "2",     units: "inWC",    failState: "Fail-Low",   signal: "4–20 mA", notes: "Negative pressure required — RB confinement." },
      { projectId: pid, instrumentTag: "CH-801",  instrumentType: "Conductivity",        manufacturer: "Mettler-Toledo",  model: "M400",          location: "Process water return hdr",processFluid: "Process H₂O",minRange: "0",    maxRange: "100",   units: "µS/cm",   failState: "Fail-Safe",  signal: "4–20 mA", notes: "High conductivity indicates decon chemical carry-over." },
      { projectId: pid, instrumentTag: "AIT-102", instrumentType: "Continuous Air Mon.", manufacturer: "Eberline",        model: "AMS-4",         location: "RB Basement — Zone 4",   processFluid: "Air",       minRange: "0",     maxRange: "100",   units: "Bq/m³",   failState: "Fail-High",  signal: "4–20 mA", notes: "Basement location — highest contamination risk area." },
    ]);

    // ── Loop Performance ────────────────────────────────────────────────────
    await db.insert(loopPerformanceTable).values([
      { projectId: pid, loopTag: "RM-101", controllerType: "PID", kp: 2.1, ki: 0.08, kd: 0.0,  overshootPct: 4.2,  settleTimeSec: 18,  setpoint: 50,    processVar: 48.3,  tuningMethod: "IMC-PID",  status: "active",        notes: "Well-tuned. Radiation loop — conservative gains.", tuneDate: weeksAgo(8) },
      { projectId: pid, loopTag: "TT-301", controllerType: "PID", kp: 1.8, ki: 0.12, kd: 0.05, overshootPct: 8.7,  settleTimeSec: 42,  setpoint: 85,    processVar: 87.2,  tuningMethod: "Ziegler-Nichols", status: "active",  notes: "Slight overshoot acceptable. Review Ki if PV stays >85°F.", tuneDate: weeksAgo(12) },
      { projectId: pid, loopTag: "LT-401", controllerType: "PID", kp: 3.2, ki: 0.05, kd: 0.02, overshootPct: 1.8,  settleTimeSec: 12,  setpoint: 24,    processVar: 23.8,  tuningMethod: "IMC-PID",  status: "active",        notes: "Excellent response. SFP level is tight-tolerance — critical.", tuneDate: weeksAgo(6) },
      { projectId: pid, loopTag: "FT-501", controllerType: "PID", kp: 0.9, ki: 0.22, kd: 0.0,  overshootPct: 22.4, settleTimeSec: 95,  setpoint: 450,   processVar: 461,   tuningMethod: "Manual",   status: "needs-retuning", notes: "OVERSHOOT EXCESSIVE. Reduce Ki from 0.22 to 0.08; add Kd=0.05. Reactor coolant flow — retune ASAP.", tuneDate: weeksAgo(20) },
      { projectId: pid, loopTag: "PT-601", controllerType: "PID", kp: 1.5, ki: 0.10, kd: 0.03, overshootPct: 6.1,  settleTimeSec: 28,  setpoint: -0.5,  processVar: -0.48, tuningMethod: "Cohen-Coon", status: "active",       notes: "Building neg. pressure within spec. Monitor during high decon activity.", tuneDate: weeksAgo(4) },
      { projectId: pid, loopTag: "CH-801", controllerType: "PID", kp: 2.4, ki: 0.15, kd: 0.0,  overshootPct: 3.9,  settleTimeSec: 35,  setpoint: 10.2,  processVar: 10.1,  tuningMethod: "IMC-PID",  status: "active",        notes: "Stable. Spike to 18.4 µS/cm on Week 12 — correlated with decon chemical flush.", tuneDate: weeksAgo(10) },
    ]);

    // ── Motor Assets ────────────────────────────────────────────────────────
    await db.insert(motorAssetTable).values([
      { projectId: pid, assetTag: "SFP-P101",  description: "SFP Primary Circulation Pump — safety-critical",  motorHp: 75,  voltage: "480V 3Φ", frame: "286TS", fla: 88.5,  ratedRpm: 2350, starterType: "VFD", vfdMake: "Allen-Bradley", vfdModel: "PowerFlex 753",  vfdKva: 8.5, location: "RB Pump Room A — Level 580",  status: "active",   notes: "VFD alarm: 4.2 mm/s vibration at 148 Hz. Bearing inspection due." },
      { projectId: pid, assetTag: "SFP-P102",  description: "SFP Backup Circulation Pump — standby",            motorHp: 75,  voltage: "480V 3Φ", frame: "286TS", fla: 88.5,  ratedRpm: 2350, starterType: "DOL", vfdMake: "",             vfdModel: "",             vfdKva: null,location: "RB Pump Room A — Level 580",  status: "standby",  notes: "Auto-start on P-101 trip. Last tested Week 18." },
      { projectId: pid, assetTag: "HVAC-FAN-A",description: "RB HVAC Supply Fan — primary filtration train",    motorHp: 40,  voltage: "480V 3Φ", frame: "254TC", fla: 48.4,  ratedRpm: 1780, starterType: "VFD", vfdMake: "Yaskawa",       vfdModel: "A1000 A4015",   vfdKva: 5.2, location: "RB HVAC Room — Roof Level",   status: "active",   notes: "Running 62 Hz to maintain -0.5 inWC building pressure." },
      { projectId: pid, assetTag: "HVAC-FAN-B",description: "RB HVAC Exhaust Fan — HEPA train",                 motorHp: 40,  voltage: "480V 3Φ", frame: "254TC", fla: 48.4,  ratedRpm: 1780, starterType: "VFD", vfdMake: "Yaskawa",       vfdModel: "A1000 A4015",   vfdKva: 5.2, location: "RB HVAC Room — Roof Level",   status: "active",   notes: "HEPA ΔP at 1.82 inWC — approaching 2.0 inWC change-out limit." },
      { projectId: pid, assetTag: "SUP-P301",  description: "Process Water Supply Pump — decon system",          motorHp: 15,  voltage: "460V 3Φ", frame: "215TC", fla: 19.2,  ratedRpm: 1750, starterType: "VFD", vfdMake: "Allen-Bradley", vfdModel: "PowerFlex 525",  vfdKva: 2.1, location: "Process Water Skid — Turbine Bldg", status: "active", notes: "Flow rate 95 gpm avg. Seal replaced Week 14." },
      { projectId: pid, assetTag: "EXH-C401",  description: "Charcoal Exhaust Fan — activated carbon filter",   motorHp: 25,  voltage: "480V 3Φ", frame: "215TC", fla: 30.6,  ratedRpm: 1780, starterType: "DOL", vfdMake: "",             vfdModel: "",             vfdKva: null,location: "RB Exhaust Stack — Roof Level",status: "active",   notes: "Charcoal filter change due at Week 24. Noble gas monitoring active." },
    ]);

    // ── OEE Records (decon line, 8 weeks of shifts) ─────────────────────────
    await db.insert(oeeRecordTable).values([
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(8), shift: "Day",   plannedTimeMin: 480, availabilityPct: 91.2, performancePct: 87.4, qualityPct: 98.1, oeePct: 78.2, goodParts: 2480, rejectParts: 47 },
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(8), shift: "Night", plannedTimeMin: 480, availabilityPct: 88.5, performancePct: 91.2, qualityPct: 97.8, oeePct: 79.0, goodParts: 2510, rejectParts: 56 },
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(6), shift: "Day",   plannedTimeMin: 480, availabilityPct: 93.4, performancePct: 85.1, qualityPct: 98.8, oeePct: 78.6, goodParts: 2520, rejectParts: 29 },
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(6), shift: "Night", plannedTimeMin: 480, availabilityPct: 89.7, performancePct: 88.9, qualityPct: 99.1, oeePct: 79.0, goodParts: 2580, rejectParts: 23 },
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(4), shift: "Day",   plannedTimeMin: 480, availabilityPct: 84.2, performancePct: 89.3, qualityPct: 97.2, oeePct: 73.1, goodParts: 2340, rejectParts: 68, notes: "P-101 bearing alarm caused 55-min unplanned downtime" },
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(4), shift: "Night", plannedTimeMin: 480, availabilityPct: 85.1, performancePct: 90.4, qualityPct: 96.9, oeePct: 74.4, goodParts: 2370, rejectParts: 75 },
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(2), shift: "Day",   plannedTimeMin: 480, availabilityPct: 92.8, performancePct: 86.7, qualityPct: 99.3, oeePct: 79.9, goodParts: 2590, rejectParts: 18 },
      { projectId: pid, lineName: "Decon Crew Alpha", recordDate: weeksAgo(2), shift: "Night", plannedTimeMin: 480, availabilityPct: 94.1, performancePct: 84.2, qualityPct: 98.7, oeePct: 78.3, goodParts: 2540, rejectParts: 33 },
    ]);

    // ── EVM Snapshots ────────────────────────────────────────────────────────
    await db.insert(evmSnapshotsTable).values([
      { projectId: pid, periodLabel: "Week 4",  periodDate: weeksAgo(20), plannedPct: 8.0,  earnedPct: 7.2,  actualCost: 342000,  notes: "Mobilisation period — minor under-run." },
      { projectId: pid, periodLabel: "Week 8",  periodDate: weeksAgo(16), plannedPct: 16.0, earnedPct: 14.1, actualCost: 698000,  notes: "SFP dewatering slower than planned." },
      { projectId: pid, periodLabel: "Week 12", periodDate: weeksAgo(12), plannedPct: 25.0, earnedPct: 21.8, actualCost: 1121000, notes: "PCO-002 dispute impacting Turbine Bldg crew." },
      { projectId: pid, periodLabel: "Week 16", periodDate: weeksAgo(8),  plannedPct: 33.0, earnedPct: 28.4, actualCost: 1582000, notes: "MW-07 groundwater response cost added. CPI=0.87." },
      { projectId: pid, periodLabel: "Week 20", periodDate: weeksAgo(4),  plannedPct: 42.0, earnedPct: 36.1, actualCost: 2213000, notes: "SPI=0.86, CPI=0.88. EAC trending $2.4M over BAC." },
    ]);

    // ── Change Log ───────────────────────────────────────────────────────────
    await db.insert(changeLogTable).values([
      { projectId: pid, changeRef: "CCN-001", title: "Groundwater monitoring expansion — Perimeter wells P-7 through P-12", description: "MW-07 Tritium exceedance triggered mandatory NRC groundwater monitoring expansion per 10 CFR 50.75(g). 6 new monitoring wells installed.", requestedBy: "RSO / NRC", status: "approved",  costImpact: 287000,  scheduleImpactDays: 14,  dateSubmitted: daysAgo(45), dateDecided: daysAgo(38) },
      { projectId: pid, changeRef: "PCO-002", title: "HVAC decon scope increase — RB Levels 4 & 5 ductwork",               description: "Subcontractor claims Levels 4 & 5 out of scope. GC position: included in 'all contaminated ductwork' contract language. DRB hearing scheduled.", requestedBy: "Subcontractor",  status: "pending",   costImpact: 124000,  scheduleImpactDays: 8,   dateSubmitted: daysAgo(28) },
      { projectId: pid, changeRef: "PCO-003", title: "SFP liner inspection — added per NRC confirmatory action letter",      description: "NRC CAL requires full SFP liner inspection prior to Phase 2. Scope includes ultrasonic testing of 840 LF weld seams.", requestedBy: "NRC / PM",    status: "approved",  costImpact: 96000,   scheduleImpactDays: 5,   dateSubmitted: daysAgo(60), dateDecided: daysAgo(52) },
      { projectId: pid, changeRef: "CCN-004", title: "Accelerated MARSSIM survey — 2 additional survey crews, Class 1",     description: "Acceleration directive to recover 3-week schedule slip. Two additional survey crews added for 6 weeks. No cost increase — absorbed in G&A.", requestedBy: "PM",           status: "pending",   costImpact: 0,        scheduleImpactDays: -12, dateSubmitted: daysAgo(5) },
    ]);

    // ── Cybersecurity Findings ───────────────────────────────────────────────
    await db.insert(cyberFindingTable).values([
      { projectId: pid, findingRef: "CF-001", title: "Unauthenticated Modbus TCP access to radiation monitors RM-101 and RM-102", category: "network",   severity: "critical", status: "open",         affectedSystem: "Radiation monitoring system (SCADA)", description: "Modbus TCP protocol provides no authentication. RM-101 and RM-102 measurement data could be spoofed — creating false clearance levels for occupied areas.", recommendation: "Implement Modbus TCP Security (TLS) per IEC 62351-6; or segment radiation monitors to isolated read-only network.", framework: "iec62443", controlRef: "SR-3.1 Communication Integrity" },
      { projectId: pid, findingRef: "CF-002", title: "Default credentials on SCADA workstation SW-2 — RB control room",          category: "access",    severity: "high",     status: "open",         affectedSystem: "SCADA workstation SW-2",               description: "SW-2 running Windows Server 2019. Administrator account using factory default password. Physical access to RB control room is controlled but workstation is exposed to plant LAN.", recommendation: "Rotate all credentials; enforce password complexity policy; enable Windows Defender Credential Guard.", framework: "nist80082", controlRef: "IA-5 Authenticator Management" },
      { projectId: pid, findingRef: "CF-003", title: "DNP3 protocol without authentication — continuous air monitors AIT-102 and AT-201", category: "network", severity: "medium",  status: "in-progress", affectedSystem: "Continuous air monitoring (DNP3)",     description: "DNP3 Secure Authentication (SA) Level 2 not enabled. Air monitor data integrity cannot be guaranteed over the plant LAN.", recommendation: "Enable DNP3 SA Level 2 per IEEE 1815-2012; implement HMAC-SHA-256 authentication.", framework: "iec62443", controlRef: "SR-3.1 / SR-1.3" },
      { projectId: pid, findingRef: "CF-004", title: "Unencrypted remote access session from contractor network (RDP port 3389)", category: "remote",    severity: "high",     status: "open",         affectedSystem: "Plant network / remote access",        description: "Contractor VPN session observed using unencrypted RDP directly to SCADA server. No jump server or session recording in place.", recommendation: "Implement privileged access workstation (PAW); enforce VPN with MFA; deploy jump server with session recording per NIST SP 800-82 Rev 3.", framework: "nist80082", controlRef: "AC-17 Remote Access" },
    ]);

    // ── Compliance Checks (IEC 62443 + NIST SP 800-82) ──────────────────────
    await db.insert(complianceCheckTable).values([
      { projectId: pid, framework: "iec62443",  controlId: "SR-3.1",  status: "non-compliant", evidence: "Modbus TCP with no encryption — CF-001",           notes: "Critical gap — radiation monitor data integrity at risk." },
      { projectId: pid, framework: "iec62443",  controlId: "SR-5.1",  status: "non-compliant", evidence: "Plant LAN carries both SCADA and office traffic",   notes: "Network segmentation not implemented." },
      { projectId: pid, framework: "iec62443",  controlId: "SR-1.1",  status: "compliant",     evidence: "Badge access + biometric at RB control room entry", notes: "Physical access controls are adequate." },
      { projectId: pid, framework: "iec62443",  controlId: "SR-2.1",  status: "compliant",     evidence: "SCADA operator role permissions reviewed Q4",       notes: "Role-based access is configured." },
      { projectId: pid, framework: "iec62443",  controlId: "SR-6.1",  status: "compliant",     evidence: "SIEM logging active — 90-day retention",            notes: "Audit logs captured and retained." },
      { projectId: pid, framework: "nist80082", controlId: "AC-2",    status: "non-compliant", evidence: "SW-2 default credentials — CF-002",               notes: "Account management policy not enforced on all systems." },
      { projectId: pid, framework: "nist80082", controlId: "IA-5",    status: "non-compliant", evidence: "Default password on SCADA workstation",            notes: "Authenticator policy not in place." },
      { projectId: pid, framework: "nist80082", controlId: "AU-2",    status: "compliant",     evidence: "All SCADA events logged to SIEM",                 notes: "Audit event catalog up to date." },
      { projectId: pid, framework: "nist80082", controlId: "CM-2",    status: "non-compliant", evidence: "No baseline config document for SCADA servers",   notes: "Configuration baseline not documented." },
      { projectId: pid, framework: "nist80082", controlId: "SC-7",    status: "non-compliant", evidence: "Plant LAN not segmented from corporate network",   notes: "Boundary protection not implemented." },
    ]);

    res.json({ projectId: pid, existed: false });
  } catch (err: any) {
    console.error("[DemoSeed]", err?.message);
    res.status(500).json({ error: "seed_failed", detail: err?.message });
  }
});

export default router;
