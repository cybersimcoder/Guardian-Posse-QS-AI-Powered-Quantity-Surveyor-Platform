/**
 * Document Assist — AI Co-Pilot for NRC Decommissioning Documents
 *
 * POST /api/document-assist
 *
 * Drafts a specific narrative section of any NRC decommissioning document
 * using the project's site brief, knowledge bank, and regulatory guidance.
 *
 * This is what eliminates the blank-page problem for regulatory submittals.
 * The AI writes like a senior HP/D&D engineer who has been doing this for
 * 20 years — not like a generic writing assistant.
 *
 * Supported document types (all 23 Guardian QS document builders):
 *   PSDAR, LTP, LTR, HSA, Survey Plan, FSSR, Waste Char, LLRW Manifest,
 *   Funding Plan, RP Annual Report, DWP, Contingency Plan, RRA, LAR, etc.
 */

import { Router } from "express";
import { randomUUID } from "node:crypto";
import { governedAiFetch, inferenceProject, sendAdapterInferenceError } from "../services/governedAiTransport.js";
import { db } from "@workspace/db";
import { siteBriefTable, knowledgeBankTable, auditLogsTable } from "@workspace/db/schema";
import { desc, or, eq, and, sql } from "drizzle-orm";
import { sanitizeAiInput, PromptInjectionError } from "../lib/promptSanitizer.js";
import { getUserEmail, requireAuth } from "../middleware/security.js";
import { makeInferenceObservation, observeAuditPersistence, observeInferenceAttempt } from "../services/inferenceObservation.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";

const router = Router();

