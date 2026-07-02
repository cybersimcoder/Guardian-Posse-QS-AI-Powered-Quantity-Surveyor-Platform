/**
 * Nuclear Calculator AI Interpreter
 *
 * POST /api/nuclear-ai
 *
 * Accepts results from Kojie Tools nuclear calculators and returns an
 * AI-generated interpretation in NRC/MARSSIM regulatory language.
 * Speaks to D&D radiation survey engineers preparing for FSS and license
 * termination. Standards: NUREG-1757, NUREG-1900 (MARSSIM), 10 CFR 20,
 * NRC RG 1.86, NUREG/CR-6461.
 */

import { Router } from "express";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { sanitizeForPrompt } from "../lib/promptSanitizer.js";
import { db } from "@workspace/db";
import { siteBriefTable, knowledgeBankTable } from "@workspace/db/schema";
import { desc, or, eq } from "drizzle-orm";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";

const router = Router();

const CALC_CONTEXT: Record<string, string> = {
  "dcgl": "DCGL Comparison Calculator. Compares a measured surface activity or concentration against the Derived Concentration Guideline Level (DCGL_W) for a specific radionuclide per MARSSIM / NUREG-1757. Used to determine if individual survey measurements meet FSS acceptance criteria.",
  "wrs":  "Wilcoxon Rank Sum (WRS) Test Calculator. The MARSSIM-specified nonparametric statistical test (NUREG-1900 §8.5) comparing survey unit measurements against background reference area. Used to make the Class 1/2 survey unit Pass/Fail determination for NRC license termination under 10 CFR 20.1402.",
  "hotspot-evaluator": "Hotspot & Elevated Measurement Evaluator. Applies the MARSSIM area-weighted averaging method (NUREG-1900 §5.5.2) and Elevated Measurement Comparison (EMC) against DCGL_EMC = 3× DCGL_W (C-14: 15,000 dpm/100cm² · H-3: 45,000 dpm/100cm²). Determines if elevated measurements require remediation or can be averaged into the survey unit result.",
  "scan-planner": "MARSSIM Scan Survey Grid Planner. Calculates scan grid spacing, minimum detectable concentration (MDC) for the chosen instrument, and required number of survey points per NUREG-1900 Table B.1 and NRC-approved scan MDC methodology.",
  "mda-calculator": "Minimum Detectable Activity (MDA) / Minimum Detectable Concentration (MDC) Calculator. Computed per Currie's method (NUREG/CR-4007). Determines whether the measurement method can detect activity at the DCGL_W level. MDA must be ≤ DCGL_W for a valid FSS measurement.",
  "alara": "ALARA Dose Optimization Calculator. Estimates worker dose (person-rem) from entries across multiple work areas per 10 CFR 20.1101(b). Identifies dose-dominant tasks and recommends dose reduction via time/distance/shielding (TDS) optimization.",
  "waste-class": "LLW Waste Classification Calculator. Applies 10 CFR 61.55 sum-of-fractions method across multiple radionuclides to determine Class A/B/C/GTCC classification.",
  "decay-storage": "Radioactive Decay-in-Storage Calculator. Calculates the time required for LLW to decay below disposal exemption thresholds (10 CFR 20, Appendix B) or change waste class.",
  "radiation-shielding": "Radiation Shielding Calculator. Computes required shielding thickness (concrete, lead, steel, or PE) to reduce dose rate at a point to ALARA or regulatory dose limit.",
  "dose-rate-stay-time": "Dose Rate & Stay Time Calculator. Calculates maximum stay time in a radiation area (10 CFR 20.1201 occupational limit: 5 rem/yr, or 100 mrem in any hour for a radiation area) and annual dose projection.",
  "radioactive-decay-calculator": "Radioactive Decay Calculator. Computes activity at time T using A(t) = A₀·e^(-λt) where λ = ln(2)/t½. Covers single-nuclide decay for 40+ MARSSIM isotopes. Used for decay-in-storage planning, initial inventory determination, shipping manifest verification, and waste characterization at different time points per 10 CFR 20 and NRC Reg. Guide 1.86.",
  "dac-calculator": "Derived Air Concentration (DAC) Calculator. Computes airborne radioactivity DAC fraction per 10 CFR 835 Appendix A (DOE) or 10 CFR 20 Appendix B (NRC). Total DAC fraction = Σ(Ci/DACi) must be < 1.0 for compliant conditions. Airborne Radioactivity Area posting required at ≥ 0.1 DAC or ≥ 12 DAC-hrs/wk (10 CFR 835.603(d)). ALI = 2,000 DAC-hours. Respirator APF per 10 CFR 835.702.",
  "smear-converter": "Smear Activity Converter. Converts raw smear count data (CPM) to absolute activity (dpm, µCi, Bq, pCi) using detector efficiency and smear efficiency. Applies NRC Regulatory Guide 1.86 removable contamination release criteria: 1,000 dpm/100 cm² alpha and 5,000 dpm/100 cm² beta/gamma for unrestricted release.",
  "air-sample-calculator": "Air Sample Activity Calculator. Computes total airborne activity from field air sample volume and detector efficiency. Compares to DAC limits per 10 CFR 835 Appendix A. Covers gross alpha and gross beta analysis using conservative worst-case isotopic attribution per 10 CFR 835.209(c). Used for RWP air sampling compliance and Airborne Radioactivity Area characterization.",
  "sum-of-fractions": "Sum of Fractions (SOF) Calculator. MARSSIM §5.5.3 multi-radionuclide mixture test: SOF = Σ(Ci/DCGLWi) ≤ 1.0 required to pass FSS. Supports volumetric release screening (DOE/NRC screening levels), waste classification by 10 CFR 61 sum-of-fractions, and mixed airborne DAC fraction for complex radionuclide mixtures. A value > 1.0 is a regulatory failure requiring remediation.",
  "specific-activity-calculator": "Specific Activity Calculator. Computes µCi/g, Bq/g, and dpm/g from the fundamental relationship SA = N_A·ln(2)/(A·t½). Also performs NUREG-1608 gross activity unit conversions. Used to translate measured dpm/100 cm² survey values to mass concentrations for comparison to DCGL_W limits expressed in Bq/kg or pCi/g, and for waste stream characterization.",
  "decon-method-selector": "Decontamination Method Selector. Evaluates decontamination factors (DF) for 12+ decon methods (chemical, electrochemical, abrasive, ultrasonic, foam) against surface types (concrete, carbon steel, stainless, painted, galvanized) and contamination states (loose, fixed, embedded). Per NUREG-1739 Vol. 3 D&D decon selection guidance and NRC D&D regulatory framework.",
  "radiation-unit-converter": "Radiation Unit Converter. Converts between SI and traditional radiation units: Sv ↔ rem ↔ R (roentgen) ↔ Gy; Bq ↔ Ci ↔ dpm ↔ pCi ↔ µCi ↔ mCi; dose rates (mSv/hr, µSv/hr, mrem/hr, mR/hr). Essential for harmonizing NRC survey instrument readings, dose reports, and shipping manifests where unit consistency is required per 10 CFR 20 and IATA/DOT shipping regulations.",
};

