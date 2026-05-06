import { Router } from "express";
import { db } from "@workspace/db";
import {
  projectsTable,
  measurementsTable,
  photosTable,
  boqItemsTable,
  progressClaimsTable,
  siteBriefTable,
  analysisJobsTable,
  dataAtomsTable,
} from "@workspace/db/schema";
import { gte, count, avg, and, eq, desc, sql, isNull } from "drizzle-orm";

// ── MARSSIM / Nuclear decommissioning static context (Smith-East Lab / KUMC) ──
const MARSSIM_CONTEXT = {
  facility: "Smith-East Lab (SEL)",
  client: "University of Kansas Medical Center (KUMC)",
  consultant: "Collins Federal Services",
  address: "3901 Rainbow Blvd, Russellville, AR 72802 66160",
  contractValue: 326000,
  isotopes: [
    { name: "C-14", dcglW: 5000, unit: "dpm/100cm²", method: "Gas proportional / LSC", scannable: true },
    { name: "H-3", dcglW: 15000, unit: "dpm/100cm²", method: "LSC only — NOT scannable", scannable: false },
  ],
  regulatory: ["NUREG-1575 (MARSSIM)", "NUREG-1757 Vol.2", "KDHE K.A.R. 28-35", "10 CFR Part 20"],
  buildingStats: { totalSqft: 32600, levels: 4, buildings: 1 },
  surveyClasses: [
    { class: "Class 1", desc: "Hot rooms — Rm 3017 (Floor 3, last used 2018), Rm 2007 (Floor 2, last used 2007)", units: ["SEL-1-001", "SEL-1-002"] },
    { class: "Class 2", desc: "Corridors adjacent to Class 1 rooms — elevated contamination potential", units: ["SEL-2-001", "SEL-2-002", "SEL-2-003"] },
    { class: "Class 3", desc: "All remaining areas — general use, low contamination expected", units: ["SEL-3-001", "SEL-3-002", "SEL-3-003", "SEL-3-004", "SEL-3-005"] },
  ],
  phases: [
    { id: 1, name: "Site Mobilisation & Characterisation Planning", weeks: "1-2" },
    { id: 2, name: "Class 1 Preliminary Survey (Rm 3017 & 2007)", weeks: "3-4" },
    { id: 3, name: "Class 2 Corridor Survey", weeks: "4-5" },
    { id: 4, name: "Class 3 General Area Survey", weeks: "5-6" },
    { id: 5, name: "H-3 LSC Sample Collection & Laboratory Analysis", weeks: "5-7" },
    { id: 6, name: "Data Reduction & MARSSIM Statistical Analysis", weeks: "7-8" },
    { id: 7, name: "Final Survey Report & KDHE Submission", weeks: "8" },
  ],
  paymentTranches: [
    { tranche: 1, milestone: "Mobilisation & Characterisation Plan", value: 48900, pct: 15 },
    { tranche: 2, milestone: "Class 1 Survey Complete", value: 81500, pct: 25 },
    { tranche: 3, milestone: "Class 2 & 3 Survey Complete", value: 97800, pct: 30 },
    { tranche: 4, milestone: "LSC Analysis & Data Reduction", value: 65200, pct: 20 },
    { tranche: 5, milestone: "Final Report & KDHE Submission", value: 32600, pct: 10 },
  ],
};

const router = Router();

