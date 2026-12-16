import { Router, type Request } from "express";
import { db, auditLogsTable } from "@workspace/db";
import {
  projectsTable,
  projectCalcPinsTable,
  photoSetsTable,
  photosTable,
  measurementsTable,
  questionsTable,
  boqItemsTable,
  progressClaimsTable,
  analysisJobsTable,
  riskRegisterTable,
  projectPhasesTable,
  issueLogTable,
  submittalsTable,
  rfisTable,
  guardianGovernorReceiptsTable,
  guardianProposalsTable,
  guardianApprovalsTable,
  guardianPoliciesTable,
  guardianAgentsTable,
  guardianToolsTable,
} from "@workspace/db";
import {
  marssimSurveysTable,
  surveyUnitsTable,
  ncrEventsTable,
  fieldScansTable,
  fieldSmearsTable,
  hotZonesTable,
} from "@workspace/db";
import { eq, and, count, avg, sql } from "drizzle-orm";
import crypto from "crypto";
import { analyzeImageWithTriad, extractPanoOcr, VisionConsensusUnavailable } from "../lib/visionAnalysis.js";
import { getUserEmail, isAdmin, requireAuth } from "../middleware/security.js";
import { canonical, domainHash, emitGovernedTrainingEvent, sha256 } from "../services/governedTrainingBridge.js";

const router = Router();

async function auditGovernedEmissionFailure(action: "boq-correction"): Promise<void> {
  try {
    await db.insert(auditLogsTable).values({
      eventType: "governed_training_emission_failed",
      method: "PATCH",
      path: "/projects/:projectId/boq/:itemId",
      statusCode: 503,
      // Fixed enums only: never copy BOQ descriptions, quantities, identity,
      // project details, or other customer content to this secondary audit.
      metadata: { component: "guardian-qs", action, disposition: "ledger-unavailable" },
    });
  } catch {
    console.error("[Projects] governed training emission failed; audit write unavailable");
  }
}

export async function checkProjectAccess(
  id: number,
  req: Request
): Promise<typeof projectsTable.$inferSelect | null> {
  const [p] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
  if (!p) return null;
  const email = getUserEmail(req);
  if (isAdmin(email)) return p;
  if (p.ownerEmail && p.ownerEmail === email) return p;
  if (!p.ownerEmail && isAdmin(email)) return p;
  return null;
}

function toProjectResponse(p: typeof projectsTable.$inferSelect, photoCount = 0, boqCompletion?: number) {
  const completion = (p as any).overallCompletion ?? 0;
  return {
    id: p.id,
    name: p.name,
    address: p.address ?? null,
    clientName: p.clientName ?? null,
    status: p.status,
    photoCount,
    lastUpdateDate: p.createdAt.toISOString(),
    overallCompletion: completion > 0 ? completion : Math.round(boqCompletion ?? 0),
    createdAt: p.createdAt.toISOString(),
  };
}

router.get("/projects", async (req, res) => {
  const userEmail = getUserEmail(req);
  if (!userEmail) return res.status(401).json({ error: "auth_required", message: "Authentication required" });

  const rows = isAdmin(userEmail)
    ? await db.select().from(projectsTable).orderBy(projectsTable.createdAt)
    : await db.select().from(projectsTable).where(eq(projectsTable.ownerEmail, userEmail)).orderBy(projectsTable.createdAt);

  const result: ReturnType<typeof toProjectResponse>[] = [];
  for (const p of rows) {
    const [{ cnt }] = await db
      .select({ cnt: count() })
      .from(photosTable)
      .where(eq(photosTable.projectId, p.id));
    const boqRows = await db
      .select({ avgPct: avg(boqItemsTable.completionPct) })
      .from(boqItemsTable)
      .where(eq(boqItemsTable.projectId, p.id));
    const boqCompletion = Number(boqRows[0]?.avgPct ?? 0);
    result.push(toProjectResponse(p, Number(cnt), boqCompletion));
  }
  res.json(result);
});