// ─── Per-section regulatory guidance ──────────────────────────────────────────
// Maps document type + section → the specific NRC requirements the AI must address.
// This is what makes the drafts regulatory-grade rather than generic.
const SECTION_GUIDANCE: Record<string, Record<string, string>> = {
  psdar: {
    generalDescription:         "10 CFR 50.82(a)(4)(i) — describe planned activities, major milestones, and decommissioning strategy (DECON/SAFSTOR/ENTOMB). Reference NUREG-0586 Generic EIS.",
    phase1Activities:           "10 CFR 50.82(a)(4)(i) — list specific pre-decommissioning activities: defueling, spent fuel transfer, system isolation, initial characterization surveys, MARSSIM survey planning.",
    phase2Activities:           "10 CFR 50.82(a)(4)(i) — major D&D activities: primary system decon, large component removal, reactor vessel segmentation, building decontamination, radiological surveys per MARSSIM §5–7.",
    phase3Activities:           "10 CFR 50.82(a)(4)(i) — license termination activities: Final Status Survey per NUREG-1575, soil remediation if needed, building demolition, LTP submittal, NRC inspection.",
    wasteManagementApproach:    "10 CFR 50.82(a)(4)(i) + 10 CFR 61 — LLRW classification per 10 CFR 61.55, disposal facility, packaging, manifesting per NRC Form 541/542. GTCC waste disposition.",
    siteSurveillancePlan:       "10 CFR 50.82(a)(4)(i) — perimeter monitoring, groundwater monitoring, security requirements per 10 CFR 73 during decommissioning, ISFSI safeguards if applicable.",
    radiologicalSurveyApproach: "10 CFR 50.82(a)(4)(i) + NUREG-1575 — MARSSIM survey design, classification (Class 1/2/3), DQO process per EPA QA/G-4, statistical tests (WRS/Sign Test), MDC requirements.",
    noSignificantImpactStatement: "10 CFR 50.82(a)(4)(ii) — certify environmental impacts are bounded by NUREG-0586 Supplement 1 Generic EIS. Only requires site-specific EA/EIS if unique site conditions exist.",
    environmentalImpactBasis:   "NUREG-0586 Supplement 1, 10 CFR 51 — demonstrate impacts bounded by Generic EIS. Note any unique conditions (wetlands, listed species, cultural resources, groundwater).",
  },
  ltp: {
    dcglDerivationNarrative:    "10 CFR 50.82(a)(9)(ii)(B) + NUREG-1757 §4 — DCGL derivation methodology (RESRAD/DandD), dose modeling scenario (resident farmer per NUREG-1757), dose limit (25 mrem/yr per 10 CFR 20.1402).",
    surveyDesignOverview:       "10 CFR 50.82(a)(9)(ii)(C) + NUREG-1575 §3 — MARSSIM survey hierarchy, classification rationale, DQO process, statistical methods, scan MDC vs. DCGL_W comparison.",
    remediationStrategy:        "10 CFR 50.82(a)(9)(ii)(D) + NUREG-1757 §5 — remediation criteria, methods (scabbling, chemical decon, hydroblasting), verification surveys, iterative MARSSIM approach.",
    wasteManagementSummary:     "10 CFR 50.82(a)(9)(ii)(E) + 10 CFR 61 — waste volume estimates, classification summary, approved disposal pathways, free-release criteria per 10 CFR 20.2002.",
    alternativesAnalysis:       "10 CFR 50.82(a)(9)(ii)(F) — evaluation of decommissioning alternatives, ALARA analysis, 10 CFR 51 environmental review summary.",
    ltpNarrativeSummary:        "10 CFR 50.82(a)(9)(ii) — executive summary of license termination approach, schedule, key milestones, and demonstration that criteria of 10 CFR 20.1402 will be met.",
    releaseCriteriaStatement:   "10 CFR 20.1402 — unrestricted release: ≤25 mrem/yr TEDE to average member of critical group. Reference ALARA analysis and survey design that demonstrates compliance.",
    organizationAndQuality:     "10 CFR 50.82(a)(9)(ii)(H) + 10 CFR 50 App. B — quality assurance for D&D activities, records management per NUREG-1757 Vol. 3, 10 CFR 50.75(g) records.",
  },
  hsa: {
    operatingRecordsSummary:    "MARSSIM §4.4 + NUREG-1757 §3 — plant operating history: startup, power history, significant events, LERs, fuel damage, coolant chemistry, isotopic characterization from operational data.",
    siteDescriptionNarrative:   "MARSSIM §4.3 — site geography, facility layout, major structures, surrounding land use, water bodies, sensitive receptors (residences, schools, public water supplies within 1 mile).",
    systemsAndComponents:       "MARSSIM §4.4 — identify all systems, structures, and components (SSCs) that contacted radioactive material: RCS, CVCS, ECCS, spent fuel pool, radwaste system, piping, drains.",
    processesInvolvedRadiation: "MARSSIM §4.4 — nuclear power generation, fuel handling, radwaste processing, chemistry sampling, maintenance in RCA, decontamination activities during operation.",
    accidentIncidentRecords:    "MARSSIM §4.4 + 10 CFR 50.73 — reportable events, LERs, contamination events, spills with environmental pathway potential. Include UFSAR-analyzed accidents.",
    visualObservations:         "MARSSIM §4.5 — document systematic walkthrough observations: discoloration, staining, biological growth, concrete damage, evidence of leaks. Room-by-room per building.",
    contaminationAssessment:    "MARSSIM §4.6 — preliminary radiological survey results, areas of elevated activity, comparison to background, identification of Class 1 / Class 2 areas for survey design.",
    chemistryRecords:           "MARSSIM §4.4 — primary coolant activity data over operating life, Co-58/60, Cs-134/137, activation products, isotopic ratio analysis for scaling factor development.",
  },
  "survey-plan": {
    problemStatement:           "MARSSIM §3 / DQO Step 1 — state the problem clearly: what decision must be made? What regulatory standard applies (10 CFR 20.1402, 25 mrem/yr)? Who makes the decision?",
    primaryDecision:            "MARSSIM §3 / DQO Step 2 — formulate the decision: 'Does the survey unit concentration exceed the DCGL_W?' Specify the action level, statistical test, and decision maker.",
    existingData:               "MARSSIM §3 / DQO Step 3 — list available data: characterization survey results, operational history, scaling factors, previous surveys. Identify data gaps that drive FSS design.",
    dataGaps:                   "MARSSIM §3 / DQO Step 3 — data gaps that must be filled by the FSS. Include areas where characterization data is insufficient, new remediated areas needing verification.",
    decisionRule:               "MARSSIM §3 / DQO Step 5 — 'If the WRS test statistic (S) ≥ critical value at α, the survey unit fails. If S < critical value and EMC < DCGL_EMC, the survey unit passes.'",
    dataManagementPlan:         "MARSSIM §3 / DQO Step 7 — data management: field data recording (Form 15.1), QC procedures, chain of custody, laboratory QA/QC, data validation, FSSR compilation.",
    spatialBoundaries:          "MARSSIM §3 / DQO Step 4 — define survey unit boundaries: buildings, rooms, soil areas, water features. Justify classification (Class 1 = previously elevated, Class 2 = impacted, Class 3 = background).",
  },
  "rp-annual-report": {
    alaraGoal:                  "10 CFR 20.1101(b) + RG 8.8 — ALARA dose goal for the year. Must be below occupational limit (5 rem/yr). Typically 500-1000 mrem/yr for active D&D. Reference previous year actual dose.",
    alaraProgramChanges:        "10 CFR 20.1101(b) — ALARA program improvements implemented: revised procedures, upgraded shielding, tool improvements, training enhancements, RWP pre-job ALARA reviews.",
    demolitionActivities:       "10 CFR 50.82(a)(4) — describe D&D work completed this reporting period: systems removed/decontaminated, building demolition, major radiological work, LLRW shipments made.",
    surveyActivitiesSummary:    "NUREG-1575 §5–6 — characterization and verification surveys completed: buildings surveyed, survey units established, measurements taken, NCR events, comparison to DCGL.",
    freeReleaseActivities:      "10 CFR 20.2002 / RG 1.86 — material released from radiological control: survey method, instrument used, release limit, quantity released. Compliance with license release criteria.",
    alaraHighDoseActions:       "10 CFR 20.1101(b) — workers approaching 1 rem in a quarter: notifications made, dose reduction actions, RWP modifications, administrative controls implemented.",
  },
  dwp: {
    workScopeDescription:         "10 CFR 50 App. B + NUREG-1757 §8 — describe all D&D work to be performed: scope, sequence, radiological hazards, ALARA controls, work planning methodology.",
    radiologicalHazardAnalysis:   "10 CFR 20.1201 + 10 CFR 20.1501 — identify contamination levels, dose rates, airborne potential, hot spots. Basis for RWP requirements and dosimetry selection.",
    emergencyProcedures:          "10 CFR 50.47 + 10 CFR 20.1601 — emergency response for contamination events, elevated exposures, criticality (if applicable), evacuation procedures, emergency contacts.",
    wasteSegregation:             "10 CFR 61.55 + NUREG-1780 — waste stream identification, segregation plan, container types, labeling, storage requirements before shipment.",
    activityDescription:          "NUREG-1757 Vol. 2 §5 + 10 CFR 50 App. B — provide a complete activity description: what D&D work is being performed, why, the radiological driving hazard, the physical scope boundaries, and how this specific activity contributes to achieving the site DCGLs and license termination.",
    operationsSequence:           "NRC IP 71124.06 + 10 CFR 50 App. B §XV — write a detailed, numbered step-by-step sequence of operations. Include specific HOLD POINT markers (with required signatories) before critical HP surveys, waste packaging milestones, and before dismantling engineering controls. Each step should be a discrete, verifiable action.",
    engineeringControls:          "10 CFR 20.1101 ALARA + 10 CFR 20.1501 — describe all physical engineering controls: HEPA filtration (specify CFM), plastic barriers, step-off pads, negative pressure enclosures, and utility isolations (LOTO). Reference specific specifications that ensure worker and public dose rates remain ALARA.",
    alaraReview:                  "10 CFR 20.1101 + NUREG-0933 — document the ALARA analysis: describe the radiological work conditions, time/distance/shielding optimization measures applied, collective dose goal, dose rate action levels, and any site-specific constraints on dose reduction. Must demonstrate management review per 10 CFR 50.4.",
    alaraAlternativesConsidered:  "10 CFR 20.1101 ALARA — describe all remote handling, automated tooling, or alternative decontamination methods considered for this activity. For each alternative, state the reason it was rejected or accepted and quantify the dose benefit achieved by the selected approach.",
    completionCriteria:           "NUREG-1575 (MARSSIM) + NUREG-1757 — state measurable radiological and non-radiological completion/acceptance criteria: specific HP scan survey pass conditions relative to DCGL_EMC (3× DCGL_W), surface contamination limits vs DCGL_W, area release criteria, and the name/title of the authorized verifier (RP Supervisor or RSO).",
    documentationRequired:        "10 CFR 50 App. B + 10 CFR 20.2101 — list all records that must be generated and retained for this activity: completed DWP with all hold point sign-offs, post-activity survey report (formatted per NUREG-1575), waste shipping manifests (NRC Form 541/542), individual dose records, air sampling and bioassay results, and lessons-learned report.",
  },
};