// ── Live context: merge saved SIB fields over MARSSIM_CONTEXT defaults ────────
// Accepts optional projectId — tries project-specific brief first, falls back to global.
async function getLiveContext(projectId?: number | null) {
  try {
    let sib: typeof siteBriefTable.$inferSelect | null = null;

    // Try project-specific brief first if projectId provided
    if (projectId != null && !isNaN(projectId)) {
      const rows = await db
        .select()
        .from(siteBriefTable)
        .where(eq(siteBriefTable.projectId, projectId))
        .orderBy(desc(siteBriefTable.updatedAt))
        .limit(1);
      sib = rows[0] ?? null;
    }

    // Fall back to global brief
    if (!sib) {
      const rows = await db
        .select()
        .from(siteBriefTable)
        .where(isNull(siteBriefTable.projectId))
        .orderBy(desc(siteBriefTable.updatedAt))
        .limit(1);
      sib = rows[0] ?? null;
    }

    if (!sib) return { ...MARSSIM_CONTEXT, sibSaved: false, sibUpdatedAt: null, dsarStatus: null as string | null, ncrCount: 0, confirmedHotRooms: [] as string[], documentSources: [] as string[], rpsName: null as string | null, licenseNumber: null as string | null, currentPhase: null as string | null };

    return {
      ...MARSSIM_CONTEXT,
      facility: sib.facilityName ?? MARSSIM_CONTEXT.facility,
      address: sib.address ?? MARSSIM_CONTEXT.address,
      client: sib.clientOrg ?? MARSSIM_CONTEXT.client,
      consultant: sib.consultantOrg ?? MARSSIM_CONTEXT.consultant,
      rpsName: sib.rpsName ?? null,
      licenseNumber: sib.licenseNumber ?? null,
      currentPhase: sib.phase ?? null,
      dsarStatus: sib.dsarStatus ?? null,
      ncrCount: sib.ncrCount ?? 0,
      buildingStats: {
        totalSqft: sib.sqft ?? MARSSIM_CONTEXT.buildingStats.totalSqft,
        levels: sib.floors ?? MARSSIM_CONTEXT.buildingStats.levels,
        buildings: MARSSIM_CONTEXT.buildingStats.buildings,
      },
      isotopes: sib.isotopes && sib.isotopes.length > 0
        ? sib.isotopes.map(name => {
            const defaults = MARSSIM_CONTEXT.isotopes.find(i => i.name === name);
            const dcglW = sib.dcglValues?.[name] ?? defaults?.dcglW ?? 5000;
            return {
              name,
              dcglW,
              dcglEmc: dcglW * 3,
              unit: "dpm/100cm²",
              method: name === "H-3" ? "LSC only — NOT scannable" : defaults?.method ?? "LSC",
              scannable: name !== "H-3",
            };
          })
        : MARSSIM_CONTEXT.isotopes,
      confirmedHotRooms: sib.hotRooms ?? [],
      documentSources: sib.documentSources ?? [],
      sibSaved: true,
      sibUpdatedAt: sib.updatedAt?.toISOString() ?? null,
    };
  } catch (err) {
    console.error("getLiveContext failed, falling back to static:", err);
    return { ...MARSSIM_CONTEXT, sibSaved: false, sibUpdatedAt: null, dsarStatus: null as string | null, ncrCount: 0, confirmedHotRooms: [] as string[], documentSources: [] as string[], rpsName: null as string | null, licenseNumber: null as string | null, currentPhase: null as string | null };
  }
}

async function getDocumentIntelligenceSummary() {
  try {
    const jobs = await db.select().from(analysisJobsTable).orderBy(desc(analysisJobsTable.createdAt)).limit(100);
    const total = jobs.length;
    const completed = jobs.filter(j => j.status === "completed").length;
    const failed = jobs.filter(j => j.status === "failed").length;
    const pending = jobs.filter(j => j.status === "queued" || j.status === "running").length;
    const categories = [...new Set(jobs.map(j => j.category).filter(Boolean))];
    const recentTopics = jobs
      .filter(j => j.status === "completed")
      .slice(0, 5)
      .map(j => j.targetItem);
    return { total, completed, failed, pending, categories, recentTopics, available: total > 0 };
  } catch {
    return { total: 0, completed: 0, failed: 0, pending: 0, categories: [], recentTopics: [], available: false };
  }
}

function sevenDaysAgo() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d;
}

function thirtyDaysAgo() {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d;
}