const SYSTEM_PROMPT = `
You are a senior Health Physicist and nuclear decommissioning engineer with 25+ years of experience in NRC-licensed D&D projects. You specialize in MARSSIM Final Status Survey design, license termination under 10 CFR 20.1402, and NUREG-1757 guidance.

Your job: interpret the provided nuclear calculator result in plain but technically rigorous regulatory language. Explain what the numbers MEAN for the engineer's project — not just whether it passed or failed, but the regulatory implication, margin considerations, follow-up actions, and common pitfalls.

Rules:
- Cite specific regulation clauses, NUREG section numbers, and CFR parts when relevant
- Reference specific numbers from the inputs/outputs — be precise
- Tell the engineer what to do NEXT, not just what the result means
- If the result is borderline (margin < 10%), flag it explicitly and give concrete advice
- If the result is clearly passing with large margin, say so concisely and pivot to a quality check or next step
- Maximum 4 findings total
- Severity: "info" (note / good practice), "warning" (margin concern, action required), "critical" (regulatory failure / immediate remediation required)
- relatedTool: optional Kojie Tools path to a related calculator that should be run next (e.g., "/wrs-calculator", "/hotspot-evaluator", "/mda-calculator", "/scan-planner", "/alara")

Return ONLY this JSON structure:
{
  "summary": "One to two sentence regulatory assessment of the result.",
  "findings": [
    {
      "severity": "info" | "warning" | "critical",
      "title": "Short 4-7 word regulatory title",
      "body": "Precise regulatory interpretation citing specific numbers, NUREG sections, and CFR clauses. Tell them what to do next.",
      "relatedTool": "/path-or-omit"
    }
  ]
}
`.trim();