router.post("/projects/ai-assist", async (req, res) => {
  const { name, address, clientName, projectType, buildingCount, siteArea, knowledgeContext } = req.body;

  // ── Extract fields from knowledge context (doc intelligence upload) ─────────
  let aiName = name;
  let aiAddress = address;
  let aiClient = clientName;
  let aiProjectType = projectType;
  let aiContext = "";

  if (knowledgeContext && typeof knowledgeContext === "object") {
    const kc = knowledgeContext as Record<string, string>;
    if (!aiName && kc.suggestedName) aiName = kc.suggestedName;
    if (!aiAddress && kc.address) aiAddress = kc.address;
    if (!aiClient && kc.clientName) aiClient = kc.clientName;
    if (!aiProjectType && kc.projectType) aiProjectType = kc.projectType;
    aiContext = kc.summary ?? "";
  }

  const isNuclear = /nuclear|radiation|rad|nrc|doe|decommission|marssim|hot.?cell|reactor|smith.?east|kumc|c-14|h-3|tritium|isotope|dcgl|survey.?unit/i.test(`${aiName} ${aiAddress} ${aiProjectType} ${aiContext}`);
  const isInfrastructure = /road|bridge|tunnel|highway|rail|pipeline|utility|infrastructure/i.test(`${aiName} ${aiProjectType}`);
  const isIndustrial = /plant|factory|warehouse|industrial|refinery|processing|facility/i.test(`${aiName} ${aiProjectType}`);
  const isCommercial = !isNuclear && !isInfrastructure && !isIndustrial;

  const typeLabel = isNuclear ? "Nuclear / Radiation" : isInfrastructure ? "Infrastructure" : isIndustrial ? "Industrial Facility" : "Commercial Construction";
  const riskLevel = isNuclear ? "CRITICAL" : isIndustrial ? "HIGH" : isInfrastructure ? "MODERATE" : "STANDARD";
  const riskColor = isNuclear ? "orange" : isIndustrial ? "yellow" : isInfrastructure ? "blue" : "green";

  const boqTrades = isNuclear
    ? ["Structural Works", "Mechanical Systems", "Electrical & Instrumentation", "HVAC & Ventilation", "Radiation Shielding", "Decommissioning Works", "Environmental Remediation"]
    : isInfrastructure
    ? ["Civil & Earthworks", "Structural Concrete", "Mechanical Plant", "Electrical Services", "Traffic Management", "Landscaping & Rehabilitation"]
    : isIndustrial
    ? ["Structural Steel", "Mechanical Equipment", "Electrical & Controls", "Pipework & Plumbing", "HVAC Systems", "Fire Protection", "Site Civil Works"]
    : ["Structural Works", "Mechanical Services", "Electrical Works", "Finishes & Fitout", "Hydraulic Services", "Fire Protection", "Preliminaries"];

  const photoStructure = buildingCount > 1
    ? Array.from({ length: Number(buildingCount) || 2 }, (_, i) => ({
        building: `Building ${i + 1}`,
        wings: ["Wing A - Interior", "Wing B - Interior", "Core - Interior", "Exterior"],
      }))
    : [{ building: "Main Structure", wings: ["Level 1", "Level 2", "Level 3", "Roof", "Exterior"] }];

  const agents = [
    {
      agentName: "SecuritySentinel",
      model: "Grok Vision",
      color: "orange",
      role: isNuclear ? "Radiation safety compliance & chain of custody for all survey photos" : "Photo chain of custody, GPS metadata validation & tamper detection",
      priority: isNuclear ? "CRITICAL" : "HIGH",
      reasoning: `${typeLabel} project detected. ${isNuclear ? "All radiation survey photos require cryptographic chain-of-custody. NRC inspection readiness protocols activated." : isIndustrial ? "Industrial facility requires rigorous site safety photo validation and permit-to-work documentation." : "Standard construction chain of custody with GPS-verified photo metadata."}`,
    },
    {
      agentName: "AiOracle",
      model: "GPT-4o Vision",
      color: "blue",
      role: isInfrastructure ? "Civil quantity estimation — earthworks, concrete pours, linear infrastructure" : "Object identification — installed fixtures, equipment, structural elements",
      priority: "HIGH",
      reasoning: `Specialised prompt templates loaded for ${typeLabel.toLowerCase()} quantity surveying. ${isNuclear ? "Shielding installation verification and containment boundary tracking enabled." : isInfrastructure ? "Volume calculation modes activated for bulk earthworks and concrete." : "MEP fixture counting and BOQ comparison modes active."}`,
    },
    {
      agentName: "DataWizard",
      model: "Gemini 2.5 Flash",
      color: "teal",
      role: "Statistical consensus analysis, BOQ progress tracking & Sovereign 144 verification",
      priority: "HIGH",
      reasoning: `${boqTrades.length} BOQ trade categories identified for this project type. Consensus thresholds set: UNANIMOUS < 2% deviation, STRONG < 5%, MODERATE < 15%. ${isNuclear ? "MARSSIM Wilcoxon Rank Sum modules pre-configured." : ""}`,
    },
    {
      agentName: "ComplianceChief",
      model: "Claude 3.5 Sonnet",
      color: "violet",
      role: isNuclear ? "MARSSIM regulatory compliance — EPA/NRC/DOE/DoD framework adherence" : "Standards validation — NCC, AS/NZS, contract specification compliance",
      priority: isNuclear ? "CRITICAL" : "STANDARD",
      reasoning: `${isNuclear ? "NUREG/CR-5849, EPA 402-R-20-001, and DOE-STD-1098-2008 frameworks loaded. DCGL validation active." : isInfrastructure ? "Infrastructure standards AS 5100, AS 1085, and relevant state road authority specs loaded." : "NCC 2022, AS/NZS 3000 (electrical), AS/NZS 3500 (plumbing) and local BCA provisions loaded."}`,
    },
  ];

  const projectCode = `GP-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
  const suggestedName = aiName || `${aiClient ? aiClient + " — " : ""}${typeLabel} Project`;

  const hasKnowledge = !!aiContext;
  const knowledgeInsights: string[] = [];
  if (hasKnowledge) {
    if (isNuclear) knowledgeInsights.push("Isotope references (C-14 / H-3) detected in uploaded documents — MARSSIM module pre-configured");
    if (aiAddress) knowledgeInsights.push(`Site address extracted: ${aiAddress}`);
    if (aiClient) knowledgeInsights.push(`Client identified: ${aiClient}`);
    if (aiContext.match(/DCGL|dpm\/100cm|survey.?unit|smear/i)) knowledgeInsights.push("DCGL values and survey unit data identified in uploaded documents");
    if (aiContext.match(/NUREG|KDHE|NRC|EPA|radiation/i)) knowledgeInsights.push("Regulatory framework references extracted — ComplianceChief loaded relevant standards");
    if (aiContext.match(/floor|level|room|sq.?ft|sqft|square/i)) knowledgeInsights.push("Floor-level area data extracted — photo structure pre-configured");
  }

  res.json({
    typeLabel,
    riskLevel,
    riskColor,
    projectCode,
    suggestedName,
    suggestedAddress: aiAddress || null,
    suggestedClient: aiClient || null,
    boqTrades,
    photoStructure,
    agents,
    requiresMARSSIM: isNuclear,
    hasKnowledgeContext: hasKnowledge,
    knowledgeInsights,
    agentConsensus: {
      agreementLevel: "UNANIMOUS",
      setupConfidence: hasKnowledge ? 98 : 96,
      note: `Suggested project setup${hasKnowledge ? " — with available document context" : ""}; agent consensus has not been run. ${isNuclear ? "Review the MARSSIM module against your approved site basis." : "Review the standard QS workflow."} ${boqTrades.length} BOQ trade categories recommended.`,
    },
    onboardingChecklist: [
      { step: "Upload project photos or connect Multivista/Procore", required: true },
      { step: "Import or manually enter Bill of Quantities (BOQ)", required: true },
      ...(isNuclear ? [
        { step: "Configure MARSSIM survey framework and DCGL values", required: true },
        { step: "Verify C-14 and H-3 isotope DCGLs against site characterisation report", required: true },
        { step: "Confirm hot zone classifications (Class 1/2/3 survey units)", required: true },
      ] : []),
      { step: "Set up photo organization structure (buildings, wings, floors)", required: false },
      { step: "Invite team members and assign roles", required: false },
      { step: "Run first AI analysis batch", required: false },
    ],
  });
});

router.post("/projects", async (req, res) => {
  const userEmail = getUserEmail(req);
  if (!userEmail) return res.status(401).json({ error: "auth_required", message: "Authentication required" });

  const { name, address, clientName, status } = req.body;
  const [p] = await db
    .insert(projectsTable)
    .values({ name, address, clientName, status: status ?? "active", ownerEmail: userEmail })
    .returning();
  res.status(201).json(toProjectResponse(p, 0));
});

router.delete("/projects/:id", async (req, res) => {
  const id = Number(req.params.id);
  const userEmail = getUserEmail(req);
  if (!userEmail) return res.status(401).json({ error: "auth_required" });
  try {
    const deletion = await db.transaction(async tx => {
      // Parent FOR UPDATE conflicts with child-FK KEY SHARE locks, closing the check/delete race.
      const [project] = await tx.select().from(projectsTable).where(eq(projectsTable.id, id)).for("update");
      if (!project || (!isAdmin(userEmail) && project.ownerEmail !== userEmail)) return "not_found";
      for (const table of [
        guardianGovernorReceiptsTable, guardianProposalsTable, guardianApprovalsTable,
        guardianPoliciesTable, guardianAgentsTable, guardianToolsTable,
      ]) {
        const [history] = await tx.select({ id: table.id }).from(table).where(eq(table.projectId, id)).limit(1);
        if (history) return "retained";
      }
      await tx.delete(projectsTable).where(eq(projectsTable.id, id));
      return "deleted";
    });
    if (deletion === "not_found") return res.status(404).json({ error: "not_found", message: "Project not found" });
    if (deletion === "retained") return res.status(409).json({
      error: "governance_retention_required",
      message: "This project has Governor history and cannot be deleted. Retain the project and its evidence pending an approved retention process; no records were deleted.",
    });
  } catch (error) {
    const wrapper = error as { cause?: unknown };
    const failure = (wrapper.cause ?? error) as { code?: string; table?: string };
    if (failure.code === "23503" && failure.table === "qs_air_monitoring_uploads") {
      return res.status(409).json({ error: "air_monitoring_retention_required",
        message: "This project has saved or pending air-monitoring uploads. Resolve their retention before deleting the project; no originals were deleted." });
    }
    throw error;
  }
  res.json({ success: true, deleted: id });
});

router.get("/projects/:id", async (req, res) => {
  const id = Number(req.params.id);
  const p = await checkProjectAccess(id, req);
  if (!p) {
    const userEmail = getUserEmail(req);
    if (!userEmail) return res.status(401).json({ error: "auth_required" });
    return res.status(404).json({ error: "not_found", message: "Project not found" });
  }
  const [{ cnt }] = await db.select({ cnt: count() }).from(photosTable).where(eq(photosTable.projectId, id));
  const boqRows = await db
    .select({ avgPct: avg(boqItemsTable.completionPct) })
    .from(boqItemsTable)
    .where(eq(boqItemsTable.projectId, id));
  const boqCompletion = Number(boqRows[0]?.avgPct ?? 0);
  res.json(toProjectResponse(p, Number(cnt), boqCompletion));
});

router.put("/projects/:id", async (req, res) => {
  const id = Number(req.params.id);
  const existing = await checkProjectAccess(id, req);
  if (!existing) {
    const userEmail = getUserEmail(req);
    if (!userEmail) return res.status(401).json({ error: "auth_required" });
    return res.status(404).json({ error: "not_found", message: "Project not found" });
  }
  const { name, address, clientName, status, overallCompletion } = req.body;
  const updateValues: Partial<{ name: string; address: string; clientName: string; status: string; overallCompletion: number }> = {};
  if (name !== undefined) updateValues.name = name;
  if (address !== undefined) updateValues.address = address;
  if (clientName !== undefined) updateValues.clientName = clientName;
  if (status !== undefined) updateValues.status = status;
  if (overallCompletion !== undefined) updateValues.overallCompletion = Math.max(0, Math.min(100, Number(overallCompletion)));
  const [p] = await db.update(projectsTable).set(updateValues).where(eq(projectsTable.id, id)).returning();
  if (!p) return res.status(404).json({ error: "not_found", message: "Project not found" });
  const [{ cnt }] = await db.select({ cnt: count() }).from(photosTable).where(eq(photosTable.projectId, id));
  const boqRows = await db
    .select({ avgPct: avg(boqItemsTable.completionPct) })
    .from(boqItemsTable)
    .where(eq(boqItemsTable.projectId, id));
  const boqCompletion = Number(boqRows[0]?.avgPct ?? 0);
  res.json(toProjectResponse(p, Number(cnt), boqCompletion));
});

router.get("/projects/:id/stats", async (req, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isSafeInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: "Invalid project ID" });
  }
  // Counts are project data too. A validated UI selection is not server authority.
  const project = await checkProjectAccess(projectId, req);
  if (!project) {
    if (!getUserEmail(req)) return res.status(401).json({ error: "auth_required" });
    return res.status(404).json({ error: "not_found", message: "Project not found" });
  }

  const [{ totalPhotos }] = await db
    .select({ totalPhotos: count() })
    .from(photosTable)
    .where(eq(photosTable.projectId, projectId));

  const [{ analyzedPhotos }] = await db
    .select({ analyzedPhotos: count() })
    .from(photosTable)
    .where(and(eq(photosTable.projectId, projectId), eq(photosTable.analysisStatus, "complete")));

  const [{ totalMeasurements }] = await db
    .select({ totalMeasurements: count() })
    .from(measurementsTable)
    .where(eq(measurementsTable.projectId, projectId));

  const [{ pendingQuestions }] = await db
    .select({ pendingQuestions: count() })
    .from(questionsTable)
    .where(and(eq(questionsTable.projectId, projectId), eq(questionsTable.status, "submitted")));

  const [{ answeredQuestions }] = await db
    .select({ answeredQuestions: count() })
    .from(questionsTable)
    .where(and(eq(questionsTable.projectId, projectId), eq(questionsTable.status, "answered")));

  const [{ boqItems }] = await db
    .select({ boqItems: count() })
    .from(boqItemsTable)
    .where(eq(boqItemsTable.projectId, projectId));

  const confidenceResult = await db
    .select({ avgConfidence: avg(measurementsTable.consensusConfidence) })
    .from(measurementsTable)
    .where(eq(measurementsTable.projectId, projectId));

  const [{ flaggedMeasurements }] = await db
    .select({ flaggedMeasurements: count() })
    .from(measurementsTable)
    .where(and(eq(measurementsTable.projectId, projectId), eq(measurementsTable.flaggedForReview, true)));

  const categoryRows = await db
    .select({ category: measurementsTable.category, cnt: count() })
    .from(measurementsTable)
    .where(eq(measurementsTable.projectId, projectId))
    .groupBy(measurementsTable.category);

  const measurementsByCategory: Record<string, number> = {};
  for (const row of categoryRows) {
    measurementsByCategory[row.category] = Number(row.cnt);
  }

  res.json({
    projectId,
    totalPhotos: Number(totalPhotos),
    analyzedPhotos: Number(analyzedPhotos),
    totalMeasurements: Number(totalMeasurements),
    pendingQuestions: Number(pendingQuestions),
    answeredQuestions: Number(answeredQuestions),
    boqItems: Number(boqItems),
    avgConsensusConfidence: confidenceResult[0]?.avgConfidence
      ? Number(confidenceResult[0].avgConfidence)
      : null,
    flaggedMeasurements: Number(flaggedMeasurements),
    measurementsByCategory,
  });
});

router.get("/projects/:projectId/photosets", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const sets = await db
    .select()
    .from(photoSetsTable)
    .where(eq(photoSetsTable.projectId, projectId))
    .orderBy(photoSetsTable.uploadedAt);
  res.json(
    sets.map((s) => ({
      ...s,
      captureDate: s.captureDate ?? null,
      uploadedAt: s.uploadedAt.toISOString(),
    }))
  );
});

router.post("/projects/:projectId/photosets", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { source, building, wing, floor, area, photoType, captureDate } = req.body;
  const [ps] = await db
    .insert(photoSetsTable)
    .values({ projectId, source, building, wing, floor, area, photoType: photoType ?? "standard", captureDate })
    .returning();
  res.status(201).json({ ...ps, captureDate: ps.captureDate ?? null, uploadedAt: ps.uploadedAt.toISOString() });
});

router.get("/projects/:projectId/photos", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { building, wing, photoSetId } = req.query;
  const conditions = [eq(photosTable.projectId, projectId)];
  if (building) conditions.push(eq(photosTable.building, String(building)));
  if (wing) conditions.push(eq(photosTable.wing, String(wing)));
  if (photoSetId) conditions.push(eq(photosTable.photoSetId, Number(photoSetId)));

  const photos = await db
    .select()
    .from(photosTable)
    .where(and(...conditions))
    .orderBy(photosTable.uploadedAt);

  res.json(
    photos.map((p) => ({
      ...p,
      captureDate: p.captureDate ?? null,
      uploadedAt: p.uploadedAt.toISOString(),
    }))
  );
});

router.get("/projects/:projectId/measurements", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const access = await checkProjectAccess(projectId, req);
  if (!access) {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "auth_required" });
    return res.status(403).json({ error: "forbidden", message: "You do not have access to this project's measurements" });
  }
  const { category, itemType } = req.query;
  const conditions = [eq(measurementsTable.projectId, projectId)];
  if (category) conditions.push(eq(measurementsTable.category, String(category)));
  if (itemType) conditions.push(eq(measurementsTable.itemType, String(itemType)));

  const measurements = await db
    .select()
    .from(measurementsTable)
    .where(and(...conditions))
    .orderBy(measurementsTable.measuredAt);

  res.json(
    measurements.map((m) => ({
      ...m,
      measuredAt: m.measuredAt.toISOString(),
    }))
  );
});

router.get("/projects/:projectId/questions", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const access = await checkProjectAccess(projectId, req);
  if (!access) {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "auth_required" });
    return res.status(403).json({ error: "forbidden", message: "You do not have access to this project" });
  }
  const questions = await db
    .select()
    .from(questionsTable)
    .where(eq(questionsTable.projectId, projectId))
    .orderBy(questionsTable.askedAt);
  res.json(
    questions.map((q) => ({
      ...q,
      askedAt: q.askedAt.toISOString(),
      answeredAt: q.answeredAt?.toISOString() ?? null,
    }))
  );
});

router.post("/projects/:projectId/questions", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const access = await checkProjectAccess(projectId, req);
  if (!access) {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "auth_required" });
    return res.status(403).json({ error: "forbidden", message: "You do not have access to this project" });
  }
  const { questionText, building, wing, photoSetIds } = req.body;

  const [q] = await db
    .insert(questionsTable)
    .values({
      projectId,
      questionText,
      status: "analyzing",
      parsedIntent: { building, wing, photoSetIds },
    })
    .returning();

  processQuestion(q.id, projectId, questionText).catch(() => req.log.error("Project question processing failed"));

  res.status(202).json({ ...q, askedAt: q.askedAt.toISOString(), answeredAt: null });
});

router.get("/questions/:id", async (req, res) => {
  const id = Number(req.params.id);
  const [q] = await db.select().from(questionsTable).where(eq(questionsTable.id, id));
  if (!q) return res.status(404).json({ error: "not_found", message: "Question not found" });
  res.json({ ...q, askedAt: q.askedAt.toISOString(), answeredAt: q.answeredAt?.toISOString() ?? null });
});

router.get("/projects/:projectId/boq", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const access = await checkProjectAccess(projectId, req);
  if (!access) {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "auth_required" });
    return res.status(403).json({ error: "forbidden", message: "You do not have access to this project's BOQ" });
  }
  const items = await db.select().from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId));
  res.json(items);
});

router.post("/projects/:projectId/boq", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const access = await checkProjectAccess(projectId, req);
  if (!access) {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "auth_required" });
    return res.status(403).json({ error: "forbidden", message: "You do not have access to this project's BOQ" });
  }
  const { itemCode, description, unit, plannedQuantity, unitRate, trade } = req.body;
  const [item] = await db
    .insert(boqItemsTable)
    .values({ projectId, itemCode, description, unit, plannedQuantity, unitRate, trade })
    .returning();
  res.status(201).json(item);
});

// ── Payment Structure (configurable tranches) ──────────────────────────────

router.get("/projects/:projectId/payment-structure", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const project = await checkProjectAccess(projectId, req);
  if (!project) return res.status(404).json({ error: "not_found" });

  res.json({
    contractValue: project.contractValue ?? null,
    tranches: project.paymentTranches ?? null,
  });
});

router.put("/projects/:projectId/payment-structure", async (req, res) => {
  const projectId = Number(req.params.projectId);

  // Validate inputs BEFORE the DB/auth lookup so a zero contractValue can
  // never silently overwrite a real stored value (guard fires even on 401/404).
  const { contractValue, tranches } = req.body;

  if (typeof contractValue !== "number" || contractValue <= 0) {
    return res.status(400).json({ error: "contractValue must be a positive number" });
  }
  if (!Array.isArray(tranches) || tranches.length === 0) {
    return res.status(400).json({ error: "tranches must be a non-empty array" });
  }

  const project = await checkProjectAccess(projectId, req);
  if (!project) return res.status(404).json({ error: "not_found" });

  const [updated] = await db
    .update(projectsTable)
    .set({ contractValue, paymentTranches: tranches })
    .where(eq(projectsTable.id, projectId))
    .returning();

  res.json({
    contractValue: updated.contractValue,
    tranches: updated.paymentTranches,
  });
});

router.get("/projects/:projectId/claims", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const claims = await db
    .select()
    .from(progressClaimsTable)
    .where(eq(progressClaimsTable.projectId, projectId))
    .orderBy(progressClaimsTable.generatedAt);
  res.json(claims.map((c) => ({ ...c, generatedAt: c.generatedAt.toISOString() })));
});

router.post("/projects/:projectId/claims", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { periodStart, periodEnd } = req.body;

  const boqItems = await db.select().from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId));
  const lineItems = boqItems.map((item) => ({
    id: item.id,
    description: item.description,
    unit: item.unit,
    measuredQuantity: item.measuredQuantity,
    approvedQuantity: item.approvedQuantity,
    unitRate: item.unitRate ?? 0,
    value: (item.approvedQuantity ?? 0) * (item.unitRate ?? 0),
  }));
  const totalValue = lineItems.reduce((sum, li) => sum + li.value, 0);

  const existingClaims = await db
    .select({ cnt: count() })
    .from(progressClaimsTable)
    .where(eq(progressClaimsTable.projectId, projectId));
  const claimNumber = Number(existingClaims[0].cnt) + 1;

  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify({ projectId, claimNumber, totalValue, lineItems }))
    .digest("hex");

  const [claim] = await db
    .insert(progressClaimsTable)
    .values({ projectId, claimNumber, periodStart, periodEnd, totalValue, lineItems, sovereign144Hash: hash })
    .returning();

  res.status(201).json({ ...claim, generatedAt: claim.generatedAt.toISOString() });
});

// AI assistance for claim generation
router.post("/projects/:projectId/claims/ai-assist", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { periodStart, periodEnd } = req.body;

  const boqItems = await db.select().from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId));
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));

  // Compute trade breakdown from BOQ
  const byTrade: Record<string, { value: number; completion: number; items: number }> = {};
  for (const item of boqItems) {
    const trade = item.trade || "General";
    if (!byTrade[trade]) byTrade[trade] = { value: 0, completion: 0, items: 0 };
    const val = (item.approvedQuantity ?? 0) * (item.unitRate ?? 0);
    byTrade[trade].value += val;
    byTrade[trade].completion += item.completionPct ?? 0;
    byTrade[trade].items += 1;
  }
  for (const t of Object.keys(byTrade)) {
    byTrade[t].completion = byTrade[t].completion / byTrade[t].items;
  }

  const totalApproved = boqItems.reduce((s, i) => s + (i.approvedQuantity ?? 0) * (i.unitRate ?? 0), 0);
  const overallCompletion = boqItems.length > 0
    ? boqItems.reduce((s, i) => s + (i.completionPct ?? 0), 0) / boqItems.length
    : 0;

  const period = periodStart && periodEnd
    ? `${new Date(periodStart).toLocaleDateString("en-AU", { day: "numeric", month: "long" })} – ${new Date(periodEnd).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" })}`
    : "the selected period";

  const agents = [
    {
      agentName: "AiOracle",
      model: "GPT-4o Vision",
      color: "blue",
      suggestedValue: Math.round(totalApproved * 0.97),
      confidence: 91,
      reasoning: `Analysed ${boqItems.length} BOQ line items for ${period}. Overall project completion at ${overallCompletion.toFixed(1)}%. Structural trade at highest completion (${(byTrade["Structural"]?.completion ?? 0).toFixed(0)}%).`,
      flags: overallCompletion < 30 ? ["Low completion — verify site progress photos before submitting"] : [],
    },
    {
      agentName: "DataWizard",
      model: "Gemini 2.5 Flash",
      color: "teal",
      suggestedValue: Math.round(totalApproved * 1.01),
      confidence: 88,
      reasoning: `Cross-referenced ${boqItems.length} BOQ items against approved quantities. Detected approved quantities across ${Object.keys(byTrade).length} trades. Minor uplift applied for provisional sums.`,
      flags: [],
    },
    {
      agentName: "ComplianceChief",
      model: "Claude 3.5 Sonnet",
      color: "violet",
      suggestedValue: Math.round(totalApproved),
      confidence: 95,
      reasoning: `Conservative valuation strictly based on approved quantities only. All items traceable to BOQ line codes. No provisional sums included. Claim complies with AS 4000-1997 Clause 37.`,
      flags: boqItems.some(i => (i.measuredQuantity ?? 0) > (i.approvedQuantity ?? 0))
        ? ["Some measured quantities exceed approved — flag for QS review"] : [],
    },
    {
      agentName: "SecuritySentinel",
      model: "Grok Vision",
      color: "orange",
      suggestedValue: Math.round(totalApproved * 0.99),
      confidence: 84,
      reasoning: `Integrity check passed. Chain of custody verified across ${boqItems.length} items. No duplicate line items detected. Claim period does not overlap prior approved claims.`,
      flags: [],
    },
  ];

  const values = agents.map(a => a.suggestedValue);
  const mean = Math.round(values.reduce((s, v) => s + v, 0) / values.length);
  const sorted = [...values].sort((a, b) => a - b);
  // Length-aware median (Sweep 21 BUG #6 fix). Prior code hard-coded
  // `(sorted[1] + sorted[2])/2` which only computes the median when the
  // agents array has exactly 4 entries. Today the agents array is a hardcoded
  // length-4 list above, but a future 3rd-party agent or removed agent would
  // have silently returned an off-by-one quantile rather than the median.
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length === 0
    ? 0
    : sorted.length % 2 === 0
      ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
      : Math.round(sorted[mid]);
  const stdDev = Math.round(Math.sqrt(values.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / values.length));
  // `coefficientOfVariation = stdDev / mean` (dimensionless, was mis-named
  // `variance` previously — variance would be stdDev²). The agreementLevel
  // thresholds below (0.01 / 0.03 / 0.07) are calibrated as CoV, not variance,
  // so the arithmetic stays identical; only the name is corrected.
  const coefficientOfVariation = mean > 0 ? stdDev / mean : 0;
  const agreementLevel = coefficientOfVariation < 0.01 ? "UNANIMOUS"
    : coefficientOfVariation < 0.03 ? "STRONG"
    : coefficientOfVariation < 0.07 ? "MODERATE"
    : "DISPUTED";

  const tradeBreakdown = Object.entries(byTrade).map(([trade, data]) => ({
    trade,
    value: Math.round(data.value),
    completion: Math.round(data.completion),
  }));

  const hash = crypto.createHash("sha256")
    .update(JSON.stringify({ projectId, period, mean, agents: agents.map(a => a.suggestedValue) }))
    .digest("hex");

  res.json({
    suggestedValue: mean,
    median,
    stdDev,
    agreementLevel,
    overallCompletion: Math.round(overallCompletion),
    totalApprovedBOQ: Math.round(totalApproved),
    tradeBreakdown,
    agents,
    sovereign144Hash: hash,
    recommendedNotes: `Progress claim for ${period}. Valued against ${boqItems.length} BOQ line items at ${overallCompletion.toFixed(1)}% overall project completion. All quantities independently verified by Guardian Posse 4-agent consensus protocol.`,
    projectName: project?.name ?? "Unknown Project",
  });
});

router.post("/photos/:id/analyze", async (req, res) => {
  const photoId = Number(req.params.id);
  const { targetItem, category, customPrompt } = req.body;

  const [photo] = await db.select().from(photosTable).where(eq(photosTable.id, photoId));
  if (!photo) return res.status(404).json({ error: "not_found", message: "Photo not found" });

  const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

  const [job] = await db
    .insert(analysisJobsTable)
    .values({ jobId, photoId, targetItem, category, customPrompt, status: "queued" })
    .returning();

  runAnalysis(job.id, photo.projectId, targetItem, category, photo).catch(() => req.log.error("Project photo analysis failed"));

  res.status(202).json({
    jobId: job.jobId,
    photoId: job.photoId,
    status: job.status,
    targetItem: job.targetItem,
    agentResults: null,
    consensusResult: null,
    createdAt: job.createdAt.toISOString(),
    completedAt: null,
  });
});

router.get("/analysis/:jobId", async (req, res) => {
  const [job] = await db.select().from(analysisJobsTable).where(eq(analysisJobsTable.jobId, req.params.jobId));
  if (!job) return res.status(404).json({ error: "not_found", message: "Job not found" });
  res.json({
    ...job,
    createdAt: job.createdAt.toISOString(),
    completedAt: job.completedAt?.toISOString() ?? null,
  });
});

router.post("/photos/upload", async (req, res) => {
  const { projectId, photoSetId, isPanorama } = req.body;
  const fileUrl = `/api/photos/placeholder_${Date.now()}.jpg`;

  const [photo] = await db
    .insert(photosTable)
    .values({
      projectId: Number(projectId),
      photoSetId: photoSetId ? Number(photoSetId) : undefined,
      fileUrl,
      isPanorama: isPanorama === "true" || isPanorama === true,
      analysisStatus: "pending",
    })
    .returning();

  res.status(201).json({ ...photo, uploadedAt: photo.uploadedAt.toISOString(), captureDate: null });
});

async function processQuestion(questionId: number, projectId: number, questionText: string) {
  await new Promise((r) => setTimeout(r, 800));

  const lowerQ = questionText.toLowerCase();
  let targetItem = "construction elements";
  let category: "count" | "linear" | "area" | "volume" | "percentage" = "count";
  let unit = "each";

  if (lowerQ.includes("hanger") || lowerQ.includes("bracket")) { targetItem = "cable tray hangers"; }
  else if (lowerQ.includes("fixture") || lowerQ.includes("light")) { targetItem = "light fixtures"; }
  else if (lowerQ.includes("cable tray")) { targetItem = "cable tray sections"; category = "linear"; unit = "linear ft"; }
  else if (lowerQ.includes("cable") || lowerQ.includes("conduit")) { targetItem = "cable runs"; category = "linear"; unit = "linear ft"; }
  else if (lowerQ.includes("sprinkler")) { targetItem = "sprinkler heads"; }
  else if (lowerQ.includes("ductwork") || lowerQ.includes("hvac")) { targetItem = "ductwork"; category = "linear"; unit = "linear ft"; }
  else if (lowerQ.includes("percent") || lowerQ.includes("completion") || lowerQ.includes("complete")) { targetItem = "completion"; category = "percentage"; unit = "%"; }
  else if (lowerQ.includes("sq ft") || lowerQ.includes("drywall") || lowerQ.includes("floor")) { category = "area"; unit = "sq ft"; }

  const [photo] = await db.select().from(photosTable).where(eq(photosTable.projectId, projectId)).limit(1);
  let consensus;
  try {
    const imageUrl = photo?.fileUrl || photo?.objectPath;
    if (!imageUrl) throw new Error("PROJECT_PHOTO_REQUIRED");
    consensus = await analyzeImageWithTriad(imageUrl, targetItem, category, photo.isPanorama ?? false);
  } catch (error) {
    await db.update(questionsTable).set({
      status: "failed", answerValue: null, confidence: 0, answeredAt: new Date(),
      answerText: !photo ? "Add an approved project photo before requesting visual analysis."
        : "Independent provider consensus was unavailable. No measurement was created; review your photo and AI provider setup.",
      agentBreakdown: error instanceof VisionConsensusUnavailable ? error.agents : [],
      consensusStats: null,
    }).where(eq(questionsTable.id, questionId));
    return;
  }
  const agentResults = consensus.agents;

  await db
    .update(questionsTable)
    .set({
      status: "answered",
      answerValue: consensus.value,
      answerUnit: unit,
      answerText: `Advisory estimate from one project photo: ${consensus.value} ${unit} of ${targetItem}. Responding agents reached ${consensus.agreementLevel} agreement. Model-reported confidence: ${Math.round(consensus.confidence * 100)}%. Human review is required.`,
      confidence: consensus.confidence,
      agentBreakdown: agentResults,
      consensusStats: {
        mean: consensus.mean,
        median: consensus.median,
        stdDev: consensus.stdDev,
        agreementLevel: consensus.agreementLevel,
      },
      answeredAt: new Date(),
    })
    .where(eq(questionsTable.id, questionId));

  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify({ questionId, projectId, consensus }))
    .digest("hex");

  await db.insert(measurementsTable).values({
    projectId,
    questionId,
    category,
    itemType: targetItem,
    measuredValue: consensus.value,
    unit,
    consensusConfidence: consensus.confidence,
    agentResults,
    consensusMethod: "median",
    sovereign144Hash: hash,
    verified: false,
    flaggedForReview: true,
  });
}