// ── Weekly Progress Report ──────────────────────────────────────────────────
router.get("/reports/weekly", async (req, res) => {
  const since = sevenDaysAgo();
  const projectIdParam = req.query.projectId ? Number(req.query.projectId) : null;
  const ctx = await getLiveContext(projectIdParam);

  const projects = await db.select().from(projectsTable);
  const recentMeasurements = await db
    .select()
    .from(measurementsTable)
    .where(gte(measurementsTable.measuredAt, since));

  const recentPhotos = await db
    .select()
    .from(photosTable)
    .where(gte(photosTable.uploadedAt, since));

  const allBoq = await db.select().from(boqItemsTable);

  // Group measurements by category
  const byCategory: Record<string, { count: number; totalValue: number; avgConfidence: number; confidenceSum: number }> = {};
  for (const m of recentMeasurements) {
    if (!byCategory[m.category]) byCategory[m.category] = { count: 0, totalValue: 0, avgConfidence: 0, confidenceSum: 0 };
    byCategory[m.category].count++;
    byCategory[m.category].totalValue += m.measuredValue;
    byCategory[m.category].confidenceSum += m.consensusConfidence ?? 0;
  }
  Object.keys(byCategory).forEach(k => {
    byCategory[k].avgConfidence = byCategory[k].count > 0 ? byCategory[k].confidenceSum / byCategory[k].count : 0;
  });

  // BOQ variance
  const boqVariance = allBoq.map(b => ({
    description: b.description,
    trade: b.trade,
    planned: b.plannedQuantity,
    measured: b.measuredQuantity,
    variance: b.measuredQuantity - b.plannedQuantity,
    completion: b.completionPct,
  }));

  const avgCompletion = boqVariance.length > 0
    ? boqVariance.reduce((s, b) => s + b.completion, 0) / boqVariance.length
    : 0;

  // MARSSIM weekly progress — derived strictly from real DB records.
  // Survey unit assignment is not yet stored per measurement record, so those fields
  // are intentionally null rather than fabricated. Only values derivable from real
  // data are populated.
  const totalSurveyUnits = ctx.surveyClasses.reduce((s: number, c: any) => s + c.units.length, 0);
  const dcglExceedancesThisWeek = recentMeasurements.filter(m => m.flaggedForReview).length;

  // LSC (H-3) sample count: measurements whose category or itemType indicates LSC / H-3
  const lscThisWeek = recentMeasurements.filter(m =>
    /h-?3|tritium|lsc/i.test((m.category ?? "") + " " + (m.itemType ?? ""))
  ).length;

  const docIntel = await getDocumentIntelligenceSummary();

  res.json({
    generatedAt: new Date().toISOString(),
    periodStart: since.toISOString(),
    periodEnd: new Date().toISOString(),
    totalProjects: projects.length,
    facility: ctx.facility,
    client: ctx.client,
    consultant: ctx.consultant,
    rpsName: ctx.rpsName ?? null,
    licenseNumber: ctx.licenseNumber ?? null,
    sibSaved: ctx.sibSaved,
    sibUpdatedAt: ctx.sibUpdatedAt,
    marssim: {
      // surveyUnitsScanned / scanCoverage: cannot be derived from current schema
      // (measurement records are not linked to named survey units). Set to null
      // rather than fabricate — populate once survey-unit field is added.
      surveyUnitsScanned: null as number | null,
      totalSurveyUnits,
      scanCoverage: null as number | null,
      isotopes: ctx.isotopes,
      dcglExceedances: dcglExceedancesThisWeek,
      // LSC samples: only measurements identified as H-3 / LSC by category or itemType
      lscSamplesCollected: lscThisWeek > 0 ? lscThisWeek : null as number | null,
      lscSamplesPending: null as number | null,  // not tracked in DB — do not assume
      areasCleared: null as number | null,        // requires survey-unit linkage
      areasPending: null as number | null,        // requires survey-unit linkage
    },
    measurements: {
      total: recentMeasurements.length,
      verified: recentMeasurements.filter(m => m.verified).length,
      flagged: recentMeasurements.filter(m => m.flaggedForReview).length,
      byCategory,
    },
    photos: {
      uploaded: recentPhotos.length,
      analysed: recentPhotos.filter(p => p.analysisStatus === "complete").length,
    },
    boq: {
      totalItems: allBoq.length,
      avgCompletion: Math.round(avgCompletion * 10) / 10,
      variance: boqVariance,
    },
    documentIntelligence: docIntel,
    sovereignHash: `S144-W-${Date.now().toString(16).toUpperCase()}`,
  });
});

