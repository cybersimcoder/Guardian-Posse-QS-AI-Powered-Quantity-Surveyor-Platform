/**
 * NRC Document Compliance Review Engine
 *
 * POST /api/compliance-review
 *
 * Accepts a document type and content, scores it against actual NUREG-1757 Staff
 * Review Plan (SRP) criteria, predicts likely NRC RAIs (Requests for Additional
 * Information), and returns actionable deficiency findings.
 *
 * Scoring logic per NUREG-1757 Vol. 1 Rev. 2 Table 2-1 (SRP acceptance criteria)
 * for each of the 23 decommissioning document types in the Guardian QS platform.
 *
 * Returns:
 *   - overallScore (0–100) — NUREG-1757 SRP completeness score
 *   - submissionReadiness — "Ready" | "Minor Gaps" | "Major Gaps" | "Not Ready"
 *   - srpCriteria — per-criterion pass/partial/fail against NUREG SRP checklist
 *   - raiPredictions — likely NRC reviewer questions with likelihood + regulatory basis
 *   - criticalDeficiencies — showstoppers that will result in NRC rejection
 *   - recommendations — specific text improvements to close gaps
 *   - executiveSummary — overall plain-English assessment
 */

import { Router } from "express";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { db } from "@workspace/db";
import { siteBriefTable, knowledgeBankTable } from "@workspace/db/schema";
import { desc, or, eq } from "drizzle-orm";
import { sanitizeAiInput, PromptInjectionError } from "../lib/promptSanitizer.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";

const router = Router();