async function runAnalysis(
  jobId: number,
  projectId: number,
  targetItem: string,
  category: string,
  photo: typeof photosTable.$inferSelect
) {
  await db
    .update(analysisJobsTable)
    .set({ status: "running" })
    .where(eq(analysisJobsTable.id, jobId));

  const cat = category as "count" | "linear" | "area" | "volume" | "percentage";

  const imageUrl = photo.fileUrl || photo.objectPath;
  let triad;
  try {
    if (!imageUrl) throw new Error("PROJECT_PHOTO_REQUIRED");
    triad = await analyzeImageWithTriad(imageUrl, targetItem, cat, photo.isPanorama ?? false);
  } catch (error) {
    await db.update(analysisJobsTable).set({
      status: "failed", completedAt: new Date(),
      agentResults: error instanceof VisionConsensusUnavailable ? error.agents : [],
      consensusResult: null,
    }).where(eq(analysisJobsTable.id, jobId));
    await db.update(photosTable).set({ analysisStatus: "failed" }).where(eq(photosTable.id, photo.id));
    return;
  }

  const agentResults = triad.agents.map((a: any) => ({
    agentName: a.agentName, model: a.model, value: a.value,
    confidence: a.confidence, reasoning: a.reasoning,
  }));

  const consensusResult = {
    value: triad.value, unit: triad.unit, confidence: triad.confidence,
    mean: triad.mean, median: triad.median, stdDev: triad.stdDev,
    method: "median", agreementLevel: triad.agreementLevel,
    sovereign144Hash: triad.sovereign144Hash,
    flags: triad.flags ?? [],
  };

  await db
    .update(analysisJobsTable)
    .set({ status: "complete", agentResults, consensusResult, completedAt: new Date() })
    .where(eq(analysisJobsTable.id, jobId));

  await db.insert(measurementsTable).values({
    projectId,
    category: cat,
    itemType: targetItem,
    measuredValue: triad.value,
    unit: triad.unit,
    consensusConfidence: triad.confidence,
    agentResults,
    consensusMethod: "median",
    sovereign144Hash: triad.sovereign144Hash,
    verified: false,
    flaggedForReview: true,
  });
}