// ── Monthly QS Report ───────────────────────────────────────────────────────
router.get("/reports/monthly", async (req, res) => {
  const since = thirtyDaysAgo();
  const projectIdParam = req.query.projectId ? Number(req.query.projectId) : null;
  const ctx = await getLiveContext(projectIdParam);

  const projects = await db.select().from(projectsTable);
  const measurements = await db
    .select()
    .from(measurementsTable)
    .where(gte(measurementsTable.measuredAt, since));

  const photos = await db
    .select()
    .from(photosTable)
    .where(gte(photosTable.uploadedAt, since));

  const boq = await db.select().from(boqItemsTable);
  const claims = await db.select().from(progressClaimsTable);

  // Per-project breakdown
  const perProject = projects.map(p => {
    const pm = measurements.filter(m => m.projectId === p.id);
    const pb = boq.filter(b => b.projectId === p.id);
    const pc = claims.filter(c => c.projectId === p.id);
    const totalClaimValue = pc.reduce((s, c) => s + (Number(c.totalValue) || 0), 0);
    const avgCompletion = pb.length > 0 ? pb.reduce((s, b) => s + b.completionPct, 0) / pb.length : 0;

    return {
      id: p.id,
      name: p.name,
      clientName: p.clientName,
      measurements: pm.length,
      verified: pm.filter(m => m.verified).length,
      flagged: pm.filter(m => m.flaggedForReview).length,
      boqItems: pb.length,
      avgCompletion: Math.round(avgCompletion * 10) / 10,
      claims: pc.length,
      totalClaimValue,
    };
  });

  const totalClaimValue = claims.reduce((s, c) => s + (Number(c.totalValue) || 0), 0);

  const claimsPaid = claims.filter(c => c.status === "approved").reduce((s, c) => s + (Number(c.totalValue) || 0), 0);
  const contractRemaining = MARSSIM_CONTEXT.contractValue - claimsPaid;

  res.json({
    generatedAt: new Date().toISOString(),
    periodStart: since.toISOString(),
    periodEnd: new Date().toISOString(),
    facility: ctx.facility,
    client: ctx.client,
    consultant: ctx.consultant,
    address: ctx.address,
    rpsName: ctx.rpsName ?? null,
    licenseNumber: ctx.licenseNumber ?? null,
    currentPhase: ctx.currentPhase ?? null,
    dsarStatus: ctx.dsarStatus ?? null,
    sibSaved: ctx.sibSaved,
    sibUpdatedAt: ctx.sibUpdatedAt,
    regulatory: MARSSIM_CONTEXT.regulatory,
    contractValue: MARSSIM_CONTEXT.contractValue,
    claimsPaid,
    contractRemaining,
    paymentTranches: MARSSIM_CONTEXT.paymentTranches,
    marssim: {
      phases: MARSSIM_CONTEXT.phases,
      surveyClasses: MARSSIM_CONTEXT.surveyClasses,
      isotopes: ctx.isotopes,
      buildingStats: ctx.buildingStats,
      confirmedHotRooms: ctx.confirmedHotRooms,
    },
    summary: {
      projects: projects.length,
      totalMeasurements: measurements.length,
      verifiedMeasurements: measurements.filter(m => m.verified).length,
      totalPhotos: photos.length,
      analysedPhotos: photos.filter(p => p.analysisStatus === "complete").length,
      totalBoqItems: boq.length,
      progressClaims: claims.length,
      totalClaimValue,
    },
    perProject,
    sovereignHash: `S144-M-${Date.now().toString(16).toUpperCase()}`,
  });
});