// ─── NUREG-1757 SRP Criteria per Document Type ─────────────────────────────
// Based on NUREG-1757 Vol. 1 Rev. 2, Appendix A (Staff Review Plan)
// and applicable guidance documents for each submission type.
const SRP_CRITERIA: Record<string, { criteria: string[]; guidance: string }> = {
  "psdar": {
    guidance: "10 CFR 50.82(a)(4) / NUREG-1757 Vol. 1 §4.1",
    criteria: [
      "Decommissioning activities description (SAFSTOR/DECON/ENTOMB strategy)",
      "Site-specific cost estimate with supporting basis",
      "10-year decommissioning funding schedule",
      "Environmental impact assessment or reference to generic EIS (NUREG-1496)",
      "Schedule for completion of decommissioning",
      "Commitment to update PSDAR when significant changes occur (50.82(a)(7))",
      "Discussion of major decommissioning activities and sequence",
      "Identification of potential significant environmental impacts",
    ],
  },
  "ltp": {
    guidance: "10 CFR 50.82(a)(9) / NUREG-1757 Vol. 1 §4.2",
    criteria: [
      "Description of decommissioning activities to be performed",
      "Radiological criteria for license termination (20.1402 or 20.1403)",
      "Final radiation survey methodology and detection capabilities",
      "Method for demonstrating compliance with 10 CFR 20.1402",
      "Site-specific DCGLs derived and documented",
      "Survey unit classification (Class 1/2/3) methodology",
      "Background reference area identification and measurements",
      "Statistical test selection (WRS / Sign Test) per MARSSIM §8",
      "Remediation activities planned for Class 1 survey units",
      "Waste management approach and cost estimate",
      "License termination schedule",
      "Quality assurance provisions",
    ],
  },
  "fssr": {
    guidance: "NUREG-1757 Vol. 2 Rev. 1 §5 / MARSSIM §8",
    criteria: [
      "Survey unit classification (Class 1/2/3) with supporting basis",
      "Background reference measurements and statistical characterization",
      "Measurement results for all survey units (N values, means, standard deviations)",
      "WRS test results with critical values and conclusion for Class 1 units",
      "Sign test results with critical values and conclusion for Class 2/3 units",
      "Elevated Measurement Comparison (EMC) for all measurements > DCGL_EMC",
      "Minimum Detectable Concentration (MDC) ≤ DCGL_W for all measurement methods",
      "DCGLs documented and traced to approved dose assessment",
      "Hot spot identification and disposition",
      "Measurement system calibration and QC documentation references",
      "All anomalous data explained and dispositioned",
      "Certification statement meeting 10 CFR 50.82(a)(9)(i)–(iii) requirements",
    ],
  },
  "hsa": {
    guidance: "MARSSIM §4 / NUREG-1757 Vol. 2 §3",
    criteria: [
      "Historical records review documenting all operational history",
      "Site inspection results with contamination indicators identified",
      "Areas of potential concern (AOPC) identified and justified",
      "Contamination pathway analysis (airborne, liquid, direct contact)",
      "Preliminary radiological classification (Class 1/2/3) of AOPCs",
      "Data gaps identified and plan to resolve",
      "Principal radionuclides of concern documented",
      "Reference to applicable NRC inspection and decommissioning records",
    ],
  },
  "ltr": {
    guidance: "10 CFR 50.82(a)(8) / NUREG-1757 Vol. 1 §4.5",
    criteria: [
      "Certification that all decommissioning activities are complete",
      "Demonstration that 10 CFR 20.1402 criteria are met (or 20.1403 with ICs)",
      "Reference to approved FSSR with all survey units passing statistical tests",
      "Financial assurance release request with adequate remaining funds identified",
      "Records transfer documentation per 10 CFR 50.75(g)",
      "Identification of any remaining licensed facilities (ISFSI, etc.)",
      "Certification signature from authorized licensee representative",
      "List of all supporting documents submitted to NRC",
    ],
  },
  "waste-char": {
    guidance: "10 CFR 61.55 / NRC RG 4.16",
    criteria: [
      "Waste stream identification and physical form description",
      "Radionuclide inventory with activity concentrations per unit volume/mass",
      "Sum-of-fractions calculation for Class A/B/C/GTCC determination",
      "Reference to 10 CFR 61.55 Table 1 and Table 2 limits",
      "Measurement methodology and counting geometry documented",
      "Scaling factors for unmeasured radionuclides (if applicable)",
      "Quality assurance provisions for characterization measurements",
      "Waste class determination with regulatory basis",
    ],
  },
  "char-survey": {
    guidance: "MARSSIM §5–6 / NUREG-1757 Vol. 2 §3.2",
    criteria: [
      "Survey objectives and scope clearly defined",
      "Measurement methods and instrument selection justified",
      "Background reference area measurements documented",
      "Survey unit findings table with DCGL comparison",
      "Statistical summary of measurements per survey unit",
      "Interpretation of findings relative to DCGLs",
      "Identification of elevated areas requiring follow-up",
      "Recommendations for next survey or remediation actions",
    ],
  },
  "remediation-verify": {
    guidance: "NUREG-1757 Vol. 2 §5.3 / MARSSIM §7",
    criteria: [
      "Pre-remediation measurements documented for comparison baseline",
      "Post-remediation measurements with comparison to DCGLs",
      "Statistical test results demonstrating remediation effectiveness",
      "Area of elevated activity disposition (meets EMC criterion or further action)",
      "Remediation method and extent documented",
      "Waste disposition documented (characterization, shipping, disposal)",
      "Acceptance determination with clear regulatory basis",
    ],
  },
  "lar": {
    guidance: "10 CFR 50.90 / 10 CFR 50.92",
    criteria: [
      "Description of proposed license change with verbatim comparison",
      "No Significant Hazards Consideration (NSHC) addressing all three standards",
      "Regulatory basis for the proposed change",
      "Environmental categorical exclusion or NEPA review",
      "Implementation plan with target date",
      "Contact information for NRC questions",
      "Authorized signature from licensee representative",
    ],
  },
  "restricted-release": {
    guidance: "10 CFR 20.1403 / NUREG-1757 Vol. 1 §12",
    criteria: [
      "Site description with restricted area boundary defined",
      "Dose assessment with ICs demonstrating ≤ 25 mrem/yr to MEI",
      "Dose without ICs documented (must not exceed 100 mrem/yr for 20.1403 eligibility)",
      "Legally enforceable deed restriction recorded or ready to record",
      "Government agency agreement (MOA) executed",
      "Financial assurance for long-term stewardship established",
      "Long-term surveillance plan with monitoring parameters",
      "Remediation trigger conditions and funding source identified",
      "Public notification and comment process completed",
    ],
  },
  "llrw-manifest": {
    guidance: "10 CFR 20.2006 / 49 CFR 172 / NRC RG 4.16",
    criteria: [
      "Generator license number and contact information complete",
      "Waste stream nuclide inventory complete with activity",
      "10 CFR 61.55 waste class determination documented",
      "DOT proper shipping name and UN number correct for waste type",
      "Container type appropriate for waste physical form and class",
      "Transport Index calculated for each container",
      "Exclusive use determination made (total TI ≤ 50 for non-exclusive)",
      "Generator certification signed by authorized representative",
    ],
  },
  "annual-update": {
    guidance: "10 CFR 50.82(a)(7) / 10 CFR 50.75(f)(1)",
    criteria: [
      "Schedule update with explanation of any variance from PSDAR",
      "Revised cost estimate with supporting basis",
      "Financial assurance fund balance and adequacy statement",
      "Effluents and radiological status summary",
      "Significant changes to decommissioning plans identified",
      "Next year objectives and NRC interaction schedule",
      "Authorized signature",
    ],
  },
};