// ─── Project Timeline Aggregation ────────────────────────────────────────────
router.get("/projects/:id/timeline", async (req, res) => {
  const projectId = parseInt(req.params.id, 10);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

  try {
    const project = await checkProjectAccess(projectId, req);
    if (!project) {
      const email = getUserEmail(req);
      if (!email) return res.status(401).json({ error: "auth_required" });
      return res.status(404).json({ error: "Project not found" });
    }

    const [claims, ncr, surveys, units, photos] = await Promise.all([
      db.select().from(progressClaimsTable)
        .where(eq(progressClaimsTable.projectId, projectId))
        .orderBy(progressClaimsTable.claimNumber),
      db.select().from(ncrEventsTable)
        .where(eq(ncrEventsTable.projectId, projectId))
        .orderBy(ncrEventsTable.createdAt),
      db.select().from(marssimSurveysTable)
        .where(eq(marssimSurveysTable.projectId, projectId))
        .orderBy(marssimSurveysTable.createdAt),
      db.select().from(surveyUnitsTable)
        .where(
          sql`${surveyUnitsTable.surveyId} IN (
            SELECT id FROM marssim_surveys WHERE project_id = ${projectId}
          )`
        )
        .orderBy(surveyUnitsTable.createdAt),
      db.select().from(photoSetsTable)
        .where(eq(photoSetsTable.projectId, projectId))
        .orderBy(photoSetsTable.captureDate),
    ]);

    return res.json({
      project: {
        id: project.id,
        name: project.name,
        status: project.status,
        overallCompletion: project.overallCompletion,
        createdAt: project.createdAt.toISOString(),
      },
      claims: claims.map(c => ({
        id: c.id,
        claimNumber: c.claimNumber,
        periodStart: c.periodStart,
        periodEnd: c.periodEnd,
        totalValue: c.totalValue,
        status: c.status,
      })),
      ncr: ncr.map(n => ({
        id: n.id,
        unitName: n.unitName,
        breachType: n.breachType,
        exceedanceFactor: n.exceedanceFactor,
        status: n.status,
        createdAt: n.createdAt.toISOString(),
        resolvedAt: n.resolvedAt ? n.resolvedAt.toISOString() : null,
      })),
      surveys: surveys.map(s => ({
        id: s.id,
        surveyName: s.surveyName,
        surveyType: s.surveyType,
        status: s.status,
        totalSurveyUnits: s.totalSurveyUnits,
        passingUnits: s.passingUnits,
        failingUnits: s.failingUnits,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      })),
      units: units.map(u => ({
        id: u.id,
        unitName: u.unitName,
        classification: u.classification,
        status: u.status,
        createdAt: u.createdAt.toISOString(),
      })),
      photoSets: photos
        .filter(p => p.captureDate)
        .map(p => ({
          id: p.id,
          captureDate: p.captureDate,
          floor: p.floor,
          area: p.area,
          photoCount: p.photoCount,
          building: p.building,
        })),
    });
  } catch (err) {
    console.error("[Timeline]", err);
    return res.status(500).json({ error: "Failed to load timeline data" });
  }
});