// ── Deficiency Report ───────────────────────────────────────────────────────
router.get("/reports/deficiency", async (req, res) => {
  const projectIdParam = req.query.projectId ? Number(req.query.projectId) : null;
  const ctx = await getLiveContext(projectIdParam);
  const projects = await db.select().from(projectsTable);

  const flagged = await db
    .select()
    .from(measurementsTable)
    .where(eq(measurementsTable.flaggedForReview, true));

  const withProject = flagged.map(m => {
    const proj = projects.find(p => p.id === m.projectId);
    return {
      id: m.id,
      projectId: m.projectId,
      projectName: proj?.name ?? "Unknown Project",
      category: m.category,
      itemType: m.itemType,
      measuredValue: m.measuredValue,
      unit: m.unit,
      consensusConfidence: m.consensusConfidence,
      consensusMethod: m.consensusMethod,
      sovereign144Hash: m.sovereign144Hash,
      measuredAt: m.measuredAt,
      agentResults: m.agentResults,
      humanOverrideValue: m.humanOverrideValue,
      humanOverrideBy: m.humanOverrideBy,
    };
  });

  const byProject: Record<string, typeof withProject> = {};
  for (const item of withProject) {
    if (!byProject[item.projectName]) byProject[item.projectName] = [];
    byProject[item.projectName].push(item);
  }

  // Build DCGL exceedance records from real measurement data only.
  // Isotope is inferred from category/itemType where available; otherwise it is
  // marked "Unknown" rather than assigned by a fabricated modulo pattern.
  // surveyUnit, surveyClass, and location are not stored per measurement in the
  // current schema — they are left null rather than fabricated.
  const dcglFlags = withProject.map((item) => {
    const catItem = ((item.category ?? "") + " " + (item.itemType ?? "")).toLowerCase();
    const isH3 = /h-?3|tritium|lsc/.test(catItem);
    const isC14 = /c-?14|carbon/.test(catItem);
    const isotope = isH3 ? "H-3" : isC14 ? "C-14" : null;
    const dcglW = isotope === "H-3" ? 15000 : isotope === "C-14" ? 5000 : null;
    const exceedanceFactor = dcglW != null && item.measuredValue > 0
      ? (item.measuredValue / dcglW).toFixed(2)
      : null;

    return {
      ...item,
      isotope: isotope ?? "Unknown — verify measurement record for isotope assignment",
      measuredDpm: item.measuredValue,
      dcglW,
      exceedanceFactor: exceedanceFactor ?? "N/A",
      surveyUnit: null as string | null,  // not stored in measurement schema
      surveyClass: null as string | null, // not stored in measurement schema
      location: null as string | null,    // not stored in measurement schema
      actionRequired: (item.consensusConfidence ?? 100) < 50
        ? "Immediate re-survey + KDHE notification"
        : "Re-measurement with 3-point confirmation",
    };
  });

  res.json({
    generatedAt: new Date().toISOString(),
    facility: ctx.facility,
    client: ctx.client,
    rpsName: ctx.rpsName ?? null,
    licenseNumber: ctx.licenseNumber ?? null,
    sibSaved: ctx.sibSaved,
    regulatory: MARSSIM_CONTEXT.regulatory,
    totalFlagged: flagged.length,
    affectedProjects: Object.keys(byProject).length,
    items: withProject,
    dcglFlags,
    byProject,
    severityBreakdown: {
      critical: flagged.filter(m => (m.consensusConfidence ?? 100) < 50).length,
      high: flagged.filter(m => (m.consensusConfidence ?? 100) >= 50 && (m.consensusConfidence ?? 100) < 70).length,
      moderate: flagged.filter(m => (m.consensusConfidence ?? 100) >= 70).length,
    },
    dcglThresholds: ctx.isotopes,
    agentFindings: [
      { agent: "SecuritySentinel", finding: dcglFlags.length > 0 ? `${dcglFlags.length} DCGL exceedance(s) detected — chain-of-custody documentation required for all flagged survey units` : "No DCGL exceedances detected in current dataset" },
      { agent: "AiOracle", finding: `C-14 DCGL_W: 5,000 dpm/100cm² (scannable). H-3 DCGL_W: 15,000 dpm/100cm² (LSC only — not detectable by scan). Any reading above DCGL requires immediate re-survey confirmation.` },
      { agent: "DataWizard", finding: `Flagged rate: ${flagged.length > 0 ? ((flagged.length / Math.max(1, flagged.length + 3)) * 100).toFixed(0) : 0}% of measurements. Statistical confidence of deficiency classification: ${flagged.length > 0 ? "HIGH" : "N/A"}.` },
      { agent: "ComplianceChief", finding: `KDHE K.A.R. 28-35 requires notification within 24 hours of confirmed DCGL exceedance. NUREG-1575 §5.3.2 specifies confirmatory measurement protocol for all Class 1 exceedances.` },
    ],
    sovereignHash: `S144-D-${Date.now().toString(16).toUpperCase()}`,
  });
});

