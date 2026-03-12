import { Router } from "express";
import { db } from "@workspace/db";
import {
  projectsTable,
  measurementsTable,
  photosTable,
  boqItemsTable,
  progressClaimsTable,
} from "@workspace/db/schema";
import { gte, count, avg, and, eq } from "drizzle-orm";

const router = Router();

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
router.get("/reports/weekly", async (_req, res) => {
  const since = sevenDaysAgo();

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

  res.json({
    generatedAt: new Date().toISOString(),
    periodStart: since.toISOString(),
    periodEnd: new Date().toISOString(),
    totalProjects: projects.length,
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
    sovereignHash: `S144-W-${Date.now().toString(16).toUpperCase()}`,
  });
});

// ── Monthly QS Report ───────────────────────────────────────────────────────
router.get("/reports/monthly", async (_req, res) => {
  const since = thirtyDaysAgo();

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
    const totalClaimValue = pc.reduce((s, c) => s + (Number(c.claimedValue) || 0), 0);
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

  const totalClaimValue = claims.reduce((s, c) => s + (Number(c.claimedValue) || 0), 0);

  res.json({
    generatedAt: new Date().toISOString(),
    periodStart: since.toISOString(),
    periodEnd: new Date().toISOString(),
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
router.get("/reports/deficiency", async (_req, res) => {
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

  res.json({
    generatedAt: new Date().toISOString(),
    totalFlagged: flagged.length,
    affectedProjects: Object.keys(byProject).length,
    items: withProject,
    byProject,
    severityBreakdown: {
      critical: flagged.filter(m => (m.consensusConfidence ?? 100) < 50).length,
      high: flagged.filter(m => (m.consensusConfidence ?? 100) >= 50 && (m.consensusConfidence ?? 100) < 70).length,
      moderate: flagged.filter(m => (m.consensusConfidence ?? 100) >= 70).length,
    },
    sovereignHash: `S144-D-${Date.now().toString(16).toUpperCase()}`,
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