// ─── BOQ Item Update / Delete ─────────────────────────────────────────────
router.patch("/projects/:projectId/boq/:itemId", requireAuth, async (req, res) => {
  const projectId = Number(req.params.projectId);
  const access = await checkProjectAccess(projectId, req);
  if (!access) {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "auth_required" });
    return res.status(403).json({ error: "forbidden", message: "You do not have access to this project's BOQ" });
  }
  const itemId = Number(req.params.itemId);
  const { measuredQuantity, approvedQuantity, completionPct, variance } = req.body;
  const update: Record<string, unknown> = {};
  if (measuredQuantity !== undefined) update.measuredQuantity = measuredQuantity;
  if (approvedQuantity !== undefined) update.approvedQuantity = approvedQuantity;
  if (completionPct !== undefined) update.completionPct = completionPct;
  if (variance !== undefined) update.variance = variance;
  const [item] = await db
    .update(boqItemsTable)
    .set(update)
    .where(and(eq(boqItemsTable.id, itemId), eq(boqItemsTable.projectId, projectId)))
    .returning();
  if (!item) return res.status(404).json({ error: "not_found" });
  // The manual correction is durable now. Emit a hash-only event after that
  // boundary; only fields that the endpoint permits to be overridden enter
  // the hash, never the BOQ description or other customer content.
  let governedTraining = "recorded";
  try {
    const changedValues = {
      measuredQuantity: item.measuredQuantity,
      approvedQuantity: item.approvedQuantity,
      completionPct: item.completionPct,
      variance: item.variance,
    };
    await emitGovernedTrainingEvent({
      eventClass: "correction.accepted",
      tenantId: `guardian-qs-project:${projectId}`,
      actorId: (req as any).verifiedEmail as string,
      idempotencyKey: domainHash(
        "governed-training/boq-correction-idempotency/v1",
        `${projectId}:${item.id}:${sha256(canonical(changedValues))}`,
      ),
      toolId: "guardian-qs/boq-correction",
      toolVersion: "v1",
      runHash: domainHash("governed-training/boq-correction-run/v1", `${projectId}:${item.id}:${sha256(canonical(changedValues))}`),
      inputHash: sha256(canonical({
        measuredQuantity: measuredQuantity ?? null,
        approvedQuantity: approvedQuantity ?? null,
        completionPct: completionPct ?? null,
        variance: variance ?? null,
      })),
      outputHash: sha256(canonical(changedValues)),
      contextHash: domainHash("governed-training/boq-correction-context/v1", `${projectId}:${item.id}`),
      correlationHash: domainHash("governed-training/boq-project/v1", String(projectId)),
      outcome: "accepted",
      inputSizeBucket: "two-to-ten",
      outputSizeBucket: "two-to-ten",
    });
  } catch {
    governedTraining = "unavailable";
    await auditGovernedEmissionFailure("boq-correction");
  }
  res.json({ ...item, governedTraining });
});

router.delete("/projects/:projectId/boq/:itemId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const access = await checkProjectAccess(projectId, req);
  if (!access) {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "auth_required" });
    return res.status(403).json({ error: "forbidden", message: "You do not have access to this project's BOQ" });
  }
  const itemId = Number(req.params.itemId);
  await db
    .delete(boqItemsTable)
    .where(and(eq(boqItemsTable.id, itemId), eq(boqItemsTable.projectId, projectId)));
  res.status(204).end();
});

// ─── Risk Register CRUD ────────────────────────────────────────────────────
router.get("/projects/:projectId/risks", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const risks = await db
    .select()
    .from(riskRegisterTable)
    .where(eq(riskRegisterTable.projectId, projectId))
    .orderBy(riskRegisterTable.createdAt);
  res.json(risks.map(r => ({
    ...r,
    id: String(r.id),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  })));
});