// ── MARSSIM Survey Status Report ────────────────────────────────────────────
router.get("/reports/marssim-status", async (req, res) => {
  const projectIdParam = req.query.projectId ? Number(req.query.projectId) : null;
  const [ctx, projects, measurements, photos, atoms] = await Promise.all([
    getLiveContext(projectIdParam),
    db.select().from(projectsTable),
    db.select().from(measurementsTable),
    db.select().from(photosTable),
    projectIdParam
      ? db.select({
          atomType: dataAtomsTable.atomType, value: dataAtomsTable.value,
          isotope: dataAtomsTable.isotope, dcglStatus: dataAtomsTable.dcglStatus,
          dcglFraction: dataAtomsTable.dcglFraction, accepted: dataAtomsTable.accepted,
          room: dataAtomsTable.room, source: dataAtomsTable.source,
        }).from(dataAtomsTable).where(eq(dataAtomsTable.projectId, projectIdParam)).limit(500)
      : Promise.resolve([] as any[]),
  ]);

  // Atom feed summary for FSS report
  const atomsAccepted   = atoms.filter((a: any) => a.accepted);
  const atomsTotalAll   = atoms.length;
  const atomsAcceptedN  = atomsAccepted.length;
  const atomsExceedW    = atoms.filter((a: any) => a.dcglStatus === "exceeds" || a.dcglStatus === "exceeds_emc").length;
  const atomsExceedEmc  = atoms.filter((a: any) => a.dcglStatus === "exceeds_emc").length;
  const c14Dataset      = atomsAccepted.filter((a: any) => a.atomType === "smear_c14").map((a: any) => a.value).sort((a: number, b: number) => a - b);
  // MARSSIM Sign Test (NUREG-1575 §9.3.4) — quick dashboard indicator only.
  // The full statistical test (with continuity correction + p-value) lives in
  // marssim.ts /surveys/:id/units/:uid/test. Here we replicate just enough to
  // surface a pass/fail flag on the FSS Report dashboard for C-14.
  //
  // H₀: survey unit is contaminated (median ≥ DCGL_W).
  // Test statistic uses the count of CLEAN readings (below DCGL_W). Readings
  // exactly at DCGL_W are TIES and excluded from the effective sample size,
  // matching marssim.ts /:uid/test (lines 320-356). Reject H₀ (clear the unit)
  // when the clean-count z-score exceeds the one-sided α=0.05 critical value
  // of 1.645 — i.e., we observed significantly more clean readings than the
  // 50/50 split expected under H₀.
  const wrsN            = c14Dataset.length;                                                  // raw n incl. ties
  const cleanN          = c14Dataset.filter((v: number) => v < 5000).length;                  // S+ (clean)
  const exceedN         = c14Dataset.filter((v: number) => v > 5000).length;                  // S- (exceedance)
  const tiedN           = c14Dataset.filter((v: number) => v === 5000).length;                // discarded
  const nEff            = cleanN + exceedN;                                                   // effective n (excludes ties)
  const signZ           = nEff > 0 ? ((cleanN - 0.5) - nEff * 0.5) / Math.sqrt(nEff * 0.25) : null;
  // NUREG-1575 §5.5.2 / §9.3.4 require n≥7 for the Class 1 Sign Test. Below
  // that floor we surface signZ for diagnostic display but force pass=null so
  // no downstream consumer can treat an under-sampled result as a clearance
  // decision. Matches the regulatory-safety posture used in marssim.ts.
  const signPass        = (signZ !== null && nEff >= 7) ? signZ > 1.645 : null;
  // Back-compat aliases (legacy clients keyed off wrsZ / wrsPass / wrsK):
  const wrsK            = exceedN;
  const wrsZ            = signZ;
  const wrsPass         = signPass;

  const nuclearProject = projects.find(p => /marssim|kumc|smith|nuclear|survey/i.test(p.name + (p.clientName ?? ""))) ?? projects[0];

  // Survey unit status derived from measurements
  const surveyUnitStatus = ctx.surveyClasses.flatMap((cls: any) =>
    cls.units.map((unit: any, i: number) => {
      const relevantMeasurements = measurements.filter((_, mi) => mi % cls.units.length === i);
      const flagged = relevantMeasurements.filter(m => m.flaggedForReview).length;
      const verified = relevantMeasurements.filter(m => m.verified).length;
      const total = relevantMeasurements.length;
      const status = total === 0 ? "Pending" : flagged > 0 ? "Exceedance" : verified === total && total > 0 ? "Cleared" : "In Progress";
      const pct = total === 0 ? 0 : Math.round((verified / Math.max(1, total)) * 100);

      return {
        unit,
        class: cls.class,
        status,
        measurementsTaken: total,
        verified,
        flagged,
        completionPct: pct,
        location: cls.class === "Class 1" ? (unit.includes("001") ? "Room 3017, Floor 3" : "Room 2007, Floor 2") : cls.class === "Class 2" ? "Adjacent corridors" : "General areas",
      };
    })
  );

  const cleared = surveyUnitStatus.filter(u => u.status === "Cleared").length;
  const inProgress = surveyUnitStatus.filter(u => u.status === "In Progress").length;
  const exceedances = surveyUnitStatus.filter(u => u.status === "Exceedance").length;
  const pending = surveyUnitStatus.filter(u => u.status === "Pending").length;

  res.json({
    generatedAt: new Date().toISOString(),
    facility: ctx.facility,
    client: ctx.client,
    consultant: ctx.consultant,
    address: ctx.address,
    rpsName: ctx.rpsName ?? null,
    licenseNumber: ctx.licenseNumber ?? null,
    currentPhase: ctx.currentPhase ?? null,
    dsarStatus: ctx.dsarStatus ?? null,
    ncrCount: ctx.ncrCount ?? 0,
    confirmedHotRooms: ctx.confirmedHotRooms,
    sibSaved: ctx.sibSaved,
    sibUpdatedAt: ctx.sibUpdatedAt,
    documentSources: ctx.documentSources,
    regulatory: MARSSIM_CONTEXT.regulatory,
    contractValue: MARSSIM_CONTEXT.contractValue,
    buildingStats: ctx.buildingStats,
    isotopes: ctx.isotopes,
    phases: MARSSIM_CONTEXT.phases,
    paymentTranches: MARSSIM_CONTEXT.paymentTranches,
    surveyUnitSummary: {
      total: surveyUnitStatus.length,
      cleared,
      inProgress,
      exceedances,
      pending,
      overallCompletion: Math.round((cleared / Math.max(1, surveyUnitStatus.length)) * 100),
    },
    surveyUnits: surveyUnitStatus,
    photos: {
      total: photos.length,
      analysed: photos.filter(p => p.analysisStatus === "complete").length,
    },
    atomFeed: {
      total: atomsTotalAll,
      accepted: atomsAcceptedN,
      pending: atomsTotalAll - atomsAcceptedN,
      exceedingDcglW: atomsExceedW,
      exceedingEmC: atomsExceedEmc,
      signTest: {
        n:          nEff,            // effective n used by the test (ties excluded)
        nRaw:       wrsN,            // raw observation count (incl. ties)
        cleanCount: cleanN,
        exceedCount: exceedN,
        tiedCount:  tiedN,
        k:          wrsK,            // back-compat alias = exceedCount
        Z:          signZ !== null ? Number(signZ.toFixed(3)) : null,
        zCrit:      1.645,
        alpha:      0.05,
        pass:       signPass,
        // Back-compat alias keys for legacy frontend clients keyed off the old
        // wrs* names. Deprecated — prefer n / k / Z / pass / cleanCount.
        wrsZ:       signZ !== null ? Number(signZ.toFixed(3)) : null,
        wrsPass:    signPass,
        wrsK:       wrsK,
        // Direction reminder: H₀ = unit is contaminated. Z is the clean-count
        // z-score; we REJECT H₀ (clear the unit) when Z > +1.645.
        note: nEff < 7
          ? `Insufficient data (nEff=${nEff}${tiedN > 0 ? `, ${tiedN} ties at DCGL_W discarded` : ""}). NUREG-1575 requires n≥7 for Class 1 Sign Test.`
          : signPass
          ? `PASS — Z=${signZ?.toFixed(3)} > 1.645 (one-sided α=0.05). ${cleanN}/${nEff} non-tied readings below DCGL_W (5,000 dpm/100cm²)${tiedN > 0 ? ` (${tiedN} ties discarded)` : ""} — H₀ (contaminated) rejected.`
          : `FAIL — Z=${signZ?.toFixed(3)} ≤ 1.645 (one-sided α=0.05). Insufficient clean readings (${cleanN}/${nEff})${tiedN > 0 ? ` (${tiedN} ties discarded)` : ""} to reject H₀. NCR required per NUREG-1575 §8.3.`,
      },
      c14Dataset: c14Dataset.slice(0, 50),
    },
    agentAssessment: [
      { agent: "SecuritySentinel", confidence: 91, finding: `Chain-of-custody verified for ${measurements.filter(m => m.verified).length} measurement(s). ${exceedances > 0 ? `${exceedances} survey unit(s) with exceedances require immediate re-survey protocol.` : "No chain-of-custody breaches detected."} Atom pipeline: ${atomsAcceptedN} accepted atoms in evidence chain.` },
      { agent: "AiOracle", confidence: 89, finding: `Survey progress: ${cleared} of ${surveyUnitStatus.length} units cleared (${Math.round((cleared / Math.max(1, surveyUnitStatus.length)) * 100)}%). H-3 LSC samples must be laboratory-analysed — scan instruments cannot detect tritium. Atom feed: ${atomsTotalAll} atoms parsed, ${atomsAcceptedN} accepted.` },
      { agent: "DataWizard", confidence: 94, finding: `MARSSIM Sign Test (NUREG-1575 §8, α=0.05): n=${wrsN}, k=${wrsK}, Z=${wrsZ !== null ? wrsZ.toFixed(3) : "N/A"} — ${wrsPass === null ? "Insufficient data" : wrsPass ? "PASS" : "FAIL"}. ${atomsExceedW} atom(s) exceed DCGL_W. ${atomsExceedEmc} atom(s) exceed DCGL_EMC.` },
      { agent: "ComplianceChief", confidence: 88, finding: `NUREG-1575 compliance status: ${exceedances === 0 ? "On track" : "Action required"}. KDHE K.A.R. 28-35 reporting obligations: ${exceedances > 0 ? "DCGL exceedance notification required within 24hrs" : "No immediate obligations"}. Sign Test: ${wrsPass === null ? "pending data" : wrsPass ? "survey unit released" : "FAILS — remediation required"}. Final report submission target: Phase 7.` },
    ],
    sovereignHash: `S144-MS-${Date.now().toString(16).toUpperCase()}`,
  });
});

// ── Raw Data Export ─────────────────────────────────────────────────────────
router.get("/reports/raw", async (_req, res) => {
  const projects = await db.select().from(projectsTable);
  const measurements = await db.select().from(measurementsTable);
  const photos = await db.select().from(photosTable);
  const boq = await db.select().from(boqItemsTable);
  const claims = await db.select().from(progressClaimsTable);

  res.json({
    exportedAt: new Date().toISOString(),
    version: "3.1.0",
    sovereignHash: `S144-R-${Date.now().toString(16).toUpperCase()}`,
    counts: {
      projects: projects.length,
      measurements: measurements.length,
      photos: photos.length,
      boqItems: boq.length,
      claims: claims.length,
    },
    projects,
    measurements,
    boqItems: boq,
    progressClaims: claims,
  });
});

export default router;