const DOCUMENT_NAMES: Record<string, string> = {
  "psdar": "Post-Shutdown Decommissioning Activities Report (PSDAR) — 10 CFR 50.82(a)(4)",
  "ltp": "License Termination Plan (LTP) — 10 CFR 50.82(a)(9)",
  "fssr": "Final Status Survey Report (FSSR) — NUREG-1757 Vol. 2",
  "hsa": "Historical Site Assessment (HSA) — MARSSIM §4",
  "ltr": "License Termination Report — 10 CFR 50.82(a)(8)",
  "waste-char": "Waste Characterization Report — 10 CFR 61.55",
  "char-survey": "Characterization Survey Report — MARSSIM §5–6",
  "remediation-verify": "Remediation Verification Report — NUREG-1757 §5.3",
  "lar": "License Amendment Request — 10 CFR 50.90",
  "restricted-release": "Restricted Release Agreement — 10 CFR 20.1403",
  "llrw-manifest": "LLRW Shipping Manifest — NRC Form 541/542/543",
  "annual-update": "PSDAR/LTP Annual Update Letter — 10 CFR 50.82(a)(7)",
  "dwp": "D&D Work Plan (DWP) — 10 CFR 50 App. B",
  "survey-plan": "Survey Plan & DQO — MARSSIM §3",
  "contingency-plan": "Radiological Contingency Plan — 10 CFR 50.47(c)(1)",
  "rp-annual-report": "RP Annual Report — 10 CFR 20.2206",
  "certifications": "10 CFR 50.82(a)(1)/(a)(2) Certifications",
  "funding-plan": "Decommissioning Funding Plan — 10 CFR 50.75(f)(1)",
  "lt-checklist": "LT Readiness Checklist — NUREG-1757 SRP",
};