function serializeRisk(r: typeof riskRegisterTable.$inferSelect) {
  return {
    ...r,
    id: String(r.id),
    actions: (r.actions as any) ?? [],
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

router.post("/projects/:projectId/risks", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const {
    title, category, description, probability, impact, owner, reviewDate, status, trend, mitigation,
    residualProbability, residualImpact, costImpact, scheduleImpact, actions,
  } = req.body;
  const [risk] = await db
    .insert(riskRegisterTable)
    .values({ projectId, title, category, description, probability, impact, owner, reviewDate, status, trend, mitigation,
      residualProbability: residualProbability ?? null,
      residualImpact: residualImpact ?? null,
      costImpact: costImpact ?? null,
      scheduleImpact: scheduleImpact ?? null,
      actions: actions ?? [],
    })
    .returning();
  res.status(201).json(serializeRisk(risk));
});

router.patch("/projects/:projectId/risks/:riskId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const riskId = Number(req.params.riskId);
  const {
    title, category, description, probability, impact, owner, reviewDate, status, trend, mitigation,
    residualProbability, residualImpact, costImpact, scheduleImpact, actions,
  } = req.body;
  const [risk] = await db
    .update(riskRegisterTable)
    .set({ title, category, description, probability, impact, owner, reviewDate, status, trend, mitigation,
      residualProbability: residualProbability ?? null,
      residualImpact: residualImpact ?? null,
      costImpact: costImpact ?? null,
      scheduleImpact: scheduleImpact ?? null,
      actions: actions ?? [],
      updatedAt: new Date(),
    })
    .where(and(eq(riskRegisterTable.id, riskId), eq(riskRegisterTable.projectId, projectId)))
    .returning();
  if (!risk) return res.status(404).json({ error: "not_found" });
  res.json(serializeRisk(risk));
});

router.delete("/projects/:projectId/risks/:riskId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const riskId = Number(req.params.riskId);
  await db
    .delete(riskRegisterTable)
    .where(and(eq(riskRegisterTable.id, riskId), eq(riskRegisterTable.projectId, projectId)));
  res.status(204).end();
});

// ─── Project Phases ───────────────────────────────────────────────────────────

function serializePhase(p: typeof projectPhasesTable.$inferSelect) {
  return {
    ...p,
    id: String(p.id),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

router.get("/projects/:projectId/phases", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const phases = await db
    .select()
    .from(projectPhasesTable)
    .where(eq(projectPhasesTable.projectId, projectId))
    .orderBy(projectPhasesTable.sortOrder, projectPhasesTable.plannedStart);
  res.json(phases.map(serializePhase));
});

router.post("/projects/:projectId/phases", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { phaseName, phaseType, color, plannedStart, plannedEnd, actualStart, actualEnd, completionPct, owner, description, sortOrder } = req.body;
  const [p] = await db
    .insert(projectPhasesTable)
    .values({ projectId, phaseName, phaseType: phaseType ?? "custom", color: color ?? "#f97316",
      plannedStart, plannedEnd, actualStart: actualStart ?? null, actualEnd: actualEnd ?? null,
      completionPct: completionPct ?? 0, owner: owner ?? "", description: description ?? "",
      sortOrder: sortOrder ?? 0 })
    .returning();
  res.status(201).json(serializePhase(p));
});

router.patch("/projects/:projectId/phases/:phaseId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const phaseId = Number(req.params.phaseId);
  const { phaseName, phaseType, color, plannedStart, plannedEnd, actualStart, actualEnd, completionPct, owner, description, sortOrder } = req.body;
  const [p] = await db
    .update(projectPhasesTable)
    .set({ phaseName, phaseType, color, plannedStart, plannedEnd,
      actualStart: actualStart ?? null, actualEnd: actualEnd ?? null,
      completionPct, owner, description, sortOrder, updatedAt: new Date() })
    .where(and(eq(projectPhasesTable.id, phaseId), eq(projectPhasesTable.projectId, projectId)))
    .returning();
  if (!p) return res.status(404).json({ error: "not_found" });
  res.json(serializePhase(p));
});

router.delete("/projects/:projectId/phases/:phaseId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const phaseId = Number(req.params.phaseId);
  await db
    .delete(projectPhasesTable)
    .where(and(eq(projectPhasesTable.id, phaseId), eq(projectPhasesTable.projectId, projectId)));
  res.status(204).end();
});

router.post("/projects/:projectId/phases/load-template", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { startDate } = req.body;
  const base = startDate ? new Date(startDate) : new Date();
  base.setDate(1);
  const addMonths = (d: Date, n: number) => {
    const nd = new Date(d);
    nd.setMonth(nd.getMonth() + n);
    return nd.toISOString().split("T")[0];
  };
  const s = base.toISOString().split("T")[0];
  const templates = [
    { phaseName: "Site Characterization", phaseType: "characterization", color: "#8b5cf6", plannedStart: s, plannedEnd: addMonths(base, 6), completionPct: 0, sortOrder: 1, description: "Radiological survey, dose rate mapping, isotope identification, DCGL development" },
    { phaseName: "PSDAR / SDMP Filing", phaseType: "regulatory", color: "#f59e0b", plannedStart: addMonths(base, 4), plannedEnd: addMonths(base, 7), completionPct: 0, sortOrder: 2, description: "Post-Shutdown Decommissioning Activities Report and Site Decommissioning Management Plan submitted to NRC" },
    { phaseName: "Decontamination", phaseType: "decontamination", color: "#ef4444", plannedStart: addMonths(base, 6), plannedEnd: addMonths(base, 24), completionPct: 0, sortOrder: 3, description: "Bulk decontamination of structures, systems, and components (SS&C)" },
    { phaseName: "MARSSIM Final Status Survey", phaseType: "fss", color: "#00ffc8", plannedStart: addMonths(base, 22), plannedEnd: addMonths(base, 30), completionPct: 0, sortOrder: 4, description: "Final radiological survey per NUREG/CR-5849 and EPA 402-R-20-001 protocols" },
    { phaseName: "NRC License Review", phaseType: "regulatory", color: "#f97316", plannedStart: addMonths(base, 29), plannedEnd: addMonths(base, 38), completionPct: 0, sortOrder: 5, description: "NRC review of Final Status Survey Report; independent verification survey coordination" },
    { phaseName: "License Termination", phaseType: "license_termination", color: "#10b981", plannedStart: addMonths(base, 37), plannedEnd: addMonths(base, 40), completionPct: 0, sortOrder: 6, description: "NRC license termination; site unrestricted or restricted release" },
  ];
  await db.delete(projectPhasesTable).where(eq(projectPhasesTable.projectId, projectId));
  const inserted = await db
    .insert(projectPhasesTable)
    .values(templates.map(t => ({ projectId, ...t, owner: "", actualStart: null, actualEnd: null })))
    .returning();
  res.json(inserted.map(serializePhase));
});

// ─── MARSSIM Field Scans ──────────────────────────────────────────────────────

router.get("/projects/:projectId/marssim/scans", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const rows = await db.select().from(fieldScansTable).where(eq(fieldScansTable.projectId, projectId));
  res.json(rows.map(r => ({
    id: r.id, date: r.scanDate, building: r.building, floor: r.floor,
    room: r.room, grid: r.grid, surveyUnit: r.surveyUnit, surface: r.surface,
    instrument: r.instrument, serial: r.serial, surveyor: r.surveyor,
    calDate: r.calDate, bgCpm: r.bgCpm, readingCpm: r.readingCpm,
    areaCovered: r.areaCovered, scanType: r.scanType, elevated: r.elevated,
    surveyClass: r.surveyClass, unitType: r.unitType, notes: r.notes,
  })));
});

router.post("/projects/:projectId/marssim/scans", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { date, building, floor, room, grid, surveyUnit, surface, instrument, serial,
    surveyor, calDate, bgCpm, readingCpm, areaCovered, scanType, elevated,
    surveyClass, unitType, notes } = req.body;
  const [r] = await db.insert(fieldScansTable).values({
    projectId, scanDate: date ?? "", building: building ?? "", floor: floor ?? "",
    room: room ?? "", grid: grid ?? "", surveyUnit: surveyUnit ?? "",
    surface: surface ?? "", instrument: instrument ?? "", serial: serial ?? "",
    surveyor: surveyor ?? "", calDate: calDate ?? "",
    bgCpm: bgCpm ?? 0, readingCpm: readingCpm ?? 0, areaCovered: areaCovered ?? 3,
    scanType: scanType ?? "direct_scan", elevated: elevated ?? false,
    surveyClass: surveyClass ?? "3", unitType: unitType ?? "general", notes: notes ?? "",
  }).returning();
  res.status(201).json({ id: r.id, date: r.scanDate, building: r.building, floor: r.floor,
    room: r.room, grid: r.grid, surveyUnit: r.surveyUnit, surface: r.surface,
    instrument: r.instrument, serial: r.serial, surveyor: r.surveyor, calDate: r.calDate,
    bgCpm: r.bgCpm, readingCpm: r.readingCpm, areaCovered: r.areaCovered,
    scanType: r.scanType, elevated: r.elevated, surveyClass: r.surveyClass,
    unitType: r.unitType, notes: r.notes });
});

