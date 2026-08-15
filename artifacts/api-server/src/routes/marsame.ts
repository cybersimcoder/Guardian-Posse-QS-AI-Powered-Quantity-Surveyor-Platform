/**
 * MARSAME — Multi-Agency Radiation Survey and Assessment of Metallic and
 * Environmentally Contaminated Sites (NUREG-1575 Supplement 1)
 *
 * Full API parity with the MARSSIM route:
 *   • Survey CRUD
 *   • Item CRUD (equipment / materials)
 *   • Measurement CRUD with release-criteria check + NCR auto-trigger
 *   • Per-item release decision
 *   • NCR management (GET / PATCH)
 *   • Regulations reference data
 *   • AI chat (MARSAME-specific knowledge base)
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  marsameSurveysTable,
  marsameItemsTable,
  marsameMeasurementsTable,
  marsameNcrEventsTable,
} from "@workspace/db/schema";
import { eq, and, sql } from "drizzle-orm";

const router = Router();

// ═══════════════════════════════════════════════════════════════════════════
// Release-limit lookup — NRC Regulatory Guide 1.86 (primary) and
// DOE-STD-5400.5 (DOE facilities).
// Units: dpm/100cm²
// ═══════════════════════════════════════════════════════════════════════════

type ContamType = "beta_gamma" | "alpha" | "transuranic";
type Framework = "nrc_rg186" | "doe_std5400" | "epa_marsame" | "nrc_10cfr20";

interface ReleaseLimits {
  fixedAvg: number;   // average fixed (total) contamination limit
  fixedMax: number;   // maximum single-reading fixed limit
  removableAvg: number;
  removableMax: number;
  reference: string;
}

const RELEASE_LIMITS: Record<Framework, Record<ContamType, ReleaseLimits>> = {
  nrc_rg186: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "NRC Regulatory Guide 1.86 Table 1 (beta-gamma emitters)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "NRC Regulatory Guide 1.86 Table 1 (natural uranium, Th-nat, Ra-226, daughters)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "NRC Regulatory Guide 1.86 Table 1 (transuranics: Pu-239, Po-210, Ra-228, U-233)" },
  },
  doe_std5400: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "DOE-STD-5400.5 Table II-1 (beta-gamma emitters)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "DOE-STD-5400.5 Table II-1 (alpha emitters, natural series)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "DOE-STD-5400.5 Table II-1 (transuranics / high-toxicity alpha)" },
  },
  epa_marsame: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "EPA 402-R-20-001 / NUREG-1575 Supp.1 (beta-gamma)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "EPA 402-R-20-001 / NUREG-1575 Supp.1 (alpha, natural series)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "EPA 402-R-20-001 / NUREG-1575 Supp.1 (transuranics)" },
  },
  nrc_10cfr20: {
    beta_gamma:   { fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  reference: "10 CFR 20 Subpart E / NUREG-1757 Vol.2 (beta-gamma)" },
    alpha:        { fixedAvg: 1000,  fixedMax: 3000,  removableAvg: 200,  removableMax: 600,   reference: "10 CFR 20 Subpart E / NUREG-1757 Vol.2 (alpha)" },
    transuranic:  { fixedAvg: 200,   fixedMax: 600,   removableAvg: 20,   removableMax: 60,    reference: "10 CFR 20 Subpart E / NUREG-1757 Vol.2 (transuranics)" },
  },
};

function getLimits(framework: string, contamType: string): ReleaseLimits {
  const fw = (RELEASE_LIMITS[framework as Framework] ?? RELEASE_LIMITS.nrc_rg186);
  return fw[contamType as ContamType] ?? fw.beta_gamma;
}

// Minimum scan/smear counts per MARSAME categorization + NUREG-1575 Supp.1
function getMinCounts(categorization: string): { minScans: number; minSmears: number } {
  switch (categorization) {
    case "impacted_class1": return { minScans: 7,  minSmears: 7  };
    case "impacted_class2": return { minScans: 5,  minSmears: 5  };
    case "impacted_class3": return { minScans: 4,  minSmears: 4  };
    default:                return { minScans: 0,  minSmears: 0  };
  }
}

// ── Format helpers ─────────────────────────────────────────────────────────

function formatSurvey(s: typeof marsameSurveysTable.$inferSelect) {
  return { ...s, createdAt: s.createdAt?.toISOString(), updatedAt: s.updatedAt?.toISOString() };
}

function formatItem(i: typeof marsameItemsTable.$inferSelect) {
  return { ...i, createdAt: i.createdAt?.toISOString(), updatedAt: i.updatedAt?.toISOString() };
}

function formatMeasurement(m: typeof marsameMeasurementsTable.$inferSelect) {
  return { ...m, measuredAt: m.measuredAt?.toISOString(), createdAt: m.createdAt?.toISOString() };
}

// ═══════════════════════════════════════════════════════════════════════════
// SURVEYS
// ═══════════════════════════════════════════════════════════════════════════

router.get("/projects/:projectId/marsame/surveys", async (req, res) => {
  try {
    const surveys = await db.select().from(marsameSurveysTable)
      .where(eq(marsameSurveysTable.projectId, Number(req.params.projectId)));
    return res.json(surveys.map(formatSurvey));
  } catch (err) {
    console.error("[MARSAME] GET surveys:", err);
    return res.status(500).json({ error: "Failed to fetch MARSAME surveys" });
  }
});

router.post("/projects/:projectId/marsame/surveys", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const { surveyName, surveyType, siteDescription, regulatoryFramework, releaseScenario, notes } = req.body;
    if (!surveyName || !regulatoryFramework) {
      return res.status(400).json({ error: "surveyName and regulatoryFramework are required" });
    }
    const [survey] = await db.insert(marsameSurveysTable).values({
      projectId, surveyName,
      surveyType: surveyType ?? "equipment_release",
      siteDescription, regulatoryFramework,
      releaseScenario: releaseScenario ?? "unrestricted",
      notes,
    }).returning();
    return res.status(201).json(formatSurvey(survey));
  } catch (err) {
    console.error("[MARSAME] POST survey:", err);
    return res.status(500).json({ error: "Failed to create MARSAME survey" });
  }
});

router.get("/marsame/surveys/:id", async (req, res) => {
  try {
    const [survey] = await db.select().from(marsameSurveysTable)
      .where(eq(marsameSurveysTable.id, Number(req.params.id)));
    if (!survey) return res.status(404).json({ error: "Survey not found" });
    return res.json(formatSurvey(survey));
  } catch (err) {
    console.error("[MARSAME] GET survey:", err);
    return res.status(500).json({ error: "Failed to fetch survey" });
  }
});

router.patch("/marsame/surveys/:id", async (req, res) => {
  try {
    const { status, notes } = req.body;
    const [updated] = await db.update(marsameSurveysTable)
      .set({ ...(status ? { status } : {}), ...(notes !== undefined ? { notes } : {}), updatedAt: new Date() })
      .where(eq(marsameSurveysTable.id, Number(req.params.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: "Survey not found" });
    return res.json(formatSurvey(updated));
  } catch (err) {
    console.error("[MARSAME] PATCH survey:", err);
    return res.status(500).json({ error: "Failed to update survey" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ITEMS (equipment / materials)
// ═══════════════════════════════════════════════════════════════════════════

router.get("/marsame/surveys/:id/items", async (req, res) => {
  try {
    const items = await db.select().from(marsameItemsTable)
      .where(eq(marsameItemsTable.surveyId, Number(req.params.id)));
    return res.json(items.map(formatItem));
  } catch (err) {
    console.error("[MARSAME] GET items:", err);
    return res.status(500).json({ error: "Failed to fetch items" });
  }
});

router.post("/marsame/surveys/:id/items", async (req, res) => {
  try {
    const surveyId = Number(req.params.id);

    const [survey] = await db.select().from(marsameSurveysTable)
      .where(eq(marsameSurveysTable.id, surveyId)).limit(1);
    if (!survey) return res.status(404).json({ error: "Survey not found" });

    const {
      itemName, itemCategory, material, areaCm2, inaccessibleFraction,
      volumetricConcern, categorization, contaminationType,
      fixedLimitAvg, fixedLimitMax, removableLimitAvg, removableLimitMax,
      tagId, location, notes,
    } = req.body;

    if (!itemName) return res.status(400).json({ error: "itemName is required" });

    const cat = categorization ?? "impacted_class1";
    const ct  = contaminationType ?? "beta_gamma";
    const { minScans, minSmears } = getMinCounts(cat);

    // Derive limits from regulatory framework if not explicitly supplied
    const defaultLimits = getLimits(survey.regulatoryFramework, ct);

    const [item] = await db.insert(marsameItemsTable).values({
      surveyId,
      itemName,
      itemCategory: itemCategory ?? "custom",
      material,
      areaCm2: areaCm2 ? Number(areaCm2) : undefined,
      inaccessibleFraction: inaccessibleFraction != null ? Number(inaccessibleFraction) : 0.15,
      volumetricConcern: Boolean(volumetricConcern),
      categorization: cat,
      contaminationType: ct,
      fixedLimitAvg:      fixedLimitAvg     != null ? Number(fixedLimitAvg)     : defaultLimits.fixedAvg,
      fixedLimitMax:      fixedLimitMax     != null ? Number(fixedLimitMax)     : defaultLimits.fixedMax,
      removableLimitAvg:  removableLimitAvg != null ? Number(removableLimitAvg) : defaultLimits.removableAvg,
      removableLimitMax:  removableLimitMax != null ? Number(removableLimitMax) : defaultLimits.removableMax,
      minScans,
      minSmears,
      tagId, location, notes,
    }).returning();

    // Update survey total count
    await db.update(marsameSurveysTable)
      .set({ totalItems: sql`total_items + 1`, pendingItems: sql`pending_items + 1`, updatedAt: new Date() })
      .where(eq(marsameSurveysTable.id, surveyId));

    return res.status(201).json(formatItem(item));
  } catch (err) {
    console.error("[MARSAME] POST item:", err);
    return res.status(500).json({ error: "Failed to create item" });
  }
});

router.get("/marsame/items/:id", async (req, res) => {
  try {
    const [item] = await db.select().from(marsameItemsTable)
      .where(eq(marsameItemsTable.id, Number(req.params.id)));
    if (!item) return res.status(404).json({ error: "Item not found" });
    return res.json(formatItem(item));
  } catch (err) {
    console.error("[MARSAME] GET item:", err);
    return res.status(500).json({ error: "Failed to fetch item" });
  }
});

router.patch("/marsame/items/:id", async (req, res) => {
  try {
    const allowed = ["itemName", "material", "categorization", "contaminationType",
      "fixedLimitAvg", "fixedLimitMax", "removableLimitAvg", "removableLimitMax",
      "tagId", "location", "notes", "releaseStatus"];
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    const [updated] = await db.update(marsameItemsTable)
      .set(updates as any)
      .where(eq(marsameItemsTable.id, Number(req.params.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: "Item not found" });
    return res.json(formatItem(updated));
  } catch (err) {
    console.error("[MARSAME] PATCH item:", err);
    return res.status(500).json({ error: "Failed to update item" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// MEASUREMENTS
// ═══════════════════════════════════════════════════════════════════════════

router.get("/marsame/items/:itemId/measurements", async (req, res) => {
  try {
    const measurements = await db.select().from(marsameMeasurementsTable)
      .where(eq(marsameMeasurementsTable.itemId, Number(req.params.itemId)));
    return res.json(measurements.map(formatMeasurement));
  } catch (err) {
    console.error("[MARSAME] GET measurements:", err);
    return res.status(500).json({ error: "Failed to fetch measurements" });
  }
});

router.post("/marsame/items/:itemId/measurements", async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const {
      measurementType, scanOrSmear, value, unit,
      backgroundValue, contaminationType, instrumentType,
      locationRef, measuredAt, measuredBy, notes,
    } = req.body;

    if (measurementType === undefined || value === undefined) {
      return res.status(400).json({ error: "measurementType and value are required" });
    }

    const [item] = await db.select().from(marsameItemsTable)
      .where(eq(marsameItemsTable.id, itemId)).limit(1);
    if (!item) return res.status(404).json({ error: "Item not found" });

    const [survey] = await db.select().from(marsameSurveysTable)
      .where(eq(marsameSurveysTable.id, item.surveyId)).limit(1);

    const ct = contaminationType ?? item.contaminationType ?? "beta_gamma";
    const scanSmear = scanOrSmear ?? (measurementType.includes("smear") ? "smear" : "scan");
    const netValue = backgroundValue !== undefined ? Number(value) - Number(backgroundValue) : Number(value);

    // Determine if this reading exceeds the relevant limit
    const fixedLimitMax    = item.fixedLimitMax     ?? getLimits(survey?.regulatoryFramework ?? "nrc_rg186", ct).fixedMax;
    const removableLimitMax= item.removableLimitMax  ?? getLimits(survey?.regulatoryFramework ?? "nrc_rg186", ct).removableMax;

    const exceededFixed     = scanSmear === "scan"  && netValue > fixedLimitMax;
    const exceededRemovable = scanSmear === "smear" && netValue > removableLimitMax;

    const [measurement] = await db.insert(marsameMeasurementsTable).values({
      itemId,
      surveyId: item.surveyId,
      measurementType,
      scanOrSmear: scanSmear,
      value: Number(value),
      unit: unit ?? "dpm/100cm2",
      backgroundValue: backgroundValue ? Number(backgroundValue) : null,
      netValue,
      contaminationType: ct,
      instrumentType,
      locationRef,
      exceededFixed,
      exceededRemovable,
      measuredAt: measuredAt ? new Date(measuredAt) : new Date(),
      measuredBy,
      notes,
    }).returning();

    // Update item scan/smear count
    const countUpdate: Record<string, unknown> = { updatedAt: new Date() };
    if (scanSmear === "scan")  countUpdate.actualScans  = sql`actual_scans + 1`;
    if (scanSmear === "smear") countUpdate.actualSmears = sql`actual_smears + 1`;
    await db.update(marsameItemsTable).set(countUpdate as any).where(eq(marsameItemsTable.id, itemId));

    // ── NCR auto-trigger ──────────────────────────────────────────────────
    let ncrTriggered = false;
    if ((exceededFixed || exceededRemovable) && survey && item) {
      const breachType = (exceededFixed && exceededRemovable) ? "both"
        : exceededFixed ? "fixed" : "removable";
      const limitValue = exceededFixed
        ? fixedLimitMax
        : removableLimitMax;
      const exceedanceFactor = limitValue > 0 ? netValue / limitValue : 1;
      try {
        await db.insert(marsameNcrEventsTable).values({
          projectId: survey.projectId,
          surveyId: item.surveyId,
          itemId,
          measurementId: measurement.id,
          breachType,
          measuredValue: netValue,
          limitValue,
          exceedanceFactor,
          itemName: item.itemName,
          surveyName: survey.surveyName,
          autoTriggered: true,
        });
        ncrTriggered = true;
        console.log(`[MARSAME NCR] item="${item.itemName}" breach=${breachType} value=${netValue} limit=${limitValue} ×${exceedanceFactor.toFixed(2)}`);
      } catch (ncrErr) {
        console.error("[MARSAME NCR] Failed to auto-create NCR:", ncrErr);
      }
    }

    return res.status(201).json({
      ...formatMeasurement(measurement),
      ncrTriggered,
    });
  } catch (err) {
    console.error("[MARSAME] POST measurement:", err);
    return res.status(500).json({ error: "Failed to add measurement" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// RELEASE DECISION (per item)
// Applies NUREG-1575 Supp.1 criteria: average and max for fixed + removable.
// ═══════════════════════════════════════════════════════════════════════════

router.post("/marsame/items/:itemId/release-decision", async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);

    const [item] = await db.select().from(marsameItemsTable)
      .where(eq(marsameItemsTable.id, itemId)).limit(1);
    if (!item) return res.status(404).json({ error: "Item not found" });

    const [survey] = await db.select().from(marsameSurveysTable)
      .where(eq(marsameSurveysTable.id, item.surveyId)).limit(1);

    const measurements = await db.select().from(marsameMeasurementsTable)
      .where(eq(marsameMeasurementsTable.itemId, itemId));

    const scans  = measurements.filter(m => m.scanOrSmear === "scan");
    const smears = measurements.filter(m => m.scanOrSmear === "smear");

    // Need enough data
    if (item.categorization !== "non_impacted") {
      if (scans.length < item.minScans) {
        return res.json({
          itemId,
          releaseStatus: "pending",
          passed: false,
          decisionBasis: `Insufficient direct scan readings: ${scans.length}/${item.minScans} required for ${item.categorization.replace(/_/g, " ")} per NUREG-1575 Supp.1. Cannot make release decision.`,
          recommendation: `Collect at least ${item.minScans - scans.length} more direct scan reading(s) before running the release decision.`,
          regulatoryReference: MARSAME_REGULATIONS_REFERENCE.frameworks.find(f => f.id === (survey?.regulatoryFramework ?? "nrc_rg186")),
        });
      }
    }

    // Compute statistics for fixed contamination (scans)
    const scanVals   = scans.map(m => m.netValue ?? m.value);
    const smearVals  = smears.map(m => m.netValue ?? m.value);

    const scanAvg  = scanVals.length  ? scanVals.reduce((a, b) => a + b, 0)  / scanVals.length  : 0;
    const scanMax  = scanVals.length  ? Math.max(...scanVals)  : 0;
    const smearAvg = smearVals.length ? smearVals.reduce((a, b) => a + b, 0) / smearVals.length : 0;
    const smearMax = smearVals.length ? Math.max(...smearVals) : 0;

    const fixedLimitAvg    = item.fixedLimitAvg    ?? getLimits(survey?.regulatoryFramework ?? "nrc_rg186", item.contaminationType ?? "beta_gamma").fixedAvg;
    const fixedLimitMax    = item.fixedLimitMax    ?? getLimits(survey?.regulatoryFramework ?? "nrc_rg186", item.contaminationType ?? "beta_gamma").fixedMax;
    const removableLimitAvg= item.removableLimitAvg?? getLimits(survey?.regulatoryFramework ?? "nrc_rg186", item.contaminationType ?? "beta_gamma").removableAvg;
    const removableLimitMax= item.removableLimitMax?? getLimits(survey?.regulatoryFramework ?? "nrc_rg186", item.contaminationType ?? "beta_gamma").removableMax;

    const fixedAvgFail  = scanAvg  > fixedLimitAvg;
    const fixedMaxFail  = scanMax  > fixedLimitMax;
    const removableAvgFail = smearVals.length > 0 && smearAvg > removableLimitAvg;
    const removableMaxFail = smearVals.length > 0 && smearMax > removableLimitMax;

    const anyFail  = fixedAvgFail || fixedMaxFail || removableAvgFail || removableMaxFail;
    const released = item.categorization === "non_impacted" || (!anyFail && scans.length >= item.minScans);

    const newStatus = released ? "pass" : anyFail ? "fail" : "pending";

    // Persist decision on item
    await db.update(marsameItemsTable)
      .set({ releaseStatus: newStatus, updatedAt: new Date() })
      .where(eq(marsameItemsTable.id, itemId));

    // Refresh survey counters
    const allItems = await db.select().from(marsameItemsTable)
      .where(eq(marsameItemsTable.surveyId, item.surveyId));
    const passCnt    = allItems.filter(i => i.releaseStatus === "pass").length;
    const failCnt    = allItems.filter(i => i.releaseStatus === "fail").length;
    const pendingCnt = allItems.filter(i => i.releaseStatus === "pending").length;
    await db.update(marsameSurveysTable)
      .set({ passingItems: passCnt, failingItems: failCnt, pendingItems: pendingCnt, updatedAt: new Date() })
      .where(eq(marsameSurveysTable.id, item.surveyId));

    const limits = getLimits(survey?.regulatoryFramework ?? "nrc_rg186", item.contaminationType ?? "beta_gamma");

    return res.json({
      itemId,
      itemName: item.itemName,
      releaseStatus: newStatus,
      passed: released,
      scanCount: scans.length,
      smearCount: smears.length,
      fixedContamination: {
        average: +scanAvg.toFixed(1),
        maximum: +scanMax.toFixed(1),
        limitAvg: fixedLimitAvg,
        limitMax: fixedLimitMax,
        avgPass: !fixedAvgFail,
        maxPass: !fixedMaxFail,
        fractionOfLimitAvg: fixedLimitAvg > 0 ? +(scanAvg / fixedLimitAvg).toFixed(3) : null,
      },
      removableContamination: {
        average: +smearAvg.toFixed(1),
        maximum: +smearMax.toFixed(1),
        limitAvg: removableLimitAvg,
        limitMax: removableLimitMax,
        avgPass: !removableAvgFail,
        maxPass: !removableMaxFail,
        fractionOfLimitAvg: removableLimitAvg > 0 ? +(smearAvg / removableLimitAvg).toFixed(3) : null,
        note: smearVals.length === 0 ? "No smear readings recorded — removable contamination not assessed." : undefined,
      },
      decisionBasis: released
        ? `RELEASE APPROVED — ${item.contaminationType.replace(/_/g, "/")} contamination: fixed avg ${scanAvg.toFixed(0)} dpm/100cm² (limit ${fixedLimitAvg}) · max ${scanMax.toFixed(0)} (limit ${fixedLimitMax})${smearVals.length ? ` · removable avg ${smearAvg.toFixed(0)} (limit ${removableLimitAvg}) · max ${smearMax.toFixed(0)} (limit ${removableLimitMax})` : ""}. All criteria met per ${limits.reference}.`
        : `RELEASE DENIED — ${[
            fixedAvgFail  ? `fixed avg ${scanAvg.toFixed(0)} > ${fixedLimitAvg} dpm/100cm²` : null,
            fixedMaxFail  ? `fixed max ${scanMax.toFixed(0)} > ${fixedLimitMax} dpm/100cm²` : null,
            removableAvgFail ? `removable avg ${smearAvg.toFixed(0)} > ${removableLimitAvg} dpm/100cm²` : null,
            removableMaxFail ? `removable max ${smearMax.toFixed(0)} > ${removableLimitMax} dpm/100cm²` : null,
          ].filter(Boolean).join(" · ")}. Decontamination and re-survey required.`,
      recommendation: released
        ? "Item meets release criteria. Document in MARSAME Release Survey Report per NUREG-1575 Supp.1 §8."
        : "Identify and decontaminate elevated areas. Re-survey affected surfaces and re-run release decision. If contamination is fixed/embedded (volumetric), consult HP for conditional release evaluation.",
      regulatoryReference: limits.reference,
    });
  } catch (err) {
    console.error("[MARSAME] release-decision:", err);
    return res.status(500).json({ error: "Failed to run release decision" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// NCR EVENTS
// ═══════════════════════════════════════════════════════════════════════════

router.get("/projects/:projectId/marsame/ncr-events", async (req, res) => {
  try {
    const events = await db.select().from(marsameNcrEventsTable)
      .where(eq(marsameNcrEventsTable.projectId, Number(req.params.projectId)))
      .orderBy(sql`${marsameNcrEventsTable.createdAt} DESC`);
    return res.json(events);
  } catch (err) {
    console.error("[MARSAME NCR] GET error:", err);
    return res.status(500).json({ error: "Failed to fetch MARSAME NCR events" });
  }
});

router.patch("/marsame/ncr-events/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status, acknowledgedBy, resolutionNotes } = req.body;
    const updates: Record<string, unknown> = { status };
    if (status === "acknowledged" && acknowledgedBy) {
      updates.acknowledgedBy = acknowledgedBy;
      updates.acknowledgedAt = new Date();
    }
    if ((status === "resolved" || status === "waived") && resolutionNotes) {
      updates.resolutionNotes = resolutionNotes;
      updates.resolvedAt = new Date();
    }
    const [updated] = await db.update(marsameNcrEventsTable)
      .set(updates as any)
      .where(eq(marsameNcrEventsTable.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: "NCR event not found" });
    return res.json(updated);
  } catch (err) {
    console.error("[MARSAME NCR] PATCH error:", err);
    return res.status(500).json({ error: "Failed to update NCR event" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// REGULATIONS REFERENCE
// ═══════════════════════════════════════════════════════════════════════════

const MARSAME_REGULATIONS_REFERENCE = {
  overview: {
    title: "MARSAME — Multi-Agency Radiation Survey and Assessment of Metallic and Environmentally Contaminated Sites",
    document: "NUREG-1575 Supplement 1 (EPA 402-R-20-001)",
    agencies: "EPA · NRC · DOE · DoD",
    purpose: "Provides guidance for releasing equipment, materials, and metal scrap from radiological control areas and for assessing metallic/environmental contaminated sites. Companion to MARSSIM (NUREG-1575) which covers structures and land.",
    methodology: "Equipment categorized as Non-Impacted or Impacted (Class 1/2/3). Release decisions based on direct scan (fixed contamination) and smear (removable contamination) against regulatory limit tables. Statistical sample counts per class.",
  },
  frameworks: [
    {
      id: "nrc_rg186",
      name: "NRC Regulatory Guide 1.86",
      fullName: "Termination of Operating Licenses for Nuclear Reactors — Acceptable Surface Contamination Levels",
      agency: "Nuclear Regulatory Commission (NRC)",
      description: "The historical go-to reference for equipment/material release criteria. Provides tabular surface contamination guideline values for beta-gamma, alpha, and transuranic emitters as dpm/100cm². Widely used for NRC-licensed facility equipment releases.",
      releaseLimit: "Beta-gamma: 5,000 dpm/100cm² avg / 15,000 max (fixed); 1,000/3,000 (removable). Alpha (natural series): 1,000/3,000 fixed; 200/600 removable. Transuranics: 200/600 fixed; 20/60 removable.",
      applicability: "NRC-licensed nuclear power plants, fuel cycle facilities, research reactors, medical facilities, industrial licensees releasing equipment from radiological control.",
      reference: "NRC Regulatory Guide 1.86 (1974); NUREG-1757 Vol.2 §3.4; NUREG-1575 Supp.1",
    },
    {
      id: "doe_std5400",
      name: "DOE-STD-5400.5",
      fullName: "Radiation Protection of the Public and the Environment",
      agency: "Department of Energy (DOE)",
      description: "DOE's primary standard for radiological release of materials and equipment. Provides derived concentration standards (DCS) for surfaces and soil. Equivalent numeric limits to RG 1.86 for most categories but with DOE-specific nuclide tables and methodology.",
      releaseLimit: "Same tabular structure as RG 1.86 for beta/gamma/alpha/transuranics. Site-specific DCS derivation available for non-standard nuclides. DOE Order 458.1 establishes final release authority.",
      applicability: "DOE-owned and operated nuclear facilities: Hanford, Savannah River, INEEL, Nevada Test Site, Y-12, Oak Ridge, Portsmouth, Paducah, DOE cleanup sites.",
      reference: "DOE-STD-5400.5-1993 (with 2011 Change 1); DOE Order 458.1; DOE-STD-1098-2008",
    },
    {
      id: "epa_marsame",
      name: "EPA MARSAME / NUREG-1575 Supp.1",
      fullName: "Multi-Agency Radiation Survey and Assessment of Metallic and Environmentally Contaminated Sites",
      agency: "EPA / NRC / DOE / DoD",
      description: "The authoritative multi-agency methodology for equipment and material release surveys. Extends MARSSIM principles to metallic scrap, equipment, tools, and environmentally contaminated materials. Includes survey design, sample count methodology, and documentation requirements.",
      releaseLimit: "NUREG-1575 Supp.1 adopts RG 1.86 limits as defaults. Dose-based DCGLs may be derived site-specifically using DandD v2.1 or RESRAD for scenarios where default limits are not applicable.",
      applicability: "All federal facility equipment/materials releases; NRC license termination equipment surveys; EPA Superfund sites with radiological equipment/material disposition.",
      reference: "NUREG-1575 Supp.1 (2000); EPA 402-R-20-001 (2020 update); NUREG-1757 Vol.2",
    },
    {
      id: "nrc_10cfr20",
      name: "NRC 10 CFR 20 Subpart E",
      fullName: "NRC Standards for Protection Against Radiation — Radiological Criteria for License Termination",
      agency: "Nuclear Regulatory Commission (NRC)",
      description: "Statutory framework for NRC license termination. Equipment/material release decisions must be documented as part of the decommissioning plan and final status survey report submitted to NRC for approval.",
      releaseLimit: "25 mrem/year effective dose above background (unrestricted release). Equipment/material surveys use RG 1.86 / NUREG-1575 Supp.1 criteria to demonstrate compliance.",
      applicability: "All NRC-licensed facilities seeking license termination. Equipment releases must be documented in the Final Status Survey Report.",
      reference: "10 CFR 20 Subpart E; NRC Regulatory Guide 1.179; NUREG-1700",
    },
  ],
  releaseLimits: {
    note: "All limits in dpm/100cm² above background. 'Fixed' = direct scan (total contamination). 'Removable' = smear/wipe (transferable contamination).",
    table: [
      { category: "Beta-gamma emitters",      fixedAvg: 5000,  fixedMax: 15000, removableAvg: 1000, removableMax: 3000,  examples: "C-14, H-3 (LSC only), Co-60, Cs-137, Sr-90, Fe-55, Ni-63, Tc-99, Kr-85", reference: "NRC RG 1.86 / DOE-STD-5400.5 Table II-1" },
      { category: "Alpha emitters (natural series)", fixedAvg: 1000, fixedMax: 3000, removableAvg: 200, removableMax: 600, examples: "U-nat, U-235, U-238, Th-232, Th-nat, Ra-226 and daughters", reference: "NRC RG 1.86 / DOE-STD-5400.5 Table II-1" },
      { category: "Transuranics & high-toxicity alpha", fixedAvg: 200, fixedMax: 600, removableAvg: 20, removableMax: 60, examples: "Pu-239, Pu-238, Am-241, U-233, Po-210, Ra-228, Cf-252", reference: "NRC RG 1.86 / DOE-STD-5400.5 Table II-1" },
    ],
  },
  categorization: [
    { category: "non_impacted", label: "Non-Impacted", description: "No radiological use history. Confirm with records review and HP assessment. General scan only; typically no smear required unless visual evidence present.", minScans: 0, minSmears: 0, scanFraction: 0, color: "green" },
    { category: "impacted_class1", label: "Impacted — Class 1", description: "Highest contamination potential. Was in an RCA or had confirmed/suspected contact with radioactive materials. 100% of accessible surfaces scanned. Full smear complement.", minScans: 7, minSmears: 7, scanFraction: 1.0, color: "red" },
    { category: "impacted_class2", label: "Impacted — Class 2", description: "Adjacent to or intermittently contacted RCA materials. Moderate contamination potential. Minimum 25% of accessible surfaces scanned.", minScans: 5, minSmears: 5, scanFraction: 0.25, color: "orange" },
    { category: "impacted_class3", label: "Impacted — Class 3", description: "Low potential for contamination. Judgmental scanning by HP. Minimum scan complement required.", minScans: 4, minSmears: 4, scanFraction: 0.1, color: "cyan" },
  ],
  instrumentGuidance: [
    { instrument: "Pancake GM Probe (e.g. Ludlum 44-9)", type: "beta_gamma", useCase: "Primary field scanner for beta-gamma fixed contamination on metal surfaces. MDC must be ≤50% of the applicable fixed limit before use. Scan speed ≤0.05 m/s for Class 1 items.", limitations: "Cannot detect H-3 (18.6 keV beta absorbed by probe window). Cannot distinguish isotopes. Energy-dependent efficiency — calibrate for site-specific mixture." },
    { instrument: "Large-Area Alpha Probe (ZnS)", type: "alpha", useCase: "Surface scanning for alpha emitters (U, Pu, Ra, Th, Am). Best for flat accessible surfaces. 100 cm² or 126 cm² active area. Very sensitive to dust and humidity.", limitations: "Contamination below the surface (embedded in metal, rubber) may not be detectable. Requires completely clean probe window." },
    { instrument: "Smear / Wipe Counted on GM (Proportional Counter)", type: "removable", useCase: "Wipe a 100 cm² area with standardized media. Count on gas-flow proportional counter or GM for beta-gamma. For H-3, LSC required. For alpha, alpha spectrometry or ZnS counter.", limitations: "Only measures removable contamination. Transfer efficiency varies by surface type (15–30% for smooth metal). Correction factor must be applied. H-3 is volatile — refrigerate H-3 wipes." },
    { instrument: "LSC (Liquid Scintillation Counter)", type: "beta_gamma", useCase: "Required for H-3 and C-14 isotope-specific wipe analysis. Wipe eluate added to cocktail; counted in dual-channel mode. Only valid method for H-3.", limitations: "Lab-based. 5–10 business day turnaround for external labs. Not a field instrument. Quench correction mandatory." },
    { instrument: "HPGe Spectrometer", type: "gamma", useCase: "In-situ or lab gamma spectrometry for isotope identification and quantification. Use for unknown mixed-gamma inventory, Cs-137, Co-60 confirmation on equipment.", limitations: "Lab-based for accurate quantification. In-situ requires source-geometry modeling. Not useful for pure alpha or low-energy beta." },
  ],
  volumetricGuidance: {
    concern: "Porous materials (rubber, elastomers, concrete, wood, plastics, certain paints) may absorb contamination below the surface — NUREG-1575 Supp.1 Appendix B. Surface survey alone is insufficient.",
    approach: "For volumetric concern items: (1) Perform surface survey as primary screen. (2) If surface reads near or above limits, perform destructive sampling or use surrogate material measurements. (3) Evaluate conditional release or disposal options.",
    reference: "NUREG-1575 Supp.1 Appendix B; DOE-STD-5400.5 §II.4; NUREG-1757 Vol.2 §3.6",
  },
  documentation: [
    "MARSAME Release Survey Report — required for each survey under NUREG-1575 Supp.1 §8",
    "Survey Unit / Item Summary — classification, measurements, statistical results, release decision",
    "Instrument calibration records — traceable to NIST; calibration ≤12 months old",
    "Chain-of-custody for wipe media — from collection through LSC lab analysis",
    "Surveyor qualifications — HP certification; signature on all data sheets",
    "ALARA review documentation (10 CFR 20.1101) — for all Class 1 survey activities",
    "NCR records — all limit exceedances, actions taken, and resolution",
  ],
};

router.get("/marsame/regulations", async (_req, res) => {
  return res.json(MARSAME_REGULATIONS_REFERENCE);
});

// ═══════════════════════════════════════════════════════════════════════════
// AI CHAT — MARSAME-specific knowledge base
// ═══════════════════════════════════════════════════════════════════════════

router.post("/marsame/ask", async (req, res) => {
  const { question, context } = req.body;
  if (!question) return res.status(400).json({ error: "question is required" });

  const MARSAME_KNOWLEDGE = buildMarsameKnowledge(context);

  const apiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const baseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";

  if (!apiKey) {
    return res.json({ answer: getFallbackAnswer(question), model: "fallback", cached: false });
  }

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          { role: "system", content: MARSAME_KNOWLEDGE },
          { role: "user",   content: question },
        ],
        temperature: 0.1,
        max_tokens: 1200,
      }),
    });
    if (!response.ok) throw new Error(`OpenAI ${response.status}`);
    const data: any = await response.json();
    return res.json({ answer: data.choices[0]?.message?.content ?? "No response generated.", model: "gpt-4o", cached: false });
  } catch (err: any) {
    console.error("[MARSAME ask]", err.message);
    return res.json({ answer: getFallbackAnswer(question), model: "fallback", cached: false });
  }
});

function buildMarsameKnowledge(context?: Record<string, unknown>): string {
  return `You are MarsameAdvisor — an expert in MARSAME (Multi-Agency Radiation Survey and Assessment of Metallic and Environmentally Contaminated Sites, NUREG-1575 Supplement 1) and related regulations for releasing equipment and materials from radiological control.

PRIMARY REGULATIONS:
• NUREG-1575 Supplement 1 (MARSAME) — methodology for equipment/material release surveys
• NRC Regulatory Guide 1.86 — surface contamination guideline values (the primary numeric limits table)
• DOE-STD-5400.5 — DOE derived concentration standards for surfaces and soil
• 10 CFR 20 Subpart E — NRC license termination criteria
• NUREG-1757 Vol.2 — decommissioning guidance; instrument and survey methods
• DOE Order 458.1 — DOE radiological control requirements
• ANSI N13.12 — surface contamination limits for free release

RELEASE LIMITS (dpm/100cm² above background, NRC RG 1.86):
Fixed contamination (direct scan):
  • Beta-gamma: 5,000 avg / 15,000 max
  • Alpha (natural U, Th, Ra): 1,000 avg / 3,000 max
  • Transuranics (Pu, Am, Po-210, U-233): 200 avg / 600 max

Removable contamination (smear/wipe):
  • Beta-gamma: 1,000 avg / 3,000 max
  • Alpha: 200 avg / 600 max
  • Transuranics: 20 avg / 60 max

EQUIPMENT CATEGORIZATION (NUREG-1575 Supp.1):
  • Non-Impacted: No radiological history — confirmation survey only
  • Class 1 (highest): Was in RCA or had direct contact with radioactive material — 100% scan coverage, min 7 scans + 7 smears
  • Class 2 (moderate): Adjacent/intermittent RCA contact — 25% scan coverage, min 5 each
  • Class 3 (low): Low potential — judgmental scan, min 4 each

KEY INSTRUMENT RULES:
  • H-3 (tritium) CANNOT be detected by any field scanner — LSC of wipes only (18.6 keV beta absorbed by probe window + air)
  • Alpha probes (ZnS) require clean probe window; sensitive to humidity/dust
  • Porous materials (rubber, elastomers, concrete) may have volumetric contamination — surface survey alone may be insufficient (NUREG-1575 Supp.1 App.B)
  • Scan speed ≤0.05 m/s for Class 1 items with pancake GM

CONTEXT: ${context ? JSON.stringify(context, null, 2) : "No specific project context provided."}

Answer questions precisely using these regulations. Always cite specific regulation sections (e.g., "NUREG-1575 Supp.1 §4.3", "NRC RG 1.86 Table 1") when giving numeric limits or methodology guidance. Be honest when a limit is site-specific and requires dose modeling (RESRAD or DandD) rather than a default table value.`;
}

function getFallbackAnswer(question: string): string {
  const q = question.toLowerCase();

  if (q.includes("limit") || q.includes("dpm") || q.includes("release criteria")) {
    return `MARSAME release limits per NRC Regulatory Guide 1.86 and NUREG-1575 Supplement 1:\n\nFixed contamination (direct scan, dpm/100cm²):\n• Beta-gamma: 5,000 average / 15,000 maximum\n• Alpha (natural U, Th, Ra-226): 1,000 average / 3,000 maximum\n• Transuranics (Pu, Am, U-233, Po-210): 200 average / 600 maximum\n\nRemovable contamination (smear, dpm/100cm²):\n• Beta-gamma: 1,000 average / 3,000 maximum\n• Alpha: 200 average / 600 maximum\n• Transuranics: 20 average / 60 maximum\n\nSource: NRC Regulatory Guide 1.86 Table 1; DOE-STD-5400.5 Table II-1.`;
  }
  if (q.includes("class") || q.includes("categor")) {
    return `MARSAME equipment categorization (NUREG-1575 Supp.1):\n\n• Non-Impacted — no radiological history; confirmation scan only\n• Class 1 — highest potential; was in RCA or direct contact with radioactive material → 100% scan coverage, minimum 7 scans + 7 smears\n• Class 2 — adjacent/intermittent RCA contact → 25% scan, minimum 5 each\n• Class 3 — low potential; judgmental → minimum 4 each\n\nAll classifications must be justified with historical records and HP sign-off.`;
  }
  if (q.includes("h-3") || q.includes("tritium") || q.includes("h3")) {
    return `H-3 (tritium) is a very low energy beta emitter (18.6 keV max). Its beta particles are FULLY ABSORBED by the probe window and air — NO field scanner can detect H-3. The only valid measurement method is LSC (Liquid Scintillation Counting) of wipe/smear samples (NUREG-1757 Vol.2 §3.4). H-3 release limit: 15,000 dpm/100cm² (removable; LSC-measured). H-3 is volatile — store smear media refrigerated in sealed bags to prevent volatilization losses before analysis.`;
  }
  if (q.includes("smear") || q.includes("wipe")) {
    return `Smear (wipe) surveys measure REMOVABLE contamination per NUREG-1575 Supp.1:\n\n1. Wipe a 100 cm² area with standardized media (dry cloth, cotton swab, filter paper)\n2. Apply consistent pressure; cover the full 100 cm² systematically\n3. Document wipe location on the item\n4. Count on: GM/proportional counter (beta-gamma); LSC (H-3, C-14); ZnS or alpha spec (alpha)\n5. Apply transfer efficiency correction (typical 15–30% for smooth metal; document basis)\n6. Report as net dpm/100cm² above background\n\nCompare to removable limits: beta-gamma 1,000 avg/3,000 max; alpha 200 avg/600 max; transuranics 20 avg/60 max (NRC RG 1.86).`;
  }
  if (q.includes("volumetric") || q.includes("porous") || q.includes("rubber")) {
    return `Volumetric contamination concern applies to porous materials: rubber, elastomers, concrete, wood, plastics, some paints, and any material that may have absorbed contamination below the surface (NUREG-1575 Supp.1 Appendix B).\n\nFor these items, surface survey alone is insufficient. If surface readings approach the release limit, the HP must evaluate whether contamination is present volumetrically. Options include: destructive sampling, surrogate material measurements, or conditional release with documented justification.\n\nAll heavy mobile equipment (bulldozers, excavators) with rubber tracks/hydraulic systems should be flagged for volumetric review.`;
  }
  return `MARSAME (NUREG-1575 Supplement 1) governs the release of equipment and materials from radiological control. Key references: NRC Regulatory Guide 1.86 (release limits), DOE-STD-5400.5 (DOE facilities), and NUREG-1757 Vol.2 (survey methods). For site-specific questions, the applicable limits and methodology should be confirmed with the facility's Radiation Protection staff and the cognizant regulatory authority (NRC, DOE, or Agreement State).`;
}

export default router;