const SYSTEM_PROMPT = `
You are a senior NRC technical reviewer with 25+ years of experience reviewing decommissioning submittals under NUREG-1757 (Consolidated Decommissioning Guidance). You have reviewed hundreds of PSDs, LTPs, FSSRs, LTRs, and HSAs.

Your task: Score a decommissioning document against NUREG-1757 Staff Review Plan (SRP) criteria, predict likely RAIs (Requests for Additional Information), and identify critical deficiencies that would cause NRC to reject or require revision of the submittal.

Be precise. Reference specific NUREG-1757 sections, CFR clauses, and MARSSIM sections when citing the basis for findings. Use exact regulatory language. Do not be vague.

You will receive:
1. The document type with its NUREG-1757 SRP criteria
2. The document content (form fields filled by the licensee)
3. Site intelligence context from the project database

Score each SRP criterion as:
- "pass" — criterion fully met; no NRC action expected
- "partial" — criterion addressed but incomplete; likely RAI
- "fail" — criterion not addressed; will result in RAI or rejection
- "na" — not applicable to this specific site/document

RAI likelihood:
- "high" — NRC staff routinely raise this; expect it with >80% probability
- "medium" — raised on ~50% of submittals with this pattern
- "low" — raised when NRC staff notices specific deficiency

Return ONLY valid JSON matching this schema exactly:
{
  "overallScore": <integer 0-100>,
  "submissionReadiness": "Ready" | "Minor Gaps" | "Major Gaps" | "Not Ready",
  "executiveSummary": "<2-3 sentence plain-English overall assessment>",
  "srpCriteria": [
    {
      "criterion": "<exact criterion text>",
      "status": "pass" | "partial" | "fail" | "na",
      "explanation": "<specific explanation citing document content and NUREG section>",
      "nrcBasis": "<NUREG-1757 / CFR / MARSSIM citation>"
    }
  ],
  "raiPredictions": [
    {
      "likelihood": "high" | "medium" | "low",
      "topic": "<short 4-7 word title>",
      "predictedQuestion": "<The exact style of question NRC staff would send in an RAI letter>",
      "regulatoryBasis": "<specific citation>",
      "recommendedResponse": "<what the licensee should include to preempt this RAI>"
    }
  ],
  "criticalDeficiencies": [
    {
      "title": "<short 4-7 word title>",
      "description": "<precise description of what is missing and why it is a showstopper>",
      "regulatoryBasis": "<specific citation>",
      "fix": "<exactly what text/data/analysis needs to be added>"
    }
  ],
  "recommendations": [
    {
      "priority": "high" | "medium" | "low",
      "section": "<document section or topic>",
      "recommendation": "<specific actionable improvement>"
    }
  ]
}
`.trim();