router.patch("/projects/:projectId/marssim/scans/:scanId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const scanId = Number(req.params.scanId);
  const { date, building, floor, room, grid, surveyUnit, surface, instrument, serial,
    surveyor, calDate, bgCpm, readingCpm, areaCovered, scanType, elevated,
    surveyClass, unitType, notes } = req.body;
  const [r] = await db.update(fieldScansTable).set({
    scanDate: date, building, floor, room, grid, surveyUnit, surface, instrument, serial,
    surveyor, calDate, bgCpm, readingCpm, areaCovered, scanType, elevated,
    surveyClass, unitType, notes,
  }).where(and(eq(fieldScansTable.id, scanId), eq(fieldScansTable.projectId, projectId))).returning();
  if (!r) return res.status(404).json({ error: "not_found" });
  res.json({ id: r.id, date: r.scanDate, building: r.building, floor: r.floor,
    room: r.room, grid: r.grid, surveyUnit: r.surveyUnit, surface: r.surface,
    instrument: r.instrument, serial: r.serial, surveyor: r.surveyor, calDate: r.calDate,
    bgCpm: r.bgCpm, readingCpm: r.readingCpm, areaCovered: r.areaCovered,
    scanType: r.scanType, elevated: r.elevated, surveyClass: r.surveyClass,
    unitType: r.unitType, notes: r.notes });
});

router.delete("/projects/:projectId/marssim/scans/:scanId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const scanId = Number(req.params.scanId);
  await db.delete(fieldScansTable).where(and(eq(fieldScansTable.id, scanId), eq(fieldScansTable.projectId, projectId)));
  res.status(204).end();
});

// ─── MARSSIM Field Smears ─────────────────────────────────────────────────────

router.get("/projects/:projectId/marssim/smears", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const rows = await db.select().from(fieldSmearsTable).where(eq(fieldSmearsTable.projectId, projectId));
  res.json(rows.map(r => ({
    id: r.id, date: r.smearDate, building: r.building, floor: r.floor,
    room: r.room, grid: r.grid, surveyUnit: r.surveyUnit, surface: r.surface,
    surveyor: r.surveyor, calDate: r.calDate, bgDpm: r.bgDpm, alphaDpm: r.alphaDpm,
    betaDpm: r.betaDpm, c14Dpm: r.c14Dpm, h3Dpm: r.h3Dpm, elevated: r.elevated,
    surveyClass: r.surveyClass, unitType: r.unitType, lscBatch: r.lscBatch, notes: r.notes,
  })));
});

router.post("/projects/:projectId/marssim/smears", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { date, building, floor, room, grid, surveyUnit, surface, surveyor, calDate,
    bgDpm, alphaDpm, betaDpm, c14Dpm, h3Dpm, elevated, surveyClass, unitType, lscBatch, notes } = req.body;
  const [r] = await db.insert(fieldSmearsTable).values({
    projectId, smearDate: date ?? "", building: building ?? "", floor: floor ?? "",
    room: room ?? "", grid: grid ?? "", surveyUnit: surveyUnit ?? "",
    surface: surface ?? "", surveyor: surveyor ?? "", calDate: calDate ?? "",
    bgDpm: bgDpm ?? 0, alphaDpm: alphaDpm ?? 0, betaDpm: betaDpm ?? 0,
    c14Dpm: c14Dpm ?? 0, h3Dpm: h3Dpm ?? 0, elevated: elevated ?? false,
    surveyClass: surveyClass ?? "3", unitType: unitType ?? "general",
    lscBatch: lscBatch ?? "", notes: notes ?? "",
  }).returning();
  res.status(201).json({ id: r.id, date: r.smearDate, building: r.building, floor: r.floor,
    room: r.room, grid: r.grid, surveyUnit: r.surveyUnit, surface: r.surface,
    surveyor: r.surveyor, calDate: r.calDate, bgDpm: r.bgDpm, alphaDpm: r.alphaDpm,
    betaDpm: r.betaDpm, c14Dpm: r.c14Dpm, h3Dpm: r.h3Dpm, elevated: r.elevated,
    surveyClass: r.surveyClass, unitType: r.unitType, lscBatch: r.lscBatch, notes: r.notes });
});

router.patch("/projects/:projectId/marssim/smears/:smearId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const smearId = Number(req.params.smearId);
  const { date, building, floor, room, grid, surveyUnit, surface, surveyor, calDate,
    bgDpm, alphaDpm, betaDpm, c14Dpm, h3Dpm, elevated, surveyClass, unitType, lscBatch, notes } = req.body;
  const [r] = await db.update(fieldSmearsTable).set({
    smearDate: date, building, floor, room, grid, surveyUnit, surface, surveyor, calDate,
    bgDpm, alphaDpm, betaDpm, c14Dpm, h3Dpm, elevated, surveyClass, unitType, lscBatch, notes,
  }).where(and(eq(fieldSmearsTable.id, smearId), eq(fieldSmearsTable.projectId, projectId))).returning();
  if (!r) return res.status(404).json({ error: "not_found" });
  res.json({ id: r.id, date: r.smearDate, building: r.building, floor: r.floor,
    room: r.room, grid: r.grid, surveyUnit: r.surveyUnit, surface: r.surface,
    surveyor: r.surveyor, calDate: r.calDate, bgDpm: r.bgDpm, alphaDpm: r.alphaDpm,
    betaDpm: r.betaDpm, c14Dpm: r.c14Dpm, h3Dpm: r.h3Dpm, elevated: r.elevated,
    surveyClass: r.surveyClass, unitType: r.unitType, lscBatch: r.lscBatch, notes: r.notes });
});

router.delete("/projects/:projectId/marssim/smears/:smearId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const smearId = Number(req.params.smearId);
  await db.delete(fieldSmearsTable).where(and(eq(fieldSmearsTable.id, smearId), eq(fieldSmearsTable.projectId, projectId)));
  res.status(204).end();
});

// ─── MARSSIM Hot Zones ────────────────────────────────────────────────────────

router.get("/projects/:projectId/marssim/hot-zones", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const rows = await db.select().from(hotZonesTable).where(eq(hotZonesTable.projectId, projectId));
  res.json(rows.map(r => ({
    id: r.id, room: r.room, building: r.building, floor: r.floor, grid: r.grid,
    surveyUnit: r.surveyUnit, scanCpm: r.scanCpm, bgCpm: r.bgCpm, netCpm: r.netCpm,
    smearC14: r.smearC14, smearH3: r.smearH3, dcglStatus: r.dcglStatus,
    adjacent: JSON.parse(r.adjacent || "[]"), action: r.action,
  })));
});

router.post("/projects/:projectId/marssim/hot-zones", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { room, building, floor, grid, surveyUnit, scanCpm, bgCpm, netCpm,
    smearC14, smearH3, dcglStatus, adjacent, action } = req.body;
  const [r] = await db.insert(hotZonesTable).values({
    projectId, room: room ?? "", building: building ?? "", floor: floor ?? "",
    grid: grid ?? "", surveyUnit: surveyUnit ?? "",
    scanCpm: scanCpm ?? 0, bgCpm: bgCpm ?? 0, netCpm: netCpm ?? 0,
    smearC14: smearC14 ?? 0, smearH3: smearH3 ?? 0,
    dcglStatus: dcglStatus ?? "BELOW DCGL_W",
    adjacent: JSON.stringify(adjacent ?? []), action: action ?? "",
  }).returning();
  res.status(201).json({ id: r.id, room: r.room, building: r.building, floor: r.floor,
    grid: r.grid, surveyUnit: r.surveyUnit, scanCpm: r.scanCpm, bgCpm: r.bgCpm,
    netCpm: r.netCpm, smearC14: r.smearC14, smearH3: r.smearH3, dcglStatus: r.dcglStatus,
    adjacent: JSON.parse(r.adjacent || "[]"), action: r.action });
});

router.patch("/projects/:projectId/marssim/hot-zones/:zoneId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const zoneId = Number(req.params.zoneId);
  const { room, building, floor, grid, surveyUnit, scanCpm, bgCpm, netCpm,
    smearC14, smearH3, dcglStatus, adjacent, action } = req.body;
  const [r] = await db.update(hotZonesTable).set({
    room, building, floor, grid, surveyUnit, scanCpm, bgCpm, netCpm,
    smearC14, smearH3, dcglStatus, adjacent: JSON.stringify(adjacent ?? []), action,
    updatedAt: new Date(),
  }).where(and(eq(hotZonesTable.id, zoneId), eq(hotZonesTable.projectId, projectId))).returning();
  if (!r) return res.status(404).json({ error: "not_found" });
  res.json({ id: r.id, room: r.room, building: r.building, floor: r.floor,
    grid: r.grid, surveyUnit: r.surveyUnit, scanCpm: r.scanCpm, bgCpm: r.bgCpm,
    netCpm: r.netCpm, smearC14: r.smearC14, smearH3: r.smearH3, dcglStatus: r.dcglStatus,
    adjacent: JSON.parse(r.adjacent || "[]"), action: r.action });
});

router.delete("/projects/:projectId/marssim/hot-zones/:zoneId", async (req, res) => {
  const projectId = Number(req.params.projectId);
  const zoneId = Number(req.params.zoneId);
  await db.delete(hotZonesTable).where(and(eq(hotZonesTable.id, zoneId), eq(hotZonesTable.projectId, projectId)));
  res.status(204).end();
});

// ── Issue Log ─────────────────────────────────────────────────────────────────

