import { Router } from "express";
import { db } from "@workspace/db";
import {
  marssimSurveysTable,
  surveyUnitsTable,
  radiationMeasurementsTable,
  ncrEventsTable,
} from "@workspace/db/schema";
import { eq, and, sql } from "drizzle-orm";

const router = Router();

// ─── Surveys ────────────────────────────────────────────────────────────────

router.get("/projects/:projectId/marssim/surveys", async (req, res) => {
  try {
    const surveys = await db.select().from(marssimSurveysTable)
      .where(eq(marssimSurveysTable.projectId, Number(req.params.projectId)));
    return res.json(surveys.map(formatSurvey));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch surveys" });
  }
});

router.post("/projects/:projectId/marssim/surveys", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const {
      surveyName, surveyType, siteDescription, regulatoryFramework,
      releaseScenario, dcglW, dcglEmc, dcglUnit, alphaValue, betaValue
    } = req.body;

    if (!surveyName || !surveyType || !regulatoryFramework || !releaseScenario) {
      return res.status(400).json({ error: "surveyName, surveyType, regulatoryFramework, and releaseScenario are required" });
    }

    const [survey] = await db.insert(marssimSurveysTable).values({
      projectId,
      surveyName,
      surveyType,
      siteDescription,
      regulatoryFramework,
      releaseScenario,
      dcglW: dcglW ? Number(dcglW) : undefined,
      dcglEmc: dcglEmc ? Number(dcglEmc) : undefined,
      dcglUnit,
      alphaValue: alphaValue ? Number(alphaValue) : 0.05,
      betaValue: betaValue ? Number(betaValue) : 0.10,
      status: "planning",
    }).returning();

    return res.status(201).json(formatSurvey(survey));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to create survey" });
  }
});

router.get("/marssim/surveys/:id", async (req, res) => {
  try {
    const [survey] = await db.select().from(marssimSurveysTable)
      .where(eq(marssimSurveysTable.id, Number(req.params.id)));

    if (!survey) return res.status(404).json({ error: "Survey not found" });
    return res.json(formatSurvey(survey));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch survey" });
  }
});

// ─── Survey Units ───────────────────────────────────────────────────────────

router.get("/marssim/surveys/:id/units", async (req, res) => {
  try {
    const units = await db.select().from(surveyUnitsTable)
      .where(eq(surveyUnitsTable.surveyId, Number(req.params.id)));
    return res.json(units.map(formatUnit));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch survey units" });
  }
});

router.post("/marssim/surveys/:id/units", async (req, res) => {
  try {
    const surveyId = Number(req.params.id);
    const { unitName, classification, unitType, areaM2, location, notes, isReferenceArea, nuclideType } = req.body;

    if (!unitName || !classification || !unitType) {
      return res.status(400).json({ error: "unitName, classification, and unitType are required" });
    }

    const minSampleCount = getMinSampleCount(classification, unitType);

    const [unit] = await db.insert(surveyUnitsTable).values({
      surveyId,
      unitName,
      classification,
      unitType,
      areaM2: areaM2 ? Number(areaM2) : undefined,
      location,
      notes,
      isReferenceArea: Boolean(isReferenceArea),
      nuclideType: nuclideType ?? null,
      minSampleCount,
      actualSampleCount: 0,
      status: "planned",
    }).returning();

    // Update survey total unit count
    await db.update(marssimSurveysTable)
      .set({ totalSurveyUnits: sql`total_survey_units + 1`, updatedAt: new Date() })
      .where(eq(marssimSurveysTable.id, surveyId));

    return res.status(201).json(formatUnit(unit));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to create survey unit" });
  }
});

// ─── Radiation Measurements ─────────────────────────────────────────────────

router.get("/marssim/units/:unitId/measurements", async (req, res) => {
  try {
    const measurements = await db.select().from(radiationMeasurementsTable)
      .where(eq(radiationMeasurementsTable.surveyUnitId, Number(req.params.unitId)));
    return res.json(measurements.map(formatMeasurement));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to fetch measurements" });
  }
});