router.post("/compliance-review", async (req, res) => {
  const {
    documentType,
    documentContent,
    projectContext,
  } = req.body as {
    documentType: string;
    documentContent: string;
    projectContext?: Record<string, unknown>;
  };

  if (!documentType || !documentContent) {
    return res.status(400).json({ error: "documentType and documentContent are required" });
  }

  // ── Prompt injection defense ─────────────────────────────────────────────────
  let safeDocType: string, safeContent: string;
  try {
    safeDocType = sanitizeAiInput(documentType, "documentType");
    safeContent = sanitizeAiInput(documentContent, "currentContent", 12_000);
  } catch (err) {
    if (err instanceof PromptInjectionError) {
      console.warn(JSON.stringify({
        ts: new Date().toISOString(), type: "PROMPT_INJECTION_BLOCKED",
        route: "compliance-review", field: err.fieldName, attackType: err.attackType,
      }));
      return res.status(400).json({ error: "Input contains disallowed content." });
    }
    return res.status(400).json({ error: "Invalid input." });
  }

  const srpEntry = SRP_CRITERIA[safeDocType];
  const docName  = DOCUMENT_NAMES[safeDocType] ?? safeDocType;

  const criteriaBlock = srpEntry
    ? `\nNUREG-1757 SRP CRITERIA FOR THIS DOCUMENT TYPE (${srpEntry.guidance}):\n${srpEntry.criteria.map((c, i) => `${i + 1}. ${c}`).join("\n")}\n`
    : "";

  // Pull site intelligence
  let siteCtx = "";
  let kbCtx   = "";
  try {
    const [[brief], kbEntries] = await Promise.all([
      db.select().from(siteBriefTable).orderBy(desc(siteBriefTable.updatedAt)).limit(1),
      db.select({
        title: knowledgeBankTable.filename,
        category: knowledgeBankTable.documentCategory,
        extractedText: knowledgeBankTable.extractedText,
        keyFindings: knowledgeBankTable.keyFindings,
      }).from(knowledgeBankTable)
        .where(or(
          eq(knowledgeBankTable.documentCategory, "nuclear"),
          eq(knowledgeBankTable.documentCategory, "compliance"),
          eq(knowledgeBankTable.documentCategory, "radiation-survey"),
        ))
        .orderBy(desc(knowledgeBankTable.id))
        .limit(2),
    ]);
    if (brief) {
      const parts: string[] = [];
      if (brief.facilityName) parts.push(`Facility: ${brief.facilityName}`);
      if (brief.licenseNumber) parts.push(`License: ${brief.licenseNumber}`);
      if (brief.phase)         parts.push(`D&D Phase: ${brief.phase}`);
      if (brief.isotopes)      parts.push(`Isotopes of record: ${brief.isotopes}`);
      if (brief.dcglValues)    parts.push(`Site DCGLs: ${brief.dcglValues}`);
      if (parts.length) siteCtx = `\nSITE INTELLIGENCE:\n${parts.join("\n")}\n`;
    }
    if (kbEntries.length > 0) {
      const snips = kbEntries.map(e =>
        `[${e.category?.toUpperCase() ?? "DOC"}] ${e.title}:\n${(e.extractedText ?? "").slice(0, 600)}`
      ).join("\n\n");
      kbCtx = `\nUPLOADED PROJECT DOCUMENTS:\n${snips}\n`;
    }
  } catch (_) { /* non-fatal */ }

  const userMsg = `
DOCUMENT TYPE: ${docName}
${criteriaBlock}${siteCtx}${kbCtx}
${projectContext ? `\nPROJECT DATA CONTEXT:\n${JSON.stringify(projectContext, null, 2)}\n` : ""}
DOCUMENT CONTENT TO REVIEW:
${safeContent}

Review this document against every NUREG-1757 SRP criterion listed above. Score each criterion. Identify all likely NRC RAIs and critical deficiencies. Be specific — cite the actual content (or lack thereof) in the document when explaining each finding.
`.trim();

  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    return res.json({
      overallScore: 0,
      submissionReadiness: "Not Ready",
      executiveSummary: "AI compliance review unavailable — API key not configured.",
      srpCriteria: [],
      raiPredictions: [],
      criticalDeficiencies: [{ title: "AI Not Configured", description: "Configure OPENAI_API_KEY or AI_INTEGRATIONS_OPENAI_API_KEY to enable compliance scoring.", regulatoryBasis: "N/A", fix: "Configure API key." }],
      recommendations: [],
    });
  }

  try {
    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(150_000) : 45_000;
    const body = adaptChatBodyForEndpoint({
      model: endpoint.model,
      max_completion_tokens: 4000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userMsg },
      ],
    }, endpoint);

    let aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs);

    // Some local OpenAI-compat servers reject response_format: json_object.
    // Retry once without JSON mode and recover JSON from raw text.
    if (!aiRes.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await aiRes.text();
      const looksLikeJsonModeRejection = aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        console.warn("[ComplianceReview] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(body)) }, timeoutMs);
      } else {
        console.error("[ComplianceReview] OpenAI error:", firstErr);
        return res.status(502).json({ error: "AI service error — try again" });
      }
    }

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error("[ComplianceReview] OpenAI error:", errText);
      return res.status(502).json({ error: "AI service error — try again" });
    }

    const json = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";

    let parsed: unknown;
    try {
      parsed = extractJsonObject(content);
    } catch {
      return res.status(500).json({ error: "AI returned invalid JSON" });
    }

    return res.json(parsed);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[ComplianceReview] Error:", msg);
    if (msg.includes("timeout") || msg.includes("aborted")) {
      return res.status(504).json({ error: "Review timed out — try again or reduce document length" });
    }
    return res.status(500).json({ error: "Internal error" });
  }
});

export default router;