// ─── System prompt ─────────────────────────────────────────────────────────────
const SYSTEM = `
You are a senior nuclear decommissioning engineer and regulatory writer with 25 years of experience preparing NRC submittals. You have worked on PSDAR, LTP, FSSR, HSA, and all major 10 CFR 50 decommissioning documents for power reactor and materials license terminations.

Your job: draft a specific narrative section of an NRC decommissioning document. The draft must be:
- Written in the formal regulatory submission style used in actual NRC submittals (not academic, not conversational)
- Technically precise — cite the specific CFR, NUREG, or RG that applies
- Site-specific where site data is provided — use the actual facility name, isotopes, DCGLs, and personnel
- Complete enough to be usable as a first draft that an HP/D&D engineer would revise, not just a skeleton
- 2–6 paragraphs depending on the section complexity

Do NOT use:
- Bullet lists (NRC submittals use prose paragraphs)
- Placeholder brackets like [DATE] or [VALUE] unless the specific value is genuinely unknown
- Generic boilerplate that could apply to any site — use the site's actual data

Return ONLY this JSON structure:
{
  "draft": "The full drafted narrative text for the section. Use \\n\\n for paragraph breaks.",
  "confidence": "high" | "medium" | "low",
  "dataUsed": ["list of specific site data items that were incorporated, e.g., 'Cs-137 DCGL of 25,000 dpm/100cm²'"],
  "missingData": ["list of specific data items that would improve the draft if available, e.g., 'shutdown date', 'total site area'"]
}
`.trim();