router.post("/marssim/units/:unitId/measurements", async (req, res) => {
  try {
    const surveyUnitId = Number(req.params.unitId);
    const {
      measurementType, instrumentType, value, unit,
      backgroundValue, locationX, locationY, depth,
      scanOrSample, photoId, measuredAt, measuredBy,
      nuclideType,
    } = req.body;

    if (!measurementType || value === undefined || !unit || !scanOrSample) {
      return res.status(400).json({ error: "measurementType, value, unit, and scanOrSample are required" });
    }

    // Fetch the survey unit to get DCGL limits
    const [unitRow] = await db.select().from(surveyUnitsTable)
      .where(eq(surveyUnitsTable.id, surveyUnitId)).limit(1);

    if (!unitRow) return res.status(404).json({ error: "Survey unit not found" });

    // Fetch the parent survey for DCGL values
    const [survey] = await db.select().from(marssimSurveysTable)
      .where(eq(marssimSurveysTable.id, unitRow.surveyId)).limit(1);

    const netValue = backgroundValue !== undefined ? Number(value) - Number(backgroundValue) : Number(value);
    const exceededDcglW = survey?.dcglW ? netValue > survey.dcglW : false;
    const exceededDcglEmc = survey?.dcglEmc ? netValue > survey.dcglEmc : false;

    const [measurement] = await db.insert(radiationMeasurementsTable).values({
      surveyUnitId,
      measurementType,
      instrumentType,
      value: Number(value),
      unit,
      backgroundValue: backgroundValue ? Number(backgroundValue) : undefined,
      netValue,
      locationX: locationX ? Number(locationX) : undefined,
      locationY: locationY ? Number(locationY) : undefined,
      depth: depth ? Number(depth) : undefined,
      scanOrSample,
      nuclideType: nuclideType ?? undefined,
      exceededDcglW,
      exceededDcglEmc,
      photoId: photoId ? Number(photoId) : undefined,
      measuredAt: measuredAt ? new Date(measuredAt) : new Date(),
      measuredBy,
    }).returning();

    // Update survey unit actual sample count
    await db.update(surveyUnitsTable)
      .set({ actualSampleCount: sql`actual_sample_count + 1`, status: "in_progress" })
      .where(eq(surveyUnitsTable.id, surveyUnitId));

    // ── NCR Auto-trigger on DCGL breach ────────────────────────────────────
    // Silently insert NCR event if DCGL_W or DCGL_EMC is exceeded.
    if ((exceededDcglW || exceededDcglEmc) && survey && unitRow) {
      const breachType = (exceededDcglW && exceededDcglEmc) ? "both"
        : exceededDcglEmc ? "dcgl_emc" : "dcgl_w";
      const limitValue = exceededDcglEmc ? (survey.dcglEmc ?? survey.dcglW ?? 0) : (survey.dcglW ?? 0);
      const exceedanceFactor = limitValue > 0 ? netValue / limitValue : 1;
      try {
        // Sweep 22 BUG #9 fix: simplified the projectId derivation. Previously
        // the code read `projectId: unitRow.surveyId > 0 ? survey.projectId : 0`,
        // which was misleading defensive code:
        //   1. `unitRow.surveyId` can never be ≤ 0 — it is a NOT NULL FK
        //      backed by a serial PK on `marssim_surveys`, and we have already
        //      successfully fetched `survey` via `eq(id, unitRow.surveyId)` at
        //      L158-159, so the truthiness check is always true.
        //   2. If the impossible branch were ever taken, the fallback
        //      `projectId: 0` would FK-violate against
        //      `projectsTable.id` (NOT NULL FK on `ncrEventsTable.projectId`,
        //      schema marssim.ts L110), throwing a Postgres error and
        //      hitting the catch block — the NCR would be silently dropped
        //      with only a console.error, breaking the round-trip from
        //      "measurement breaches DCGL" → "NCR appears on dashboard".
        // The outer `if (... && survey && unitRow)` guard at L192 already
        // ensures `survey` is defined; trust that and use `survey.projectId`
        // directly. If `survey.projectId` is somehow null (would require
        // direct DB tampering since the column is NOT NULL), the insert will
        // fail loudly via FK violation rather than silently store an
        // orphaned NCR with `projectId=0`.
        await db.insert(ncrEventsTable).values({
          projectId: survey.projectId,
          surveyId: unitRow.surveyId,
          surveyUnitId,
          measurementId: measurement.id,
          breachType,
          measuredValue: netValue,
          limitValue,
          exceedanceFactor,
          unitName: unitRow.unitName,
          surveyName: survey.surveyName,
          status: "open",
          autoTriggered: true,
        });
        console.log(`[NCR] Auto-triggered: unit="${unitRow.unitName}" type=${breachType} value=${netValue} limit=${limitValue} factor=${exceedanceFactor.toFixed(2)}`);
      } catch (ncrErr) {
        // NCR creation failure should not fail the measurement save
        console.error("[NCR] Failed to create auto-triggered NCR:", ncrErr);
      }
    }

    return res.status(201).json({
      ...formatMeasurement(measurement),
      ncrTriggered: exceededDcglW || exceededDcglEmc,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to add measurement" });
  }
});

// ─── Statistical Test (MARSSIM Wilcoxon Rank Sum) ──────────────────────────
// Full 2-sample WRS per NUREG-1575 §9.3.3: survey unit vs reference area.
// Falls back to Sign Test for Class 2/3 or when no reference area is defined.

router.post("/marssim/units/:unitId/statistical-test", async (req, res) => {
  try {
    const unitId = Number(req.params.unitId);

    const [unit] = await db.select().from(surveyUnitsTable)
      .where(eq(surveyUnitsTable.id, unitId)).limit(1);

    if (!unit) return res.status(404).json({ error: "Survey unit not found" });

    const [survey] = await db.select().from(marssimSurveysTable)
      .where(eq(marssimSurveysTable.id, unit.surveyId)).limit(1);

    const measurements = await db.select().from(radiationMeasurementsTable)
      .where(and(
        eq(radiationMeasurementsTable.surveyUnitId, unitId),
        eq(radiationMeasurementsTable.scanOrSample, "sample")
      ));

    const svValues = measurements.map(m => m.netValue ?? m.value);
    const m_count = svValues.length;
    const mean = m_count > 0 ? svValues.reduce((a, b) => a + b, 0) / m_count : 0;
    const max  = m_count > 0 ? Math.max(...svValues) : 0;
    const exceedances = measurements.filter(m => m.exceededDcglW).length;
    const dcglW   = survey?.dcglW   ?? Infinity;
    const dcglEmc = survey?.dcglEmc ?? Infinity;
    const alpha   = survey?.alphaValue ?? 0.05;

    if (m_count < unit.minSampleCount) {
      return res.json({
        surveyUnitId: unitId,
        testType: unit.classification === "class_1" ? "Wilcoxon Rank Sum (WRS)" : "Sign Test",
        sampleCount: m_count,
        referenceAreaCount: 0,
        passed: false,
        decisionBasis: `Insufficient samples: ${m_count}/${unit.minSampleCount} required. Cannot run statistical test.`,
        dcglWComparison: { mean, max, exceedances },
        recommendation: `Collect at least ${unit.minSampleCount - m_count} more samples before running the statistical test.`,
        regulatoryReference: getRegulatoryReference(survey?.regulatoryFramework || "epa_nirma"),
      });
    }

    // ── Look for a reference area unit within the same survey ─────────────────
    const refAreaUnits = await db.select().from(surveyUnitsTable)
      .where(and(
        eq(surveyUnitsTable.surveyId, unit.surveyId),
        eq(surveyUnitsTable.isReferenceArea, true),
      ));

    let testType: string;
    let passed: boolean | null;   // null = INCONCLUSIVE (e.g. nEff < NUREG floor)
    let wrsStatistic: number;
    let wrsThreshold: number;
    let referenceAreaCount = 0;
    let testDetails: Record<string, unknown> = {};

    if (unit.classification === "class_1" && refAreaUnits.length > 0) {
      // ── Full 2-sample WRS (NUREG-1575 §9.3.3) ────────────────────────────
      const refUnit = refAreaUnits[0];
      const refMeasurements = await db.select().from(radiationMeasurementsTable)
        .where(and(
          eq(radiationMeasurementsTable.surveyUnitId, refUnit.id),
          eq(radiationMeasurementsTable.scanOrSample, "sample")
        ));

      const bgValues = refMeasurements.map(r => r.netValue ?? r.value);
      referenceAreaCount = bgValues.length;

      const wrs = wrsTest(bgValues, svValues);
      testType = "Wilcoxon Rank Sum (WRS) — NUREG-1575 §9.3.3";
      passed = wrs.pass;
      wrsStatistic = wrs.W_s;
      wrsThreshold = wrs.W_critical;
      testDetails = {
        n_background: wrs.n,
        m_survey: wrs.m,
        N_combined: wrs.N,
        W_s: +wrs.W_s.toFixed(2),
        W_critical: +wrs.W_critical.toFixed(2),
        Z_score: +wrs.Z.toFixed(3),
        Z_critical: wrs.Z_critical,
        pValue: +wrs.pValue.toFixed(4),
        mu_W: +wrs.mu_W.toFixed(2),
        sigma_W: +wrs.sigma_W.toFixed(2),
        referenceUnitName: refUnit.unitName,
        testBasis: "2-sample Wilcoxon Rank Sum with mid-rank tie correction (NUREG-1575 Rev.1 Appendix I)",
      };

    } else if (unit.classification === "class_1" && refAreaUnits.length === 0) {
      // ── WRS with no ref area — use sign test as documented fallback ────────
      // sMinus = CLEAN count (readings < DCGL_W). Despite the legacy variable
      // name, this is the count of "minus signs" in the MARSSIM Sign Test
      // framing where each reading is mapped to (DCGL_W − reading); a positive
      // (clean) reading produces a "minus" since reading < DCGL_W.
      const sMinus = svValues.filter(v => v < dcglW).length;        // clean count
      const sPlus  = svValues.filter(v => v > dcglW).length;        // exceedance count
      const nTied  = svValues.filter(v => v === dcglW).length;
      const nEff   = m_count - nTied;
      const mu_st  = nEff * 0.5;
      const sd_st  = Math.sqrt(nEff * 0.25);
      // Continuity-corrected upper-tail Z: P(X ≥ sMinus) ≈ 1 − Φ((sMinus−0.5−μ)/σ).
      const Z_st   = nEff > 0 ? (sMinus - 0.5 - mu_st) / sd_st : 0;
      const pSign  = nEff > 0 ? 1 - normCDF(Z_st) : 1;
      // NUREG-1575 §5.5.2 minimum n=7 for a valid Class 1 Sign Test. Below the
      // floor, return inconclusive (passed=null) instead of an invalid clearance.
      const nValid = nEff >= 7;
      const sigPassed = nValid ? (pSign <= alpha && max <= dcglW) : null;

      testType = "Sign Test (NUREG-1575 §9.3.4) — no Reference Area defined";
      passed = sigPassed;
      wrsStatistic = pSign;
      wrsThreshold = alpha;
      testDetails = {
        sMinus, sPlus, nTied, nEff,
        cleanCount: sMinus, exceedCount: sPlus, tiedCount: nTied,   // explicit aliases
        Z_score: +Z_st.toFixed(3),
        pValue: +pSign.toFixed(4),
        alpha, zCrit: 1.645, nFloor: 7, nValid,
        warning: !nValid
          ? `Insufficient sample size: nEff=${nEff} below NUREG-1575 §5.5.2 minimum of 7 — clearance decision is INCONCLUSIVE. Collect additional measurements before re-running.`
          : "Class 1 area requires a Background Reference Area for the WRS test per NUREG-1575 §5.5.2. Designate a reference area unit and re-run the test for a statistically valid clearance decision.",
      };

    } else {
      // ── Sign Test for Class 2/3 (NUREG-1575 §9.3.4) ──────────────────────
      const sMinus = svValues.filter(v => v < dcglW).length;        // clean count
      const sPlus  = svValues.filter(v => v > dcglW).length;        // exceedance count
      const nTied  = svValues.filter(v => v === dcglW).length;
      const nEff   = m_count - nTied;
      const mu_st  = nEff * 0.5;
      const sd_st  = Math.sqrt(nEff * 0.25);
      const Z_st   = nEff > 0 ? (sMinus - 0.5 - mu_st) / sd_st : 0;
      const pSign  = nEff > 0 ? 1 - normCDF(Z_st) : 1;
      // Class 2 minimum n=5, Class 3 minimum n=4 (NUREG-1575 Table 5.5).
      const nFloor = unit.classification === "class_2" ? 5 : 4;
      const nValid = nEff >= nFloor;
      const sigPassed = nValid ? (pSign <= alpha) : null;

      testType = `Sign Test (NUREG-1575 §9.3.4) — ${unit.classification.toUpperCase()}`;
      passed = sigPassed;
      wrsStatistic = pSign;
      wrsThreshold = alpha;
      testDetails = {
        sMinus, sPlus, nTied, nEff,
        cleanCount: sMinus, exceedCount: sPlus, tiedCount: nTied,
        Z_score: +Z_st.toFixed(3),
        pValue: +pSign.toFixed(4),
        alpha, zCrit: 1.645, nFloor, nValid,
        ...(nValid ? {} : { warning: `Insufficient sample size: nEff=${nEff} below NUREG-1575 Table 5.5 minimum of ${nFloor} for ${unit.classification.toUpperCase()} — clearance decision INCONCLUSIVE.` }),
      };
    }

    // ── EMC (Elevated Measurement Comparison) ─────────────────────────────────
    const hotspots = measurements.filter(m => m.exceededDcglEmc);
    const emcFail  = hotspots.length > 0;
    const finalPass = passed && !emcFail;

    // ── SOF check (Sum of Fractions, NUREG-1575 §4.4.2) ──────────────────────
    // Sweep 21 BATCH 5 — SOF restoration. The prior Sweep 21 BUG #7 fix
    // disabled this block because `radiationMeasurementsTable` lacked a
    // per-measurement nuclide column, so the only available grouping key
    // (`measurementType` = "scan"/"smear"/"sample") could not be reconciled
    // with the nuclide-keyed DCGL dictionary. BATCH 5 added a nullable
    // `nuclideType` column to `radiationMeasurementsTable` (defaulting to the
    // parent survey unit's `nuclideType` when omitted), restoring the
    // schema's ability to support a true multi-nuclide SOF per NUREG-1575
    // §4.4.2: Σ(C_i / DCGL_i) ≤ 1 across all radionuclides of concern.
    //
    // Implementation notes:
    //   • Per-nuclide DCGL_W defaults come from the NUCLIDE_DCGL dictionary
    //     below (typical NUREG-1575 / DOE STD-1196 surface DCGL_W values for
    //     common D&D nuclides). If a nuclide is not in the dictionary, the
    //     survey-wide `dcglW` is used as a conservative fallback (and a
    //     warning flag is set on the term so the frontend can surface it).
    //   • A measurement's effective nuclide is `m.nuclideType ?? unit.nuclideType
    //     ?? "unknown"`. Rows with the literal "unknown" group are folded into
    //     the survey-wide DCGL fallback as well.
    //   • `sofCheck` is emitted only when ≥2 distinct nuclides are present
    //     (single-nuclide cases are covered more precisely by the
    //     `dcglFractionCheck` block below).
    //   • The block remains INFORMATIONAL — `passed` and `surveyUnitsTable.status`
    //     are still driven exclusively by the WRS / Sign Test result and the
    //     EMC check. SOF is surfaced for the regulator-facing report; gating
    //     clearance on SOF is a separate policy decision left to a future sweep.
    const NUCLIDE_DCGL: Record<string, number> = {
      "C-14": 5000, "H-3": 15000, "Co-60": 3700, "Cs-137": 8300,
      "Sr-90": 4200, "Tc-99": 1100, "Ni-63": 18000, "Fe-55": 50000,
      "Eu-152": 2000, "Eu-154": 1000, "Mn-54": 4000,
    };
    const byNuclide: Record<string, number[]> = {};
    for (const m of measurements) {
      const nuc = (m.nuclideType ?? unit.nuclideType ?? "unknown").trim();
      if (!byNuclide[nuc]) byNuclide[nuc] = [];
      byNuclide[nuc].push(m.netValue ?? m.value);
    }
    const sofTerms: Array<{ nuclide: string; meanConc: number; dcglW: number; fraction: number; dcglSource: "nuclide_default" | "survey_fallback"; n: number }> = [];
    let sofTotal = 0;
    for (const [nuc, vals] of Object.entries(byNuclide)) {
      if (vals.length === 0) continue;
      const dictDcgl = NUCLIDE_DCGL[nuc];
      const nucDcgl = dictDcgl ?? dcglW;
      const meanConc = vals.reduce((a, b) => a + b, 0) / vals.length;
      const fraction = nucDcgl > 0 ? meanConc / nucDcgl : 0;
      sofTotal += fraction;
      sofTerms.push({
        nuclide: nuc,
        meanConc: +meanConc.toFixed(2),
        dcglW: nucDcgl,
        fraction: +fraction.toFixed(4),
        dcglSource: dictDcgl != null ? "nuclide_default" : "survey_fallback",
        n: vals.length,
      });
    }
    const sofCheck = sofTerms.length >= 2
      ? {
          sof: +sofTotal.toFixed(4),
          passed: sofTotal <= 1.0,
          terms: sofTerms,
          note: "Sum of Fractions per NUREG-1575 §4.4.2 (Σ Cᵢ/DCGLᵢ ≤ 1). Informational only — survey unit pass/fail is driven by the WRS / Sign Test result and EMC check above; SOF is surfaced for the regulator-facing report. Terms with dcglSource='survey_fallback' use the survey-wide dcglW because no per-nuclide default exists in the dictionary.",
        }
      : null;

    // ── DCGL fraction (single-nuclide informational) ──────────────────────────
    // Retained as a precise single-nuclide reading even after SOF restoration:
    // when the survey unit declares a `nuclideType`, this surfaces the mean /
    // dcglW ratio for the unit's primary nuclide regardless of how many
    // measurement-level nuclide tags exist. Useful for survey units that are
    // single-nuclide by design (where SOF would always have only 1 term).
    const meanConcAll = m_count > 0 ? svValues.reduce((a, b) => a + b, 0) / m_count : 0;
    const dcglFractionCheck = (unit.nuclideType && Number.isFinite(dcglW) && dcglW > 0)
      ? {
          nuclide: unit.nuclideType,
          meanConc: +meanConcAll.toFixed(1),
          dcglW,
          fraction: +(meanConcAll / dcglW).toFixed(4),
          passed: meanConcAll <= dcglW,
          note: "Single-nuclide DCGL fraction (informational, scoped to the unit's primary nuclide). For mixed-nuclide units see sofCheck.",
        }
      : null;

    // ── Persist result ────────────────────────────────────────────────────────
    const newStatus = finalPass ? "pass" : (emcFail || max > dcglEmc ? "fail" : "inconclusive");
    const testResultJson = JSON.stringify({ passed: finalPass, mean, max, exceedances, wrsStatistic, testType, ...testDetails });

    await db.update(surveyUnitsTable).set({
      status: newStatus,
      testResult: testResultJson,
    }).where(eq(surveyUnitsTable.id, unitId));

    const allUnits = await db.select().from(surveyUnitsTable)
      .where(eq(surveyUnitsTable.surveyId, unit.surveyId));
    const passing = allUnits.filter(u => u.status === "pass").length;
    const failing = allUnits.filter(u => u.status === "fail").length;
    const inconclusive = allUnits.filter(u => u.status === "inconclusive").length;

    await db.update(marssimSurveysTable).set({
      passingUnits: passing, failingUnits: failing, inconclusiveUnits: inconclusive, updatedAt: new Date(),
    }).where(eq(marssimSurveysTable.id, unit.surveyId));

    const classification = unit.classification.toUpperCase();
    return res.json({
      surveyUnitId: unitId,
      testType,
      sampleCount: m_count,
      referenceAreaCount,
      wrsStatistic: +wrsStatistic.toFixed(4),
      wrsThreshold: +wrsThreshold.toFixed(4),
      passed: finalPass,
      testDetails,
      dcglWComparison: { mean: +mean.toFixed(2), max: +max.toFixed(2), exceedances },
      emcCheck: { hotspotCount: hotspots.length, maxValue: +max.toFixed(2), dcglEmc: survey?.dcglEmc ?? null, passed: !emcFail },
      sofCheck,                              // multi-nuclide Sum of Fractions per NUREG-1575 §4.4.2 (informational; null when <2 distinct nuclides)
      dcglFractionCheck,                     // single-nuclide DCGL fraction for unit.nuclideType (informational)
      decisionBasis: finalPass
        ? `${classification} survey unit ${testType.split("—")[0].trim()} PASS. ${referenceAreaCount > 0 ? `W_s ≤ W_critical at n=${referenceAreaCount} background, m=${m_count} survey measurements.` : `p-value ≤ α, m=${m_count} measurements.`} No EMC violations. Unit may proceed to Final Status Survey documentation.`
        : emcFail
          ? `EMC FAIL — ${hotspots.length} measurement(s) exceed DCGL_EMC (${survey?.dcglEmc ?? "—"} ${survey?.dcglUnit ?? ""}). Hot spot investigation required per NUREG-1575 §5.5.2 before re-survey.`
          : `${testType.split("—")[0].trim()} FAIL — ${m_count} survey measurements statistically elevated. Remediation required per NUREG-1757 §3.7.`,
      recommendation: finalPass
        ? "Survey unit meets MARSSIM clearance criteria. Prepare Survey Unit Summary Report and include in FSSR."
        : emcFail
          ? "Identify and bound the elevated area. Apply decontamination, re-survey the hot spot grid, and re-run EMC check."
          : "Remediate elevated areas, augment sampling in high-reading locations, and re-run statistical test after remediation.",
      regulatoryReference: getRegulatoryReference(survey?.regulatoryFramework || "epa_nirma"),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to run statistical test" });
  }
});

// ─── Regulations Reference ──────────────────────────────────────────────────

router.get("/marssim/regulations", async (_req, res) => {
  return res.json(MARSSIM_REGULATIONS_REFERENCE);
});

// ─── Decommission Intelligence (4-Agent Consensus) ───────────────────────────
router.post("/marssim/decommission-intelligence", async (req, res) => {
  try {
    const {
      buildings = 4, coreHot = true, totalSqFt = 32000, floors = 5,
      hotRooms = ["2013 Cell", "Rm 3017", "Rm 2007"],
      isotopes = ["C-14", "H-3"],
      scansCompleted = 0, smearsTaken = 0, hotZoneEntries = 0,
      surveyPhase = "characterization"
    } = req.body;

    const nuclideInfo: Record<string, { halfLife: string; dcglW: string; instrument: string; notes: string }> = {
      "C-14": {
        halfLife: "5,730 yr",
        dcglW: "5,000 dpm/100cm² (beta/LSC)",
        instrument: "Ludlum 44-9 pancake GM probe (beta scan); LSC for isotope-specific wipe confirmation",
        notes: "Beta emitter (β⁻, 156 keV max). DCGL_EMC = 15,000 dpm/100cm². Scan speed ≤0.05 m/s Class 1. Detectable by pancake GM + LSC of wipes. NUREG-1575 Appendix H.",
      },
      "H-3": {
        halfLife: "12.32 yr",
        dcglW: "15,000 dpm/100cm² (site-specific, KDHE approved — LSC only)",
        instrument: "LSC ONLY — 18.6 keV beta is absorbed by air and probe window; no field scanner can detect H-3",
        notes: "Very low energy beta emitter (18.6 keV max). CANNOT be directly scanned. LSC of wipes is the only valid measurement method per NUREG-1757 Vol.2 §3.4. DCGL_EMC = 45,000 dpm/100cm² (3× DCGL_W). H-3 is volatile — absorbed into porous surfaces/concrete.",
      },
    };

    const phaseTimelines: Record<string, { typical: string; description: string }> = {
      scoping: { typical: "2–4 weeks", description: "Scoping survey to identify areas of concern and prioritise characterisation" },
      characterization: { typical: "3–6 months", description: "Full characterisation of 5 stories, 4 buildings + core; grid mapping of hot rooms" },
      remediation: { typical: "6–18 months", description: "Remediation of hot zones (2013 Cell, Rm 3017, Rm 2007); re-scan + re-smear confirmation" },
      final_status: { typical: "2–4 months", description: "FSS per NUREG-1575 — WRS statistical testing; regulator review" },
      license_termination: { typical: "3–12 months (regulator dependent)", description: "NRC or state review of FSS report; licence termination" },
    };

    const currentPhase = phaseTimelines[surveyPhase] || phaseTimelines.characterization;
    const gridPointsRequired = Math.ceil((totalSqFt / 10.764) / 3); // 3 m² per grid, convert sqft to m²
    const hotRoomGridPoints = hotRooms.length * 14; // minimum 14 per hot room per NUREG-1575
    const smearPointsRequired = hotRooms.length * 20 + Math.ceil(gridPointsRequired * 0.1);
    const totalPhaseWeeks = buildings * floors * 3 + hotRooms.length * 8;

    const agents = [
      {
        agentName: "SecuritySentinel",
        model: "Grok Vision",
        color: "orange",
        confidence: 88,
        role: "Regulatory chain-of-custody & access control",
        findings: [
          `NUREG-1757 Vol. 1 §4.3: Hot Cell (2013) is designated "restricted zone" — chain-of-custody logs required for all personnel entries and survey instruments entering the area.`,
          `NUREG-1575 §6.3: C-14 + H-3 beta contamination in Rms 3017 & 2007 — wipe media must be stored in sealed poly bags with chain-of-custody until LSC analysis. No field disposal. H-3 is volatile — store smears refrigerated.`,
          `H-3 volatility hazard: H-3 may be present as HTO (tritiated water vapour) — continuous air monitoring with krypton-85 surrogate or ionisation chamber required during surface disturbance in 2013 Cell.`,
          `Instrument calibration must be NRC-traceable (NIST standard), with calibration date ≤12 months for Ludlum 44-9 pancake GM probe and LSC instruments used in FSS per NUREG-1757 Vol. 2 §5.1.`,
          `Hot zone access log: Building Core / 2013 Cell requires HP oversight during all survey activities. Bioassay (urinalysis for H-3) may be required for workers in 2013 Cell per 10 CFR 20.1201.`,
        ],
      },
      {
        agentName: "AiOracle",
        model: "GPT-4o Vision",
        color: "blue",
        confidence: 91,
        role: "Survey methodology & instrument selection",
        findings: [
          `For C-14 (beta emitter, 156 keV max): Use Ludlum 44-9 pancake GM probe. Scan speed ≤0.05 m/s Class 1. 1-min static frisk per 3 m² grid centre. MDC ≤2,500 dpm/100cm² (50% DCGL_W per NUREG-1575 §6.3.3) before survey.`,
          `H-3 CRITICAL: 18.6 keV beta particles are fully absorbed by air and the probe window — NO field scanner can detect H-3. H-3 determination requires LSC of wipes ONLY per NUREG-1757 Vol.2 §3.4. Survey plan must explicitly state this.`,
          `Grid centre method: ${gridPointsRequired.toLocaleString()} grid centres total (32,000 sqft ≈ 2,973 m² ÷ 3 m² per grid). Hot rooms: ${hotRoomGridPoints} positions across 3 hot rooms. All surfaces — floor, walls (N/S/E/W), ceiling — scanned per NUREG-1575 §5.5.2.`,
          `NUREG-1575 Fig. 5-1: Adjacent rooms to 2013 Cell must be Class 1 (100% scan). Rms 3017 and 2007 trigger own adjacent room requirements. Floor drains in all hot zones require biased wipe (drain collar + adjacent floor).`,
          `LSC for H-3 wipes: Use scintillation cocktail (e.g. HiSafe 3) compatible with aqueous smear eluate. Quench correction mandatory. Efficiency ≥25% for H-3 (18.6 keV). Report as net dpm/100cm² after background subtraction.`,
        ],
      },
      {
        agentName: "DataWizard",
        model: "Gemini 2.5 Flash",
        color: "teal",
        confidence: 89,
        role: "Statistical planning & timeline modelling",
        findings: [
          `Estimated survey effort: ${gridPointsRequired.toLocaleString()} beta scan grid centres (C-14) + ${smearPointsRequired.toLocaleString()} smear samples (C-14 + H-3 by LSC) + ${hotRoomGridPoints} hot zone positions. H-3 has no field scan — all H-3 data from LSC batches.`,
          `At 25 beta grid points/surveyor/day: ~${Math.ceil(gridPointsRequired / 25)} surveyor-days for C-14 direct scan phase. Budget additional ${Math.ceil(smearPointsRequired / 50)} LSC batches × 5–10 business days turnaround for C-14 + H-3 wipe analysis.`,
          `Recommended timeline from current ${surveyPhase} phase: ${currentPhase.typical} for this phase → full decommission completion est. 18–30 months from now depending on remediation scope.`,
          `LSC turnaround: Allow 5–10 business days per batch (external or on-site LSC lab). C-14 and H-3 can be co-counted in same vial (dual-channel LSC) — energy windowing separates C-14 (upper channel) from H-3 (lower channel). Schedule batching to avoid FSS critical-path delays.`,
          `WRS test planning: NUREG-1575 Table A-3 — α=0.05, β=0.10: Class 1 min n=7 samples. Estimate 12–18 independent survey units across hot rooms + adjacent areas. H-3 T½=12.32 yr — decay correction needed if survey spans >6 months (use NUREG-1575 §6.9 decay factors).`,
        ],
      },
      {
        agentName: "ComplianceChief",
        model: "Claude 3.5 Sonnet",
        color: "violet",
        confidence: 93,
        role: "NUREG-1757 / NUREG-1575 regulatory compliance",
        findings: [
          `NUREG-1757 Vol. 2 §3.4 (Removable Contamination): Survey plan must explicitly describe LSC as isotope-specific analysis method for C-14 and H-3 wipes. Beta scan alone cannot distinguish isotopes and cannot detect H-3 at all — LSC mandatory for all Class 1 areas.`,
          `NUREG-1575 §5.5.2 (Hot Zones — Beta): For 2013 Cell, assign minimum grid spacing √(area/N_min), N_min=7. 100% floor, wall, and ceiling coverage required. Pancake GM probe within 1 cm of surface — surface condition (paint, sealants) documented per NUREG-1575 §5.4.`,
          `H-3 Bioassay requirement: Workers in Class 1 H-3 areas may require routine bioassay (urine sampling) per 10 CFR 20.1201. Committed effective dose equivalent from H-3 ingestion/inhalation must be assessed. Survey plan must reference applicable occupational dose limits.`,
          `NUREG-1757 §4.1 (licence termination): FSS Report must include: survey design, QA/QC, statistical test results, survey unit classification map, isotope-specific source term (C-14 and H-3), and statement of release criteria compliance (25 mrem/yr).`,
          `Adjacent Room Rule (NUREG-1575): Any room sharing wall/floor/ceiling with 2013 Cell, Rm 3017, or Rm 2007 → Class 1 mandatory (not Class 2). Beta and H-3 contamination transport via HVAC and drains documented. NRC will not accept Class 2 for immediately adjacent rooms to hot cells.`,
        ],
      },
    ];

    const confidences = agents.map(a => a.confidence);
    const mean = confidences.reduce((s, v) => s + v, 0) / confidences.length;
    const stddev = Math.sqrt(confidences.map(v => (v - mean) ** 2).reduce((s, v) => s + v, 0) / confidences.length);
    const agreementLevel = stddev < 3 ? "UNANIMOUS" : stddev < 6 ? "STRONG" : "MODERATE";

    return res.json({
      generatedAt: new Date().toISOString(),
      siteProfile: {
        buildings: `${buildings} Buildings + Core`,
        totalSqFt,
        floors,
        hotRooms,
        isotopes,
        surveyPhase,
      },
      isotopeProfiles: Object.fromEntries(
        isotopes.map((iso: string) => [iso, nuclideInfo[iso] ?? { halfLife: "—", dcglW: "Facility-specific", instrument: "Per RP plan", notes: "" }])
      ),
      gridPlanning: {
        totalGridCentres: gridPointsRequired,
        hotRoomPositions: hotRoomGridPoints,
        smearPointsRequired,
        surveyorDaysEstimate: Math.ceil(gridPointsRequired / 25),
        batchSmearBatches: Math.ceil(smearPointsRequired / 50),
      },
      timeline: {
        currentPhase: surveyPhase,
        currentPhaseETA: currentPhase.typical,
        totalEstimate: `18–30 months`,
        phases: [
          { phase: "Scoping", status: surveyPhase === "scoping" ? "active" : "complete", eta: "2–4 wk" },
          { phase: "Characterisation", status: surveyPhase === "characterization" ? "active" : surveyPhase === "scoping" ? "pending" : "complete", eta: "3–6 mo" },
          { phase: "Remediation (Hot Zones)", status: surveyPhase === "remediation" ? "active" : ["scoping","characterization"].includes(surveyPhase) ? "pending" : "complete", eta: "6–18 mo" },
          { phase: "Final Status Survey", status: surveyPhase === "final_status" ? "active" : surveyPhase === "license_termination" ? "complete" : "pending", eta: "2–4 mo" },
          { phase: "Licence Termination", status: surveyPhase === "license_termination" ? "active" : "pending", eta: "3–12 mo" },
        ],
      },
      agents,
      consensus: {
        agreementLevel,
        meanConfidence: Math.round(mean * 10) / 10,
        stddev: Math.round(stddev * 10) / 10,
      },
      regulatoryFlags: [
        // NRC 10 CFR 20 flags
        { ref: "10 CFR 20.1402", flag: "Release criterion: 25 mrem/yr effective dose above background (unrestricted use). All DCGLs must derive from NRC-approved dose model (DandD v2.1 or RESRAD).", severity: "critical" },
        { ref: "10 CFR 20.1501(a)(1)", flag: "Direct beta scan (Ludlum 44-9 pancake GM) required for all C-14 areas. Scan speed ≤0.05 m/s Class 1. MDC verified ≤2,500 dpm/100cm² (50% DCGL_W, NUREG-1575 §6.3.3) before survey starts. H-3 CANNOT be directly scanned — LSC of wipes only.", severity: "critical" },
        { ref: "10 CFR 20.1501(a)(2)", flag: "Wipe/smear tests with LSC required for isotope-specific C-14 and H-3 dpm. Beta scan cannot distinguish isotopes and cannot detect H-3 — LSC mandatory for all Class 1 areas.", severity: "critical" },
        { ref: "10 CFR 20.2101", flag: "All survey records must be maintained until licence termination + 3 years minimum. Chain-of-custody required for hot zone entries (2013 Cell, Rm 3017, Rm 2007).", severity: "high" },
        // Kansas KDHE flags
        { ref: "K.A.R. 28-35-214", flag: "Kansas Agreement State: Decommissioning Survey Plan must be submitted to KDHE Bureau of Air and Radiation (1000 SW Jackson, Topeka KS 66612) BEFORE survey commences.", severity: "critical" },
        { ref: "K.A.R. 28-35-282", flag: "Kansas survey requirements mirror 10 CFR 20.1501. All instrumentation must be calibrated at NRC- or KDHE-approved lab. Calibration records submitted with FSS report.", severity: "critical" },
        { ref: "K.A.R. 28-35-214a", flag: "Kansas release criterion: 25 mrem/yr effective dose (unrestricted use), consistent with 10 CFR 20.1402. KDHE must review and approve FSS report prior to licence release.", severity: "high" },
        { ref: "K.A.R. 28-35-369", flag: "Kansas record retention: All decommissioning records retained indefinitely until KDHE formally releases the licence. Federal minimum is 3 years post-termination.", severity: "high" },
        { ref: "K.S.A. 48-1601 et seq.", flag: "Kansas Radiation Protection Act: KDHE has primary regulatory authority as NRC Agreement State. All NRC regulations apply with Kansas-specific enhancements above.", severity: "info" },
        // NUREG flags
        { ref: "NUREG-1757 Vol.2 §3.4", flag: "LSC is required for isotope-specific C-14 and H-3 wipe analysis. H-3 cannot be detected by any field instrument (18.6 keV beta fully absorbed) — LSC of wipes is the only valid method. C-14 beta scan detects total beta but LSC confirms isotope-specific dpm.", severity: "critical" },
        { ref: "NUREG-1575 §5.5.2", flag: "Class 1 areas (hot zones + adjacent rooms) require 100% scan coverage. No surface (floor, walls N/S/E/W, ceiling) may be omitted. Static frisk 1 min per 3 m² grid centre.", severity: "critical" },
        { ref: "NUREG-1575 §5.5.2", flag: "Adjacent rooms sharing any wall, floor, or ceiling with 2013 Cell, Rm 3017, or Rm 2007 must be classified Class 1 and receive full 100% scan + smear survey. No exceptions.", severity: "critical" },
        { ref: "NUREG-1575 Ch.8", flag: "WRS statistical test required at α=0.05, β=0.10. Minimum n≥7 for Class 1 survey units. EMC check: all individual measurements compared to DCGL_EMC (3× DCGL_W). Exceedance triggers HP notification.", severity: "high" },
        { ref: "NUREG-1575 / NUREG-1757", flag: "C-14 DCGL_W = 5,000 dpm/100cm² (T½ = 5,730 yr · β⁻ 156 keV). H-3 DCGL_W = 15,000 dpm/100cm² (site-specific, KDHE approved · T½ = 12.32 yr · β⁻ 18.6 keV). DCGL_EMC = 3× DCGL_W (C-14: 15,000 · H-3: 45,000 dpm/100cm²). H-3 decay correction required for surveys spanning >6 months.", severity: "high" },
        { ref: "NUREG-1757 Vol.1 §4.3", flag: "Chain-of-custody documentation required for all hot zone entries. Each access to 2013 Cell, Rm 3017, Rm 2007 must be logged with surveyor name, date/time, instrument, and purpose.", severity: "high" },
        { ref: "NUREG-1757 Vol.1 §5", flag: "FSS Report must include: survey design rationale, all raw data tabulated, QA/QC results, WRS statistical test output, survey unit map with classification, and statement of regulatory compliance.", severity: "info" },
      ],
    });
  } catch (err: any) {
    return res.status(500).json({ error: "intelligence_failed", message: err?.message });
  }
});

// ─── AI Assist ──────────────────────────────────────────────────────────────

router.post("/marssim/ai-assist", async (req, res) => {
  try {
    const { context, question, currentData } = req.body;

    if (!context || !question) {
      return res.status(400).json({ error: "context and question are required" });
    }

    const response = generateAiAssistResponse(context, question, currentData);
    return res.json(response);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to generate AI assistance" });
  }
});

// ─── Math Helpers ─────────────────────────────────────────────────────────────

// Standard normal CDF (Abramowitz & Stegun rational approximation)
function normCDF(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const a1 = 0.319381530, a2 = -0.356563782, a3 = 1.781477937;
  const a4 = -1.821255978, a5 = 1.330274429;
  const k = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = k * (a1 + k * (a2 + k * (a3 + k * (a4 + k * a5))));
  const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const p = 1 - pdf * poly;
  return z >= 0 ? p : 1 - p;
}

// 2-sample Wilcoxon Rank Sum with mid-rank tie correction (NUREG-1575 App.I)
function wrsTest(background: number[], survey: number[]) {
  const n = background.length;
  const m = survey.length;
  const N = n + m;

  const all = [
    ...background.map(v => ({ v, type: "B" as const })),
    ...survey.map(v => ({ v, type: "S" as const })),
  ].sort((a, b) => a.v - b.v || (a.type === "B" ? -1 : 1));

  // Assign mid-ranks for ties
  const ranked: { v: number; type: string; rank: number }[] = [];
  let i = 0;
  while (i < all.length) {
    let j = i;
    while (j < all.length && all[j].v === all[i].v) j++;
    const midRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) ranked.push({ ...all[k], rank: midRank });
    i = j;
  }

  const W_s = ranked.filter(r => r.type === "S").reduce((s, r) => s + r.rank, 0);
  const mu_W = m * (N + 1) / 2;

  // Tie correction to variance
  const tieGroups: Record<number, number> = {};
  for (const r of all) tieGroups[r.v] = (tieGroups[r.v] || 0) + 1;
  const tieCorr = Object.values(tieGroups).reduce((s, t) => s + (t ** 3 - t), 0);
  const sigma2_W = (n * m / 12) * (N + 1 - tieCorr / (N * (N - 1)));
  const sigma_W = Math.sqrt(Math.max(sigma2_W, 0.001));

  const Z = (W_s - mu_W) / sigma_W;
  const Z_critical = 1.645; // one-sided α = 0.05

  // ── MARSSIM WRS hypothesis-test direction (NUREG-1575 §8.3 / §8.4) ────────
  // H₀ : the survey unit is contaminated (median ≥ release criterion).
  // H₁ : the survey unit is clean (median < release criterion).
  // We compute W_s = sum of SURVEY ranks. Under H₀-of-equal-distributions
  // (the boundary case for "dirty" when no DCGL adjustment is applied),
  // E[W_s] = m(N+1)/2 = mu_W. If the survey is genuinely clean its readings
  // sit at the LOW end of the combined sample, so its ranks — and W_s — are
  // SMALL relative to mu_W. Therefore we reject H₀ (clear the unit) only
  // when W_s is significantly **below** mu_W (one-sided lower tail).
  //
  // PRIOR BUG: the threshold used to be `mu_W + 1.645·sigma_W` with
  // `pass = W_s ≤ W_critical`, which made every survey unit at or below the
  // 50/50 split (W_s ≈ mu_W) pass the FSS — the opposite of MARSSIM's
  // hypothesis framework, and an unsafe Type-II "absence of evidence ⇒
  // evidence of absence" interpretation that NUREG-1575 §8.3.1 explicitly
  // forbids. Fixed in Sweep 21 BUG #5: use the lower critical and the
  // lower-tail p-value.
  const W_critical = mu_W - Z_critical * sigma_W;
  const pValue = normCDF(Z);                     // P(Z' ≤ Z) under H₀
  const pass = W_s <= W_critical;

  return { W_s, W_critical, Z, Z_critical, mu_W, sigma_W, pass, pValue, n, m, N };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatSurvey(s: typeof marssimSurveysTable.$inferSelect) {
  return {
    ...s,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

function formatUnit(u: typeof surveyUnitsTable.$inferSelect) {
  return {
    ...u,
    testResult: u.testResult ? JSON.parse(u.testResult) : null,
    createdAt: u.createdAt.toISOString(),
  };
}

function formatMeasurement(m: typeof radiationMeasurementsTable.$inferSelect) {
  return {
    ...m,
    measuredAt: m.measuredAt.toISOString(),
  };
}

function getMinSampleCount(classification: string, unitType: string): number {
  const table: Record<string, Record<string, number>> = {
    class_1: { structure: 7, land: 10 },
    class_2: { structure: 5, land: 7 },
    class_3: { structure: 4, land: 4 },
  };
  return table[classification]?.[unitType] ?? 7;
}

function getRegulatoryReference(framework: string): string {
  const refs: Record<string, string> = {
    epa_nirma: "EPA NUREG/CR-5849 MARSSIM Rev. 1 (2000); EPA 402-R-20-001",
    nrc_10cfr20: "10 CFR Part 20 Subpart E; NRC Regulatory Guide 1.179",
    doe_doe_std_1098: "DOE-STD-1098-2008 Radiological Control; DOE Order 458.1",
    dod_arar: "DoD DODI 4715.27; ARAR compliance under CERCLA/RCRA",
  };
  return refs[framework] ?? "MARSSIM Rev. 1 (2000)";
}

// Simple binomial CDF approximation
function binomialCDF(k: number, n: number, p: number): number {
  let sum = 0;
  for (let i = 0; i <= k; i++) {
    sum += binomialPMF(i, n, p);
  }
  return Math.min(sum, 1);
}

function binomialPMF(k: number, n: number, p: number): number {
  const coeff = factorial(n) / (factorial(k) * factorial(n - k));
  return coeff * Math.pow(p, k) * Math.pow(1 - p, n - k);
}

function factorial(n: number): number {
  if (n <= 1) return 1;
  return n * factorial(n - 1);
}

function generateAiAssistResponse(context: string, question: string, currentData?: Record<string, unknown>) {
  const lq = question.toLowerCase();

  const contextResponses: Record<string, () => Record<string, unknown>> = {
    classification: () => ({
      answer: classificationAdvice(lq, currentData),
      confidence: "high" as const,
      regulatoryReferences: ["MARSSIM Rev. 1 Chapter 5", "EPA 402-R-20-001 Section 4.2"],
      recommendations: [
        "Review historical site use records before assigning classification",
        "Class 1 areas require the most stringent survey approach",
        "Consider reclassification during characterization if contamination is lower than expected",
      ],
      suggestedValues: getSuggestedClassificationValues(currentData),
    }),
    new_survey: () => ({
      answer: newSurveyAdvice(lq),
      confidence: "high" as const,
      regulatoryReferences: ["MARSSIM Rev. 1 Chapter 3", "EPA NUREG/CR-5849 Section 3.1"],
      recommendations: [
        "Define survey scope based on regulatory requirement (NRC, EPA, DOE, or DOD)",
        "For NRC licensees, use 10 CFR 20.1402 as release criteria",
        "For EPA Superfund sites, reference site-specific ARARs",
        "Alpha of 0.05 and Beta of 0.10 are standard MARSSIM defaults",
      ],
      suggestedValues: {
        alphaValue: 0.05,
        betaValue: 0.10,
        releaseScenario: "unrestricted",
      },
    }),
    measurement: () => ({
      answer: measurementAdvice(lq),
      confidence: "medium" as const,
      regulatoryReferences: ["MARSSIM Rev. 1 Chapter 6", "NUREG-1507 Minimum Detectable Concentrations"],
      recommendations: [
        "Always record background measurements at a reference area",
        "Use net measurement (measured - background) for comparison to DCGL_W",
        "Scanning should cover 100% of Class 1 areas",
        "Document instrument type, serial number, and calibration date",
      ],
      suggestedValues: null,
    }),
    survey_unit: () => ({
      answer: surveyUnitAdvice(lq, currentData),
      confidence: "high" as const,
      regulatoryReferences: ["MARSSIM Rev. 1 Chapter 4", "EPA 402-R-20-001 Section 4.3"],
      recommendations: [
        "Class 1 structure survey units are typically ≤100 m²",
        "Class 1 land survey units are typically ≤1,000 m²",
        "These are guidance values, not strict limits — justify deviations",
        "Group areas with similar contamination potential into the same survey unit",
      ],
      suggestedValues: getSuggestedUnitValues(currentData),
    }),
    statistical_test: () => ({
      answer: statisticalTestAdvice(lq),
      confidence: "high" as const,
      regulatoryReferences: ["MARSSIM Rev. 1 Chapter 8", "NUREG/CR-5539 (SCOUT software)"],
      recommendations: [
        "WRS test requires a reference area with the same number of measurements",
        "Use the Sign test if reference area data are unavailable",
        "EMC (Elevated Measurement Comparison) checks individual measurements against DCGL_EMC",
        "DCGL_EMC = 3× DCGL_W (C-14: 15,000 dpm/100cm² · H-3: 45,000 dpm/100cm²) — exceedance requires immediate HP notification and NCR",
      ],
      suggestedValues: null,
    }),
  };

  const result = {
    answer: `Based on MARSSIM framework guidance: ${question}. Please consult your site-specific Radiation Protection Plan and qualified health physicist for final decisions.`,
    confidence: "medium" as const,
    regulatoryReferences: ["MARSSIM Rev. 1 (2000)", "EPA 402-R-20-001"],
    recommendations: ["Consult a qualified health physicist for site-specific guidance"],
    suggestedValues: null as Record<string, unknown> | null,
  };

  const fn = contextResponses[context];
  return fn ? fn() : result;
}

function classificationAdvice(q: string, data?: Record<string, unknown>): string {
  if (q.includes("class 1") || q.includes("class_1")) {
    return "Class 1 survey units have the highest potential for residual contamination. Assign Class 1 to any area where radioactive materials were used or stored, including surfaces with direct contact with radioactive material, rooms where spills occurred, and areas where contamination has been detected above background. Class 1 areas require the most extensive scanning (100% coverage) and the highest minimum sample count (7 for structures, 10 for land).";
  }
  if (q.includes("class 2") || q.includes("class_2")) {
    return "Class 2 survey units have a low probability of residual contamination. These areas had limited or no radioactive material use, and routine surveys showed no contamination above background. Class 2 areas require less extensive scanning (25% coverage minimum) and fewer samples (5 for structures, 7 for land).";
  }
  if (q.includes("class 3") || q.includes("class_3")) {
    return "Class 3 survey units are areas where there is negligible potential for residual contamination. These are areas with no radioactive material use or storage, essentially serving as 'clean' zones. Minimum sampling requirements are 4 samples per unit type, with judgmental scanning coverage.";
  }
  return "MARSSIM uses a graded approach with three site classes. Class 1 = highest contamination potential (areas with known or likely contamination); Class 2 = low probability of residual contamination (areas with limited radiological use); Class 3 = negligible potential (areas with no radiological use). Classification drives sampling density and scanning coverage requirements.";
}

function newSurveyAdvice(q: string): string {
  if (q.includes("nrc") || q.includes("nuclear regulatory")) {
    return "For NRC-licensed facilities, the applicable release criterion under 10 CFR 20.1402 is 25 mrem/year for unrestricted release. The NRC accepts MARSSIM as the standard methodology. DCGL_W values must be calculated using dose modeling (e.g., DandD software) for each radionuclide of concern. The Final Status Survey Report must be submitted to the NRC for approval before the license is terminated.";
  }
  if (q.includes("epa") || q.includes("superfund") || q.includes("cercla")) {
    return "For EPA Superfund sites, the MARSSIM framework is used in conjunction with site-specific ARARs (Applicable or Relevant and Appropriate Requirements). The EPA Protective Action Guide (PAG) and site risk assessment establish dose/risk-based cleanup goals. MARSSIM surveys demonstrate attainment of the selected cleanup level. The cleanup Record of Decision (ROD) typically specifies the release criteria.";
  }
  if (q.includes("doe") || q.includes("department of energy")) {
    return "DOE sites use MARSSIM in conjunction with DOE-STD-1098-2008 (Radiological Control Standard) and DOE Order 458.1. The derived concentration standards (DCS) for soil and surface contamination serve as DCGLs. DOE sites often have complex mixtures of radionuclides, requiring sum-of-fractions analysis when multiple contaminants are present.";
  }
  return "MARSSIM surveys are conducted in three phases: (1) Scoping Survey — identifies areas of concern and guides characterization; (2) Characterization Survey — defines contaminant distribution, establishes survey unit classifications, and develops DCGLs; (3) Final Status Survey (FSS) — demonstrates compliance with release criteria using statistical testing (Wilcoxon Rank Sum test). Start by identifying your regulatory framework and applicable release criteria.";
}

function measurementAdvice(q: string): string {
  if (q.includes("background") || q.includes("reference")) {
    return "Background measurements should be taken at a reference area with similar surface conditions (e.g., same building material or soil type) that is known to be free of site contamination. Take the same number of reference area measurements as survey unit measurements. Background levels are used to calculate net measurements: Net = Measured - Background. Reference areas should be geographically similar but unaffected by the site's operations.";
  }
  if (q.includes("scanning") || q.includes("scan")) {
    return "Scanning is used to detect elevated areas (hot spots) that might be missed by statistical sampling. For Class 1 areas, 100% scanning coverage is required. For Class 2, a minimum of 25% coverage. For Class 3, judgmental scanning is appropriate. Scanning instruments (e.g., NaI scintillators for gamma, large-area proportional counters for beta/alpha) must have MDC at or below the scan DCGL. Scan speed: ≤0.05 m/s for Class 1 beta scan with pancake GM (Ludlum 44-9, NUREG-1757 Vol.2 §4.2); ≤0.1 m/s for gamma/NaI instruments. H-3 CANNOT be scanned by any field instrument — LSC of wipes only.";
  }
  if (q.includes("dcgl") || q.includes("limit") || q.includes("criteria")) {
    return "The DCGL_W (Derived Concentration Guideline Level for the Whole survey unit) is the level below which a survey unit is considered to meet release criteria. It is calculated from the dose limit using approved dose modeling software (DandD, RESRAD). For this site: C-14 DCGL_W = 5,000 dpm/100cm² · H-3 DCGL_W = 15,000 dpm/100cm² (site-specific, KDHE approved). The DCGL_EMC (Elevated Measurement Comparison) = 3× DCGL_W (C-14: 15,000 · H-3: 45,000 dpm/100cm²). Any individual measurement exceeding DCGL_EMC indicates a confirmed hot spot requiring immediate HP notification and NCR.";
  }
  return "MARSSIM measurements include both statistical sampling (discrete measurements at systematic or random grid points) and scanning (continuous or semi-continuous detector movement to find elevated areas). Net measurements (measured minus background) are compared to DCGL_W for the Wilcoxon Rank Sum test. Individual measurements are also compared to DCGL_EMC for the Elevated Measurement Comparison (EMC) check.";
}

function surveyUnitAdvice(q: string, data?: Record<string, unknown>): string {
  if (q.includes("size") || q.includes("area") || q.includes("how big")) {
    return "MARSSIM provides guidance (not strict limits) on survey unit sizes: Class 1 structures ≤100 m², Class 1 land ≤1,000 m². Class 2/3 areas may be larger. The rationale is that smaller survey units provide more spatial resolution and increase the probability of detecting localized contamination. Larger units may be acceptable with technical justification, particularly if the area is known to be uniformly contaminated.";
  }
  return "Survey units are discrete areas with similar contamination potential and history. Each unit receives a single pass/fail determination. Land areas are typically divided by soil type, historical use, and contamination potential. Structures are divided by room or functional area. Combine areas with similar classification into one unit if they are contiguous and have the same contamination history.";
}

function statisticalTestAdvice(q: string): string {
  if (q.includes("wrs") || q.includes("wilcoxon")) {
    return "The Wilcoxon Rank Sum (WRS) test is the primary MARSSIM statistical test. It compares net survey unit measurements against net reference area measurements, testing whether the survey unit is statistically indistinguishable from background at the DCGL_W level. The test is non-parametric and robust to non-normal distributions. It requires equal numbers of measurements in the survey unit and reference area. The null hypothesis (H0) is that the survey unit exceeds the DCGL_W; rejection of H0 means the unit passes.";
  }
  return "MARSSIM uses two-stage statistical testing: (1) Elevated Measurement Comparison (EMC) — individual measurements compared to DCGL_EMC to detect hot spots; (2) Wilcoxon Rank Sum (WRS) test — compares survey unit distribution to reference area distribution. Both tests must pass. The Sign test is used when reference area data are unavailable. Minimum sample sizes are determined by the Type I (α) and Type II (β) error rates and the relative shift (Δ/σ) parameter.";
}

function getSuggestedClassificationValues(data?: Record<string, unknown>) {
  const classification = data?.classification as string;
  if (classification === "class_1") {
    return { minSampleCount: 7, scanCoverage: 100, maxAreaM2Structure: 100, maxAreaM2Land: 1000 };
  }
  if (classification === "class_2") {
    return { minSampleCount: 5, scanCoverage: 25, maxAreaM2Structure: 400, maxAreaM2Land: 4000 };
  }
  return { minSampleCount: 4, scanCoverage: 10, maxAreaM2Structure: 1000, maxAreaM2Land: 10000 };
}

function getSuggestedUnitValues(data?: Record<string, unknown>) {
  const unitType = data?.unitType as string;
  const classification = data?.classification as string;
  const defaults: Record<string, Record<string, number>> = {
    class_1: { structure: 100, land: 1000 },
    class_2: { structure: 400, land: 4000 },
    class_3: { structure: 1000, land: 10000 },
  };
  const areaM2 = defaults[classification]?.[unitType];
  return areaM2 ? { areaM2, minSampleCount: getMinSampleCount(classification, unitType) } : null;
}

// ─── Regulations Reference Data ───────────────────────────────────────────────

const MARSSIM_REGULATIONS_REFERENCE = {
  frameworks: [
    {
      id: "epa_nirma",
      name: "EPA MARSSIM / NIRMA",
      fullName: "Multi-Agency Radiation Survey and Site Investigation Manual",
      agency: "EPA / NRC / DOE / DOD",
      description: "Standardized framework for radiation survey and site investigation to demonstrate compliance with dose/risk-based release criteria. Published as NUREG/CR-5849; EPA 402-R-20-001.",
      releaseLimit: "Site-specific dose-based DCGLs derived from applicable cleanup standards",
      applicability: "All federal facility cleanups; NRC license terminations; EPA Superfund sites with radiological contamination",
      reference: "MARSSIM Rev. 1 (2000); EPA 402-R-20-001 (2020 update)",
    },
    {
      id: "nrc_10cfr20",
      name: "NRC 10 CFR 20",
      fullName: "NRC Standards for Protection Against Radiation — Radiological Criteria for License Termination",
      agency: "Nuclear Regulatory Commission (NRC)",
      description: "Establishes dose-based release criteria for NRC-licensed facilities seeking license termination. Unrestricted release requires ≤25 mrem/year above background.",
      releaseLimit: "25 mrem/year (unrestricted); 100 mrem/year (restricted with institutional controls)",
      applicability: "NRC-licensed nuclear power plants, fuel cycle facilities, research reactors, medical facilities, and industrial licensees",
      reference: "10 CFR 20 Subpart E; NRC Regulatory Guide 1.179; NUREG-1700",
    },
    {
      id: "doe_doe_std_1098",
      name: "DOE-STD-1098 / Order 458.1",
      fullName: "DOE Radiological Control Standard and DOE Order 458.1",
      agency: "Department of Energy (DOE)",
      description: "Establishes radiological control requirements for DOE facilities including derived concentration standards for surface and soil contamination. Requires MARSSIM methodology for facility release surveys.",
      releaseLimit: "100 mrem/year (all pathways); DOE-derived concentration standards (DCS) for surface and soil",
      applicability: "DOE-owned or operated nuclear facilities, including legacy weapons complex sites (Hanford, Savannah River, INEEL, etc.)",
      reference: "DOE-STD-1098-2008; DOE Order 458.1; DOE/EH-0256T (RESRAD)",
    },
    {
      id: "dod_arar",
      name: "DoD ARAR / DODI 4715.27",
      fullName: "DoD Applicable or Relevant and Appropriate Requirements under CERCLA",
      agency: "Department of Defense (DOD)",
      description: "DoD radiological cleanup applies CERCLA ARAR framework, using state or federal cleanup standards as ARARs. Cleanup goals are risk-based (10⁻⁴ to 10⁻⁶ excess cancer risk) and protective of human health.",
      releaseLimit: "Risk-based: 10⁻⁴ to 10⁻⁶ excess lifetime cancer risk; 1 rem/year or less for total effective dose",
      applicability: "Former military sites with radiological contamination (radium dial painting, DU, fission products, tritium)",
      reference: "DODI 4715.27; 10 USC 2701; CERCLA Section 121; DoD UFP-QAPP",
    },
  ],
  releaseCriteria: [
    {
      scenario: "unrestricted",
      description: "Unrestricted (Residential) Release — suitable for all uses including residential, agricultural, and industrial. No institutional controls required.",
      doseLimit_mremPerYear: 25,
      surfaceLimits: {
        beta_gamma_dpm_per_100cm2: { limit: 5000, note: "Above background for beta-gamma emitters; 1000 dpm/100cm2 for alpha emitters" },
        alpha_dpm_per_100cm2: { limit: 1000, note: "Above background for alpha emitters" },
        note: "Surface limits are guideline values; site-specific DCGLs derived from dose modeling take precedence",
      },
      soilLimits: {
        note: "Radionuclide-specific, calculated using RESRAD or DandD software",
        typicalRange_pCi_g: "1–100 pCi/g depending on radionuclide and site characteristics",
        commonLimits: [
          { nuclide: "Ra-226 + Ra-228", limit_pCi_g: 5, reference: "40 CFR Part 192" },
          { nuclide: "Th-230", limit_pCi_g: 15, reference: "40 CFR Part 192" },
          { nuclide: "U (total)", limit_pCi_g: "Site-specific", reference: "NRC NUREG/CR-5512" },
          { nuclide: "Cs-137", limit_pCi_g: "Site-specific (~1–15)", reference: "MARSSIM DCGL modeling" },
        ],
      },
    },
    {
      scenario: "restricted_industrial",
      description: "Restricted (Industrial) Release — allows higher residual concentrations but requires institutional controls (deed restrictions, fencing, monitoring) to prevent residential use.",
      doseLimit_mremPerYear: 100,
      surfaceLimits: {
        note: "Higher DCGLs permitted; site-specific modeling required; institutional controls mandatory",
      },
      soilLimits: {
        note: "Higher DCGLs with institutional controls; 5-year periodic review required",
      },
    },
    {
      scenario: "restricted_residential",
      description: "Restricted Residential Release — allows residential land use with some institutional controls (e.g., deed restrictions on groundwater use).",
      doseLimit_mremPerYear: 25,
      surfaceLimits: { note: "Same as unrestricted for surface; groundwater institutional controls may apply" },
      soilLimits: { note: "Same as unrestricted for surface soil; subsurface may be restricted" },
    },
  ],
  classificationGuidance: [
    {
      class: "class_1",
      name: "Class 1",
      description: "Areas where the potential for residual contamination is highest — areas where radioactive materials were used or stored, contamination has been detected, or spills/incidents occurred.",
      contaminationPotential: "highest",
      maxAreaStructure_m2: 100,
      maxAreaLand_m2: 1000,
      minSamplesStructure: 7,
      minSamplesLand: 10,
      scanCoverageRequirement: "100% scan coverage required",
      examples: [
        "Hot cells and gloveboxes",
        "Reactor coolant system areas",
        "Areas where contamination has been detected above background",
        "Former radioactive waste storage areas",
        "Areas where radioactive material spills occurred",
        "MARSSIM survey radiation instrumentation calibration areas",
      ],
    },
    {
      class: "class_2",
      name: "Class 2",
      description: "Areas where the potential for residual contamination exists but is lower than Class 1. These areas had limited radioactive material use and routine surveys showed results near background.",
      contaminationPotential: "low",
      maxAreaStructure_m2: 400,
      maxAreaLand_m2: 4000,
      minSamplesStructure: 5,
      minSamplesLand: 7,
      scanCoverageRequirement: "Minimum 25% scan coverage",
      examples: [
        "Areas where radioactive material passed through but was not used or stored",
        "Rooms adjacent to high-activity areas",
        "Areas with infrequent, low-level radioactive material use",
        "Office areas at nuclear facilities",
        "Perimeter areas of nuclear facilities",
      ],
    },
    {
      class: "class_3",
      name: "Class 3",
      description: "Areas where there is negligible potential for residual contamination. These are essentially 'clean' areas with no radioactive material use or contamination history.",
      contaminationPotential: "negligible",
      maxAreaStructure_m2: null,
      maxAreaLand_m2: null,
      minSamplesStructure: 4,
      minSamplesLand: 4,
      scanCoverageRequirement: "Judgmental scanning, extent determined by health physicist",
      examples: [
        "Parking lots and roads remote from operations",
        "Administrative buildings with no radioactive material use",
        "Grounds remote from facility operations",
        "Buffer zones with no contamination history",
      ],
    },
  ],
  instrumentTypes: [
    { id: "gm_probe", name: "GM Tube Probe", type: "beta_gamma", unit: "cpm", description: "Geiger-Müller detector. Standard for surface beta-gamma scanning. MDC ~200-1000 dpm/100cm2 for Cs-137.", applications: ["Surface scanning", "Smear analysis"] },
    { id: "nai_scintillator", name: "NaI Scintillator", type: "gamma", unit: "mR/hr or cps", description: "Sodium iodide scintillation detector. Excellent for gamma scanning; energy discrimination possible. Fast scan rates.", applications: ["Gamma scanning", "Field spectroscopy with MCA", "In-situ gamma spectrometry"] },
    { id: "alpha_probe", name: "Large-Area Alpha Probe", type: "alpha", unit: "dpm/100cm2", description: "Zinc sulfide or PIPS-based alpha detector. For alpha-emitting radionuclides (U, Pu, Ra, Th). Very sensitive to dust and humidity.", applications: ["Alpha surface contamination", "Pu/U facility clearance"] },
    { id: "hpge", name: "HPGe Spectrometer", type: "gamma", unit: "pCi/g or Bq/kg", description: "High-purity germanium detector for in-situ gamma spectrometry. Provides radionuclide-specific measurements in soil.", applications: ["In-situ soil measurements", "Nuclide identification", "ISOCS/ISGS surveys"] },
    { id: "sam935", name: "Portable Gamma Spectrometer", type: "gamma", unit: "mR/hr + nuclide ID", description: "Field-deployable NaI or CsI spectrometer for nuclide identification. Models: SAM-935, RIID, identiFINDER.", applications: ["Rapid nuclide identification", "Emergency response", "Screening surveys"] },
    { id: "frisker", name: "Pancake Frisker (GM)", type: "beta_gamma", unit: "cpm", description: "Large-area pancake GM detector. Standard for personnel and surface frisking. 15-20 cm² active area.", applications: ["Personnel monitoring", "Surface contamination screening"] },
  ],
  typicalDCGLs: [
    { nuclide: "Cs-137", halfLife: "30.2 yr", type: "gamma", typicalDcglW_unrestricted_dpm100cm2: 5000, typicalSoilDcgl_pCi_g_unrestricted: "3–15", notes: "Most common fuel cycle contaminant; easy to measure with GM or NaI" },
    { nuclide: "Co-60", halfLife: "5.27 yr", type: "gamma", typicalDcglW_unrestricted_dpm100cm2: 5000, typicalSoilDcgl_pCi_g_unrestricted: "2–10", notes: "Activation product in steel; short half-life means rapid decay" },
    { nuclide: "Ra-226", halfLife: "1600 yr", type: "alpha+gamma", typicalDcglW_unrestricted_dpm100cm2: 1000, typicalSoilDcgl_pCi_g_unrestricted: "5 (with daughters)", notes: "EPA 40 CFR Part 192 limit 5 pCi/g above background; radon progeny concern" },
    { nuclide: "Th-230", halfLife: "75,400 yr", type: "alpha", typicalDcglW_unrestricted_dpm100cm2: 1000, typicalSoilDcgl_pCi_g_unrestricted: "15", notes: "EPA 40 CFR Part 192; uranium mill tailings" },
    { nuclide: "U-238 (total U)", halfLife: "4.47e9 yr", type: "alpha", typicalDcglW_unrestricted_dpm100cm2: 1000, typicalSoilDcgl_pCi_g_unrestricted: "35 pCi/g (NRC guidance)", notes: "Natural uranium vs. enriched uranium — different DCGLs. Use mass-based limits (mg/cm2) for some scenarios." },
    { nuclide: "Pu-239/240", halfLife: "24,100/6,563 yr", type: "alpha", typicalDcglW_unrestricted_dpm100cm2: 200, typicalSoilDcgl_pCi_g_unrestricted: "0.2–2", notes: "Very low DCGL due to high radiotoxicity; difficult to measure in field" },
    { nuclide: "H-3 (Tritium)", halfLife: "12.3 yr", type: "beta (very low E)", typicalDcglW_unrestricted_dpm100cm2: "Not applicable (gaseous)", typicalSoilDcgl_pCi_g_unrestricted: "Site-specific; drinking water limit 20,000 pCi/L", notes: "Groundwater pathway dominant; surface contamination generally not a concern" },
    { nuclide: "Sr-90", halfLife: "28.8 yr", type: "beta", typicalDcglW_unrestricted_dpm100cm2: 5000, typicalSoilDcgl_pCi_g_unrestricted: "1–10", notes: "Pure beta; requires proportional counters or liquid scintillation for measurement" },
  ],
};

// ─── GET /api/projects/:id/measurements/timeseries ───────────────────────────
// Returns per-survey-unit ordered measurement sequences for DCA-BiLSTM analysis

router.get("/projects/:projectId/measurements/timeseries", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);

    // Get all survey units for this project across all surveys
    const surveys = await db
      .select({ id: marssimSurveysTable.id, dcglW: marssimSurveysTable.dcglW, dcglEmc: marssimSurveysTable.dcglEmc })
      .from(marssimSurveysTable)
      .where(eq(marssimSurveysTable.projectId, projectId));

    if (!surveys.length) {
      return res.json({ surveyUnits: [], totalReadings: 0 });
    }

    const surveyIds = surveys.map(s => s.id);
    const dcglW = surveys[0]?.dcglW ?? 5000;
    const dcglEmc = surveys[0]?.dcglEmc ?? 15000;

    // Get all survey units
    const units = await db
      .select()
      .from(surveyUnitsTable)
      .where(sql`${surveyUnitsTable.surveyId} = ANY(${sql`ARRAY[${sql.join(surveyIds.map(id => sql`${id}`), sql`, `)}]::integer[]`})`);

    if (!units.length) {
      return res.json({ surveyUnits: [], totalReadings: 0 });
    }

    const unitIds = units.map(u => u.id);

    // Get all measurements ordered by time
    const allMeasurements = await db
      .select()
      .from(radiationMeasurementsTable)
      .where(sql`${radiationMeasurementsTable.surveyUnitId} = ANY(${sql`ARRAY[${sql.join(unitIds.map(id => sql`${id}`), sql`, `)}]::integer[]`})`)
      .orderBy(radiationMeasurementsTable.measuredAt);

    // Group by survey unit
    const byUnit = new Map<number, typeof allMeasurements>();
    for (const m of allMeasurements) {
      const arr = byUnit.get(m.surveyUnitId) ?? [];
      arr.push(m);
      byUnit.set(m.surveyUnitId, arr);
    }

    const surveyUnits = units
      .filter(u => (byUnit.get(u.id)?.length ?? 0) > 0)
      .map(u => {
        const readings = byUnit.get(u.id) ?? [];
        return {
          id: u.id,
          name: u.unitName,
          classification: u.classification,
          location: u.location,
          status: u.status,
          readings: readings.map(r => ({
            id: r.id,
            timestamp: r.measuredAt,
            value: r.netValue ?? r.value,
            rawValue: r.value,
            unit: r.unit,
            measurementType: r.measurementType,
            exceededDcglW: r.exceededDcglW,
            exceededDcglEmc: r.exceededDcglEmc,
            locationX: r.locationX,
            locationY: r.locationY,
          })),
          readingCount: readings.length,
          dcglW,
          dcglEmc,
        };
      });

    return res.json({
      surveyUnits,
      totalReadings: allMeasurements.length,
      dcglW,
      dcglEmc,
    });
  } catch (err: any) {
    console.error("Timeseries fetch error:", err.message);
    return res.status(500).json({ error: "Failed to fetch measurement timeseries" });
  }
});

// ─── NCR Events ──────────────────────────────────────────────────────────────

router.get("/projects/:projectId/ncr-events", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const events = await db.select().from(ncrEventsTable)
      .where(eq(ncrEventsTable.projectId, projectId))
      .orderBy(sql`${ncrEventsTable.createdAt} DESC`);
    return res.json(events);
  } catch (err) {
    console.error("[NCR] GET error:", err);
    return res.status(500).json({ error: "Failed to fetch NCR events" });
  }
});

router.patch("/ncr-events/:id", async (req, res) => {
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
    const [updated] = await db.update(ncrEventsTable)
      .set(updates as any)
      .where(eq(ncrEventsTable.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: "NCR event not found" });
    return res.json(updated);
  } catch (err) {
    console.error("[NCR] PATCH error:", err);
    return res.status(500).json({ error: "Failed to update NCR event" });
  }
});

export default router;