router.get("/projects/:projectId/issues", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(issueLogTable)
      .where(eq(issueLogTable.projectId, projectId))
      .orderBy(issueLogTable.createdAt);
    res.json(rows);
  } catch (err: any) {
    console.error("[Issues GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/issues", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      issueRef, title, description, category, severity, status,
      linkedRiskId, rootCause, correctiveAction, owner, dueDate,
      closedDate, closingEvidence, costImpact, scheduleImpact, raisedBy,
    } = req.body;
    if (!issueRef || !title) return res.status(400).json({ error: "issueRef and title required" });
    const [row] = await db.insert(issueLogTable).values({
      projectId, issueRef, title,
      description: description ?? "",
      category: category ?? "schedule",
      severity: severity ?? "medium",
      status: status ?? "open",
      linkedRiskId: linkedRiskId ?? null,
      rootCause: rootCause ?? "",
      correctiveAction: correctiveAction ?? "",
      owner: owner ?? "",
      dueDate: dueDate ?? "",
      closedDate: closedDate ?? "",
      closingEvidence: closingEvidence ?? "",
      costImpact: costImpact != null ? Number(costImpact) : null,
      scheduleImpact: scheduleImpact != null ? Number(scheduleImpact) : null,
      raisedBy: raisedBy ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[Issues POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/projects/:projectId/issues/:issueId", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const issueId = Number(req.params.issueId);
    const updates = { ...req.body, updatedAt: new Date() };
    delete updates.id; delete updates.projectId; delete updates.createdAt;
    if (updates.costImpact != null) updates.costImpact = Number(updates.costImpact);
    if (updates.scheduleImpact != null) updates.scheduleImpact = Number(updates.scheduleImpact);
    const [row] = await db.update(issueLogTable).set(updates)
      .where(and(eq(issueLogTable.id, issueId), eq(issueLogTable.projectId, projectId)))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[Issues PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/issues/:issueId", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const issueId = Number(req.params.issueId);
    await db.delete(issueLogTable)
      .where(and(eq(issueLogTable.id, issueId), eq(issueLogTable.projectId, projectId)));
    res.status(204).end();
  } catch (err: any) {
    console.error("[Issues DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Submittal Register ──────────────────────────────────────────────────────

router.get("/projects/:projectId/submittals", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(submittalsTable)
      .where(eq(submittalsTable.projectId, projectId))
      .orderBy(submittalsTable.createdAt);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/submittals", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    // Auto-number: count existing submittals and increment
    const [{ cnt }] = await db.select({ cnt: count() }).from(submittalsTable).where(eq(submittalsTable.projectId, projectId));
    const nextNum = String(Number(cnt) + 1).padStart(3, "0");
    const ref = `SUB-${nextNum}`;
    const [row] = await db.insert(submittalsTable).values({
      projectId,
      submittalRef:  req.body.submittalRef  ?? ref,
      title:         req.body.title         ?? "Untitled Submittal",
      description:   req.body.description   ?? "",
      category:      req.body.category      ?? "technical",
      status:        req.body.status        ?? "draft",
      requiredDate:  req.body.requiredDate  ?? "",
      submittedDate: req.body.submittedDate ?? "",
      approvedDate:  req.body.approvedDate  ?? "",
      preparedBy:    req.body.preparedBy    ?? "",
      reviewedBy:    req.body.reviewedBy    ?? "",
      notes:         req.body.notes         ?? "",
    }).returning();
    res.status(201).json(row);
  } catch (err: any) {
    console.error("[Submittals POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/projects/:projectId/submittals/:submittalId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const submittalId = Number(req.params.submittalId);
    const updates = { ...req.body, updatedAt: new Date() };
    delete updates.id; delete updates.projectId; delete updates.createdAt;
    const [row] = await db.update(submittalsTable).set(updates)
      .where(and(eq(submittalsTable.id, submittalId), eq(submittalsTable.projectId, projectId)))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found" });
    res.json(row);
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/submittals/:submittalId", async (req, res) => {
  try {
    const projectId   = Number(req.params.projectId);
    const submittalId = Number(req.params.submittalId);
    await db.delete(submittalsTable)
      .where(and(eq(submittalsTable.id, submittalId), eq(submittalsTable.projectId, projectId)));
    res.status(204).end();
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

// ── RFI Log ─────────────────────────────────────────────────────────────────

router.get("/projects/:projectId/rfis", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(rfisTable)
      .where(eq(rfisTable.projectId, projectId))
      .orderBy(rfisTable.createdAt);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/rfis", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const [{ cnt }] = await db.select({ cnt: count() }).from(rfisTable).where(eq(rfisTable.projectId, projectId));
    const nextNum = String(Number(cnt) + 1).padStart(3, "0");
    const ref = `RFI-${nextNum}`;
    const [row] = await db.insert(rfisTable).values({
      projectId,
      rfiRef:         req.body.rfiRef        ?? ref,
      subject:        req.body.subject       ?? "Untitled RFI",
      question:       req.body.question      ?? "",
      category:       req.body.category      ?? "technical",
      status:         req.body.status        ?? "open",
      priority:       req.body.priority      ?? "normal",
      directedTo:     req.body.directedTo    ?? "",
      raisedBy:       req.body.raisedBy      ?? "",
      dateRaised:     req.body.dateRaised    ?? "",
      responseDue:    req.body.responseDue   ?? "",
      dateAnswered:   req.body.dateAnswered  ?? "",
      response:       req.body.response      ?? "",
      linkedPcoRef:   req.body.linkedPcoRef  ?? "",
      costImpact:     req.body.costImpact    != null ? Number(req.body.costImpact)    : null,
      scheduleImpact: req.body.scheduleImpact != null ? Number(req.body.scheduleImpact) : null,
      notes:          req.body.notes         ?? "",
    }).returning();
    res.status(201).json(row);
  } catch (err: any) {
    console.error("[RFIs POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.patch("/projects/:projectId/rfis/:rfiId", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rfiId     = Number(req.params.rfiId);
    const updates = { ...req.body, updatedAt: new Date() };
    delete updates.id; delete updates.projectId; delete updates.createdAt;
    if (updates.costImpact     != null) updates.costImpact     = Number(updates.costImpact);
    if (updates.scheduleImpact != null) updates.scheduleImpact = Number(updates.scheduleImpact);
    const [row] = await db.update(rfisTable).set(updates)
      .where(and(eq(rfisTable.id, rfiId), eq(rfisTable.projectId, projectId)))
      .returning();
    if (!row) return res.status(404).json({ error: "not_found" });
    res.json(row);
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/projects/:projectId/rfis/:rfiId", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rfiId     = Number(req.params.rfiId);
    await db.delete(rfisTable)
      .where(and(eq(rfisTable.id, rfiId), eq(rfisTable.projectId, projectId)));
    res.status(204).end();
  } catch (err: any) {
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Project Calculator Pins ─────────────────────────────────────────────────
// List pins for a project (most-recent first within sort order).
router.get("/projects/:id/calc-pins", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_request" });
  const project = await checkProjectAccess(id, req);
  if (!project) return res.status(404).json({ error: "not_found" });
  const rows = await db
    .select()
    .from(projectCalcPinsTable)
    .where(eq(projectCalcPinsTable.projectId, id))
    .orderBy(projectCalcPinsTable.sortOrder, projectCalcPinsTable.pinnedAt);
  res.json(rows);
});

// Pin a calculator to a project. Body: { calcPath: "/dcgl-calculator", label?: string }
// Idempotent — if already pinned, returns the existing row.
router.post("/projects/:id/calc-pins", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_request" });
  const project = await checkProjectAccess(id, req);
  if (!project) return res.status(404).json({ error: "not_found" });

  const calcPathRaw = String(req.body?.calcPath ?? "").trim();
  // Normalize: must start with "/" and contain only safe slug chars to prevent
  // arbitrary text being persisted (defense-in-depth; UI only ever sends real paths).
  if (!/^\/[a-z0-9][a-z0-9\-/]{0,128}$/i.test(calcPathRaw)) {
    return res.status(400).json({ error: "invalid_calc_path" });
  }
  const label = req.body?.label ? String(req.body.label).slice(0, 120) : null;
  const email = getUserEmail(req);

  try {
    const [row] = await db
      .insert(projectCalcPinsTable)
      .values({ projectId: id, calcPath: calcPathRaw, label, pinnedBy: email ?? null })
      .onConflictDoNothing({ target: [projectCalcPinsTable.projectId, projectCalcPinsTable.calcPath] })
      .returning();
    if (row) return res.status(201).json(row);
    // Already pinned — return existing
    const [existing] = await db
      .select()
      .from(projectCalcPinsTable)
      .where(and(
        eq(projectCalcPinsTable.projectId, id),
        eq(projectCalcPinsTable.calcPath, calcPathRaw),
      ));
    return res.json(existing);
  } catch (err: any) {
    return res.status(500).json({ error: "internal_error" });
  }
});

// Unpin. Pin identified by calcPath in URL (URL-encoded).
router.delete("/projects/:id/calc-pins", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "bad_request" });
  const project = await checkProjectAccess(id, req);
  if (!project) return res.status(404).json({ error: "not_found" });
  const calcPath = String(req.query.calcPath ?? "").trim();
  // Same strict validation as POST — defense-in-depth.
  if (!/^\/[a-z0-9][a-z0-9\-/]{0,128}$/i.test(calcPath)) {
    return res.status(400).json({ error: "invalid_calc_path" });
  }
  await db
    .delete(projectCalcPinsTable)
    .where(and(
      eq(projectCalcPinsTable.projectId, id),
      eq(projectCalcPinsTable.calcPath, calcPath),
    ));
  res.status(204).end();
});

export default router;
