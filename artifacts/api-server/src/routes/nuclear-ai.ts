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
import { db } from "@workspace/db";
import { siteBriefTable, knowledgeBankTable } from "@workspace/db/schema";
import { desc, or, eq } from "drizzle-orm";

const router = Router();

const OPENAI_BASE = "https://api.openai.com/v1";
const OPENAI_KEY  = process.env.OPENAI_API_KEY ?? "";

const CALC_CONTEXT: Record<string, string> = {
  "dcgl": "DCGL Comparison Calculator. Compares a measured surface activity or concentration against the Derived Concentration Guideline Level (DCGL_W) for a specific radionuclide per MARSSIM / NUREG-1757. Used to determine if individual survey measurements meet FSS acceptance criteria.",
  "wrs":  "Wilcoxon Rank Sum (WRS) Test Calculator. The MARSSIM-specified nonparametric statistical test (NUREG-1900 §8.5) comparing survey unit measurements against background reference area. Used to make the Class 1/2 survey unit Pass/Fail determination for NRC license termination under 10 CFR 20.1402.",
  "hotspot-evaluator": "Hotspot & Elevated Measurement Evaluator. Applies the MARSSIM area-weighted averaging method (NUREG-1900 §5.5.2) and Elevated Measurement Comparison (EMC) against DCGL_EMC (typically 3× DCGL_W). Determines if elevated measurements require remediation or can be averaged into the survey unit result.",
  "scan-planner": "MARSSIM Scan Survey Grid Planner. Calculates scan grid spacing, minimum detectable concentration (MDC) for the chosen instrument, and required number of survey points per NUREG-1900 Table B.1 and NRC-approved scan MDC methodology.",
  "mda-calculator": "Minimum Detectable Activity (MDA) / Minimum Detectable Concentration (MDC) Calculator. Computed per Currie's method (NUREG/CR-4007). Determines whether the measurement method can detect activity at the DCGL_W level. MDA must be ≤ DCGL_W for a valid FSS measurement.",
  "alara": "ALARA Dose Optimization Calculator. Estimates worker dose (person-rem) from entries across multiple work areas per 10 CFR 20.1101(b). Identifies dose-dominant tasks and recommends dose reduction via time/distance/shielding (TDS) optimization.",
  "waste-class": "LLW Waste Classification Calculator. Applies 10 CFR 61.55 sum-of-fractions method across multiple radionuclides to determine Class A/B/C/GTCC classification.",
  "decay-storage": "Radioactive Decay-in-Storage Calculator. Calculates the time required for LLW to decay below disposal exemption thresholds (10 CFR 20, Appendix B) or change waste class.",
  "radiation-shielding": "Radiation Shielding Calculator. Computes required shielding thickness (concrete, lead, steel, or PE) to reduce dose rate at a point to ALARA or regulatory dose limit.",
  "dose-rate-stay-time": "Dose Rate & Stay Time Calculator. Calculates maximum stay time in a radiation area (10 CFR 20.1201 occupational limit: 5 rem/yr, or 100 mrem in any hour for a radiation area) and annual dose projection.",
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
  const { calculator, inputs, outputs } = req.body as {
    calculator: string;
    inputs: Record<string, unknown>;
    outputs: Record<string, unknown>;
  };

  if (!calculator || !outputs) {
    return res.status(400).json({ error: "calculator and outputs are required" });
  }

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

  if (!OPENAI_KEY) {
    return res.json({
      summary: "AI interpretation unavailable — no API key configured.",
      findings: [{
        severity: "info",
        title: "API key not configured",
        body: "Set OPENAI_API_KEY to enable AI nuclear result interpretation.",
      }],
    });
  }

  try {
    const aiRes = await fetchWithTimeout(`${OPENAI_BASE}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({
        model: "gpt-4o",
        temperature: 0.10,
        max_tokens: 900,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: userMsg },
        ],
      }),
    }, 25_000);

    if (!aiRes.ok) {
      const err = await aiRes.text();
      console.error("[NuclearAI] OpenAI error:", err);
      return res.status(502).json({ error: "AI service error" });
    }

    const json = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(content);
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