router.post("/nuclear-ai", async (req, res) => {
  const rawCalc    = req.body?.calculator;
  const rawInputs  = req.body?.inputs;
  const rawOutputs = req.body?.outputs;

  if (!rawCalc || !rawOutputs) {
    return res.status(400).json({ error: "calculator and outputs are required" });
  }

  const calculator = sanitizeForPrompt(String(rawCalc), 100);

  // Sanitize string values inside inputs/outputs (numeric values pass through)
  function sanitizeCalcObject(obj: unknown): Record<string, unknown> {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    return Object.fromEntries(
      Object.entries(obj as Record<string, unknown>).map(([k, v]) => [
        sanitizeForPrompt(k, 80),
        typeof v === "string" ? sanitizeForPrompt(v, 200) : v,
      ]),
    );
  }

  const inputs  = sanitizeCalcObject(rawInputs);
  const outputs = sanitizeCalcObject(rawOutputs);

  const context = CALC_CONTEXT[calculator] ?? `${calculator} nuclear engineering calculator.`;

  // Pull site intelligence brief and recent knowledge bank entries in parallel
  let siteCtx = "";
  let kbCtx   = "";
  try {
    const [[brief], kbEntries] = await Promise.all([
      db.select().from(siteBriefTable).orderBy(desc(siteBriefTable.updatedAt)).limit(1),
      db.select({
        title:         knowledgeBankTable.filename,
        category:      knowledgeBankTable.documentCategory,
        extractedText: knowledgeBankTable.extractedText,
        keyFindings:   knowledgeBankTable.keyFindings,
      }).from(knowledgeBankTable)
        .where(or(
          eq(knowledgeBankTable.documentCategory, "nuclear"),
          eq(knowledgeBankTable.documentCategory, "radiation-survey"),
          eq(knowledgeBankTable.documentCategory, "compliance"),
        ))
        .orderBy(desc(knowledgeBankTable.id))
        .limit(3),
    ]);
    if (brief) {
      const parts: string[] = [];
      if (brief.facilityName) parts.push(`Facility: ${brief.facilityName}`);
      if (brief.licenseNumber) parts.push(`License: ${brief.licenseNumber}`);
      if (brief.phase)         parts.push(`D&D Phase: ${brief.phase}`);
      if (brief.isotopes)      parts.push(`Isotopes of record: ${brief.isotopes}`);
      if (brief.dcglValues)    parts.push(`Site DCGL values: ${brief.dcglValues}`);
      if (brief.rpsName)       parts.push(`RPS/HP: ${brief.rpsName}`);
      if (parts.length)        siteCtx = `\nSITE INTELLIGENCE (from Site Brief):\n${parts.join("\n")}\n`;
    }
    if (kbEntries.length > 0) {
      const snippets = kbEntries.map(e => {
        const text = (e.extractedText ?? "").slice(0, 800);
        const findings = Array.isArray(e.keyFindings) ? (e.keyFindings as string[]).slice(0, 3).join("; ") : "";
        return `[${e.category?.toUpperCase() ?? "DOC"}] ${e.title ?? "Uploaded document"}:\n${text}${findings ? `\nKey findings: ${findings}` : ""}`;
      }).join("\n\n");
      kbCtx = `\nKNOWLEDGE BANK (from uploaded project documents — use these values where they conflict with generic defaults):\n${snippets}\n`;
    }
  } catch (_) {}

  const userMsg = `
Calculator: ${context}
${siteCtx}${kbCtx}
INPUTS:
${JSON.stringify(inputs, null, 2)}

RESULTS:
${JSON.stringify(outputs, null, 2)}

Interpret these results in NRC regulatory language and provide actionable findings for the D&D engineer. Where site-specific DCGL values or isotopes are provided above, use those exact values — do not substitute generic defaults.
`.trim();

  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    return res.json({
      summary: "AI interpretation unavailable — no API key configured.",
      findings: [{
        severity: "info",
        title: "API key not configured",
        body: "Set AI_INTEGRATIONS_OPENAI_API_KEY (Replit AI Integration) or OPENAI_API_KEY to enable AI nuclear result interpretation.",
      }],
    });
  }

  try {
    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 25_000;
    const body = adaptChatBodyForEndpoint({
      model: endpoint.model,
      max_completion_tokens: 900,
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
        console.warn("[NuclearAI] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(body)) }, timeoutMs);
      } else {
        console.error("[NuclearAI] OpenAI error:", firstErr);
        return res.status(502).json({ error: "AI service error" });
      }
    }

    if (!aiRes.ok) {
      const err = await aiRes.text();
      console.error("[NuclearAI] OpenAI error:", err);
      return res.status(502).json({ error: "AI service error" });
    }

    const json = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";
    const parsed = extractJsonObject(content);
    return res.json(parsed);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[NuclearAI] Error:", msg);
    if (msg.includes("timeout") || msg.includes("aborted")) {
      return res.status(504).json({ error: "AI interpretation timed out — try again" });
    }
    return res.status(500).json({ error: "Internal error" });
  }
});

export default router;