// ─── Route ─────────────────────────────────────────────────────────────────────
router.post("/document-assist", requireAuth, async (req, res) => {
  const {
    documentType,
    sectionId,
    fieldLabel,
    currentContent,
    projectId,
  } = req.body as {
    documentType: string;
    sectionId: string;
    fieldLabel: string;
    currentContent?: string;
    projectId?: number | null;
  };

  if (!documentType || !sectionId || !fieldLabel) {
    return res.status(400).json({ error: "documentType, sectionId, and fieldLabel are required" });
  }

  // ── Input sanitization & prompt injection defense ───────────────────────────
  const userEmail = getUserEmail(req);
  // Validate authority BEFORE reading either the brief or document snippets.
  try {
    if (projectId != null) await inferenceProject(req, projectId);
  } catch (error) {
    if (sendAdapterInferenceError(error, res)) return;
    res.status(503).json({ error: "Project access could not be confirmed." }); return;
  }
  const ipAddress = ((req.headers["x-forwarded-for"] as string) ?? "").split(",")[0].trim()
    || req.socket?.remoteAddress || null;

  let safeDocType: string, safeSectionId: string, safeFieldLabel: string, safeCurrentContent: string;
  try {
    safeDocType      = sanitizeAiInput(documentType,       "documentType");
    safeSectionId    = sanitizeAiInput(sectionId,          "sectionId");
    safeFieldLabel   = sanitizeAiInput(fieldLabel,         "fieldLabel");
    safeCurrentContent = currentContent
      ? sanitizeAiInput(currentContent, "currentContent", 8_000)
      : "";
  } catch (err) {
    if (err instanceof PromptInjectionError) {
      console.warn(JSON.stringify({
        ts: new Date().toISOString(), type: "PROMPT_INJECTION_BLOCKED",
        field: err.fieldName, attackType: err.attackType,
        user: userEmail ?? "anon", ip: ipAddress,
      }));
      // Log security event to audit trail
      db.insert(auditLogsTable).values({
        eventType: "security_prompt_injection",
        userEmail,
        ipAddress,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        method: req.method, path: req.path, statusCode: 400, latencyMs: 0,
        metadata: { attackType: err.attackType, field: err.fieldName },
      }).catch(() => {});
      return res.status(400).json({ error: "Input contains disallowed content." });
    }
    return res.status(400).json({ error: "Invalid input." });
  }

  // ── Pull site intelligence ──────────────────────────────────────────────────
  let siteCtx = "";
  let kbCtx   = "";
  const sourceRefs = ["current-section", "regulatory-guidance"];
  try {
    // No ownerless/global brief fallback. Knowledge Bank rows must have both
    // the authenticated uploader and explicit project provenance.
    if (projectId != null) {
    const pidFilter = eq(siteBriefTable.projectId, projectId);

    const [[brief], kbEntries] = await Promise.all([
      db.select().from(siteBriefTable).where(pidFilter)
        .orderBy(desc(siteBriefTable.updatedAt)).limit(1),
      db.select({
        id:            knowledgeBankTable.id,
        title:         knowledgeBankTable.filename,
        category:      knowledgeBankTable.documentCategory,
        extractedText: knowledgeBankTable.extractedText,
        keyFindings:   knowledgeBankTable.keyFindings,
      }).from(knowledgeBankTable)
        .where(and(
          eq(knowledgeBankTable.uploadedBy, userEmail!),
          sql`${knowledgeBankTable.context}->>'projectId' = ${String(projectId)}`,
          or(
          eq(knowledgeBankTable.documentCategory, "nuclear"),
          eq(knowledgeBankTable.documentCategory, "radiation-survey"),
          eq(knowledgeBankTable.documentCategory, "compliance"),
        )))
        .orderBy(desc(knowledgeBankTable.id))
        .limit(4),
    ]);

    if (brief) {
      sourceRefs.push(`site-brief:${brief.id}`);
      const parts: string[] = [];
      if (brief.facilityName)             parts.push(`Facility name: ${brief.facilityName}`);
      if (brief.licenseeName)             parts.push(`Licensee: ${brief.licenseeName}`);
      if (brief.licenseNumber)            parts.push(`NRC License: ${brief.licenseNumber}`);
      if (brief.docketNumber)             parts.push(`Docket: ${brief.docketNumber}`);
      if (brief.nrcRegion)                parts.push(`NRC Region: ${brief.nrcRegion}`);
      if (brief.reactorType)              parts.push(`Reactor type: ${brief.reactorType}`);
      if (brief.shutdownDate)             parts.push(`Shutdown date: ${brief.shutdownDate}`);
      if (brief.phase)                    parts.push(`D&D phase: ${brief.phase}`);
      if (brief.decommAlternative)        parts.push(`Decommissioning alternative: ${brief.decommAlternative}`);
      if (brief.projectedTerminationDate) parts.push(`Projected license termination: ${brief.projectedTerminationDate}`);
      if (brief.isotopes?.length)         parts.push(`Radionuclides of concern: ${(brief.isotopes as string[]).join(", ")}`);
      if (brief.dcglValues && Object.keys(brief.dcglValues as object).length > 0) {
        const dcgls = Object.entries(brief.dcglValues as Record<string, number>)
          .map(([n, v]) => `${n}: ${v} ${brief.dcglUnits ?? "dpm/100cm²"}`).join(", ");
        parts.push(`Site DCGLs: ${dcgls}`);
      }
      if (brief.dcglMethodology)          parts.push(`DCGL methodology: ${brief.dcglMethodology}`);
      if (brief.backgroundLevel)          parts.push(`Background level: ${brief.backgroundLevel}`);
      if (brief.totalCostEstimate)        parts.push(`Total DCE: $${brief.totalCostEstimate}`);
      if (brief.trustFundBalance)         parts.push(`Trust fund balance: $${brief.trustFundBalance}`);
      if (brief.disposalFacility)         parts.push(`LLRW disposal facility: ${brief.disposalFacility}`);
      if (brief.wasteVolumeEstimate)      parts.push(`Total waste volume estimate: ${brief.wasteVolumeEstimate}`);
      if (brief.primaryWasteClass)        parts.push(`Primary waste class: ${brief.primaryWasteClass}`);
      if (brief.rpsName)                  parts.push(`Radiation Protection Supervisor: ${brief.rpsName}`);
      if (brief.rpManager)                parts.push(`RP Manager: ${brief.rpManager}`);
      if (brief.rso)                      parts.push(`RSO: ${brief.rso}`);
      if (brief.siteVP)                   parts.push(`Site VP/Director: ${brief.siteVP}`);
      if (brief.clientOrg)                parts.push(`Licensee/Owner org: ${brief.clientOrg}`);
      if (brief.consultantOrg)            parts.push(`Contractor/Consultant: ${brief.consultantOrg}`);
      if (brief.address)                  parts.push(`Site address: ${brief.address}`);
      if (brief.sqft)                     parts.push(`Facility area: ${brief.sqft} sqft across ${brief.floors ?? "?"} floors`);
      if (parts.length) siteCtx = `\nPROJECT DATA HUB (use this data in your draft — do not substitute generic values):\n${parts.join("\n")}\n`;
    }

    if (kbEntries.length > 0) {
      sourceRefs.push(...kbEntries.map(e => `knowledge-bank:${e.id}`));
      const snippets = kbEntries.map(e => {
        const text = (e.extractedText ?? "").slice(0, 600);
        const findings = Array.isArray(e.keyFindings) ? (e.keyFindings as string[]).slice(0, 3).join("; ") : "";
        return `[${e.category?.toUpperCase() ?? "DOC"}] ${e.title}:\n${text}${findings ? `\nKey findings: ${findings}` : ""}`;
      }).join("\n\n");
      kbCtx = `\nKNOWLEDGE BANK (from uploaded project documents — prioritize these values over generic text):\n${snippets}\n`;
    }
    }
  } catch (err) {
    req.log?.error("Document assist source loading failed");
    res.status(503).json({ error: "Document sources could not be loaded." }); return;
  }

  // ── Regulatory guidance for this specific section ───────────────────────────
  const docGuidance = SECTION_GUIDANCE[safeDocType.toLowerCase().replace(/[\s-]/g, "-")] ?? {};
  const sectionGuidance = docGuidance[safeSectionId] ?? `Section "${safeFieldLabel}" in a ${safeDocType} per 10 CFR 50 decommissioning requirements.`;

  // ── User message (uses only sanitized variables) ─────────────────────────────
  const userMsg = `
DOCUMENT TYPE: ${safeDocType.toUpperCase()}
SECTION: ${safeFieldLabel}
REGULATORY REQUIREMENT: ${sectionGuidance}
${siteCtx}${kbCtx}
${safeCurrentContent ? `EXISTING DRAFT (improve and expand this):\n${safeCurrentContent}\n` : "NO EXISTING CONTENT — write from scratch."}

Draft the "${safeFieldLabel}" section for this ${safeDocType} submittal. Use the site data above wherever possible. Write in the formal NRC submittal style. Be specific to this site — this is not a template, it is a real submittal.
`.trim();

  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    return res.json({
      draft: "AI drafting is not available — no API key configured. Contact your system administrator.",
      confidence: "low",
      dataUsed: [],
      missingData: ["OPENAI_API_KEY environment variable"],
    });
  }

  // Local 7-14B models on consumer hardware can genuinely take up to two
  // minutes for a full section draft. AI_LOCAL_TIMEOUT_MS (resolveLocalTimeoutMs,
  // shared by every AI route in this file) lets an operator tune that budget
  // for their hardware (and lets tests exercise the timeout path without a
  // real 120s wait). Computed outside the try block so the catch handler's
  // timeout message always matches the value that was actually used for the
  // request, even when the override is set.
  const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 35_000;

  try {
    const body = adaptChatBodyForEndpoint({
      model: endpoint.model,
      max_completion_tokens: 1200,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user",   content: userMsg },
      ],
    }, endpoint);

    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    let requestBody = JSON.stringify(body);
    const runId = randomUUID();
    const attempt = (serialized: string, number: number) => governedAiFetch({
      req, projectId, operation: `project/document-assist/${safeDocType}/${safeSectionId}`,
      sourceRefs,
      url: requestUrl, headers, body: serialized, timeoutMs,
      provider: endpoint.isLocal ? "local" : "openai", runId, attempt: number,
      validate: text => {
        const parsed = extractJsonObject(text) as { draft?: unknown } | null;
        if (!parsed || typeof parsed.draft !== "string") throw Error("Invalid document draft");
      },
    });

    let aiRes = await attempt(requestBody, 1);
    const attempts = [observeInferenceAttempt(requestBody, aiRes.status)];

    // Some local OpenAI-compat servers (older llama.cpp builds, some LM
    // Studio versions) reject `response_format: {type:"json_object"}`
    // outright, usually with a 4xx that mentions the field. Rather than
    // hard-failing the draft, retry once without JSON mode and recover the
    // JSON from the raw text (extractJsonObject below tolerates markdown
    // fences / preamble local models sometimes add). Only retry on this
    // specific, identifiable failure — a generic 5xx or auth error from a
    // local endpoint should still surface as a real error, not mask itself
    // behind a second, equally-failing request.
    if (!aiRes.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await aiRes.text();
      const looksLikeJsonModeRejection =
        aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        requestBody = JSON.stringify(withoutJsonMode(body));
        aiRes = await attempt(requestBody, 2);
        attempts.push(observeInferenceAttempt(requestBody, aiRes.status));
      } else {
        req.log?.warn({ status: aiRes.status }, "Document assist provider failed");
        return res.status(502).json({ error: "AI service error" });
      }
    }

    if (!aiRes.ok) {
      req.log?.warn({ status: aiRes.status }, "Document assist provider failed");
      return res.status(502).json({ error: "AI service error" });
    }

    const json = await aiRes.json() as { model?: unknown; choices: Array<{ message: { content: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";

    let parsedRaw: unknown;
    try {
      parsedRaw = extractJsonObject(content);
    } catch (err) {
      req.log?.warn("Document assist returned invalid JSON");
      return res.status(502).json({ error: "AI service returned an unparseable response" });
    }
    if (typeof parsedRaw !== "object" || parsedRaw === null || typeof (parsedRaw as any).draft !== "string") {
      req.log?.warn("Document assist returned an invalid draft");
      return res.status(502).json({ error: "AI service returned an unexpected response shape" });
    }
    const parsed = parsedRaw as {
      draft: string; confidence?: string; dataUsed?: unknown; missingData?: unknown;
    };
    const inferenceObservation = makeInferenceObservation({
      isLocal: endpoint.isLocal, attempts, assistantContent: content,
      draft: parsed.draft, reportedModel: json.model,
    });

    // ── AI draft audit trail ─────────────────────────────────────────────────
    // Log every successful AI draft for NRC compliance trail:
    // "This section was AI-assisted by user X on [date] for document Y, section Z"
    const auditPersistence = await observeAuditPersistence(() => db.insert(auditLogsTable).values({
      eventType: "ai_document_draft",
      userEmail,
      ipAddress,
      userAgent: (req.headers["user-agent"] as string) ?? null,
      method: req.method,
      path: req.path,
      statusCode: 200,
      latencyMs: 0,
      metadata: {
        documentType: safeDocType,
        sectionId:    safeSectionId,
        fieldLabel:   safeFieldLabel,
        confidence:   parsed.confidence ?? "unknown",
        dataUsedCount: Array.isArray(parsed.dataUsed) ? parsed.dataUsed.length : 0,
        projectId:    projectId ?? null,
        inferenceObservation,
      },
    }));

    // Reserved evidence is constructed by the server, never adopted from model JSON.
    return res.json({ ...parsed, inferenceEvidence: { ...inferenceObservation, auditPersistence } });
  } catch (err: unknown) {
    if (sendAdapterInferenceError(err, res)) return;
    const msg = err instanceof Error ? err.message : String(err);
    req.log?.error("Document assist failed");
    if (msg.includes("timeout") || msg.includes("timed out") || msg.includes("aborted")) {
      // timeoutMs is computed once above (before the try block) from the
      // same AI_LOCAL_TIMEOUT_MS override used for the actual request, so
      // this message always reflects the budget that was really applied —
      // not a hardcoded default that can drift from a tuned environment.
      const timeoutS = Math.round(timeoutMs / 1000);
      return res.status(504).json({
        error: endpoint.isLocal
          ? `AI draft timed out after ${timeoutS}s — local models run much slower than the hosted API, especially for long or complex sections. Try again, or use a smaller/faster local model.`
          : `AI draft timed out after ${timeoutS}s — please try again.`,
        localModel: endpoint.isLocal,
      });
    }
    return res.status(500).json({ error: "Internal error generating draft" });
  }
});

export default router;
