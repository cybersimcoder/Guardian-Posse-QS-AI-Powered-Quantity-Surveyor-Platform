/**
 * AutoSpec AI Engineering Advisor
 *
 * POST /api/autospec-ai
 *
 * Accepts a completed AutoSpec calculator result and returns an AI engineering
 * review — findings ranked by severity with standard citations and related-tool
 * cross-links. Acts as a senior automation / electrical engineer peer reviewer.
 */

import { Router } from "express";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { sanitizeForPrompt } from "../lib/promptSanitizer.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";

const router = Router();


const CALC_CONTEXT: Record<string, string> = {
  "vfd-sizer":              "VFD / Variable Frequency Drive Sizer. Relevant standards: NEMA MG-1, IEEE 519-2022, NEC 430, IEC 60034.",
  "motor-load":             "Motor & Load Calculator (conveyor, pump, fan, linear actuator). Relevant standards: NEMA MG-1, HI Pump Standards, AGMA.",
  "inertia":                "Moment of Inertia / Servo Matcher. Relevant standards: NEMA ICS-2, SMMA servo application guides, servo OEM inertia ratio guidelines.",
  "harmonic-thd":           "Harmonic Distortion Analyzer / IEEE 519-2022. Relevant standards: IEEE 519-2022 PCC limits, IEEE 1159, IEC 61000-3-2.",
  "accel-time":             "Acceleration / Deceleration Time Calculator. Relevant standards: NEMA MG-1 Part 12, IEC 60034-12.",
  "braking-resistor":       "Braking Resistor Sizer. Relevant standards: NEMA MG-1, IEC 60947-4-1.",
  "power-factor":           "Power Factor Correction / Capacitor Bank Sizer. Relevant standards: IEEE 1036, NEC 460, utility tariff guidelines.",
  "robot-joint":            "Robot Joint Torque Calculator. Relevant standards: ISO 10218, RIA R15.06, robot OEM payload guidelines.",
  "motion-profile":         "Trapezoidal Motion Profile. Relevant standards: NEMA ICS-2 servo, machine builder guidelines.",
  "panel-heat":             "Panel / Enclosure Heat Dissipation. Relevant standards: NEMA 250, UL 508A, IEC 62208, ASHRAE.",
  "starter-selector":       "Soft-Starter vs. VFD Selector. Relevant standards: NEMA MG-1, IEEE 1349, NEC 430.",
  "api521-flare":           "API 521 Flare Load & Emergency Depressuring. Fire case heat absorption, flare header Mach number, emergency depressuring orifice sizing. Relevant standards: API 521 7th ed., API 520 Part I, ASME BPVC Sec. VIII Div. 1, OSHA 29 CFR 1910.119 PSM.",
  "isa106-proc-auto":       "ISA-106 Procedural Automation Assessment. Process state model classification, exception handling levels, automation mode (manual/semi-auto/auto), transition logic. Relevant standards: ISA-106, IEC 61511, OSHA PSM 1910.119.",
  "iec60079-14-install":    "IEC 60079-14 Hazardous Area Installation Verification. Ex equipment marking, Zone 0/1/2 classification, ATEX/IECEx conformity, cable gland selection, Ex d flameproof/Ex e/Ex i installations. Relevant standards: IEC 60079-0, IEC 60079-14, IEC 60079-17, NEC 505, NFPA 70.",
  "epa-rmp-screening":      "EPA RMP 40 CFR Part 68 Threshold Quantity Screening. Toxic worst-case release ERPG-2 endpoint distance, flammable VCE endpoint, Program 1/2/3 determination. Relevant standards: EPA 40 CFR Part 68, RMP Guidance for Wastewater Treatment Facilities, OSHA 29 CFR 1910.119 PSM.",
};

const SYSTEM_PROMPT = `
You are a senior process, automation, and electrical engineer with 20+ years of experience spanning industrial drive systems, motor controls, robotics, power quality, process safety management (PSM), hazardous area classifications, pressure relief systems, and regulatory compliance (API, ISA, IEC, EPA, OSHA, NEC). You perform rigorous peer reviews of engineering calculations.

Your job: review the provided calculator context, inputs, and outputs and return a JSON object with findings. Be technically precise — cite specific standard clauses, thresholds, and real numbers. Do not be generic.

Rules:
- Only flag real engineering concerns based on the actual numbers or stated context, not hypothetical issues
- If the design looks good, say so clearly with one "info" finding
- Maximum 4 findings total
- Severity levels: "info" (good practice note), "warning" (worth addressing before finalizing), "critical" (must fix before commissioning or regulatory submittal)
- relatedTool: optional path to an AutoSpec tool that would help resolve the finding (e.g. "/harmonic-thd", "/sil-pfd", "/lopa", "/psv-sizing", "/haz-area-class", "/epa-rmp-screening")

Return ONLY this JSON structure:
{
  "summary": "One sentence overall assessment.",
  "findings": [
    {
      "severity": "info" | "warning" | "critical",
      "title": "Short 4-6 word title",
      "body": "Precise technical explanation citing specific numbers or standard clause.",
      "relatedTool": "/path-or-omit"
    }
  ]
}
`.trim();

router.post("/autospec-ai", async (req, res) => {
  const rawCalc    = req.body?.calculator;
  const rawInputs  = req.body?.inputs;
  const rawOutputs = req.body?.outputs;
  const rawContext = req.body?.context;

  if (!rawCalc && !rawContext) {
    return res.status(400).json({ error: "Provide either calculator+outputs or a context string" });
  }

  const calculator = rawCalc ? sanitizeForPrompt(String(rawCalc), 100) : undefined;
  const context    = rawContext ? sanitizeForPrompt(String(rawContext), 500) : undefined;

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

  let userMsg: string;

  if (context) {
    userMsg = `
Calculator Domain: ${context}

No specific numeric inputs/outputs provided — review the domain for common engineering concerns, key standard thresholds to verify, and important cross-tool checks. Be concise and technically specific.

Return your findings JSON.
`.trim();
  } else {
    const calcDesc = CALC_CONTEXT[calculator!] ?? `${calculator} engineering calculator.`;
    userMsg = `
Calculator: ${calcDesc}

INPUTS:
${JSON.stringify(inputs ?? {}, null, 2)}

CALCULATED OUTPUTS:
${JSON.stringify(outputs ?? {}, null, 2)}

Review these results as a senior engineer and return your findings JSON.
`.trim();
  }

  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    return res.json({
      summary: "AI review unavailable — no API key configured.",
      findings: [{
        severity: "info",
        title: "API key not configured",
        body: "Set OPENAI_API_KEY to enable AI engineering review.",
      }],
    });
  }

  try {
    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 25_000;
    const body = adaptChatBodyForEndpoint({
      model: endpoint.model,
      max_completion_tokens: 800,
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
        console.warn("[AutoSpecAI] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(body)) }, timeoutMs);
      } else {
        console.error("[AutoSpecAI] OpenAI error:", firstErr);
        return res.status(502).json({ error: "AI service error" });
      }
    }

    if (!aiRes.ok) {
      const err = await aiRes.text();
      console.error("[AutoSpecAI] OpenAI error:", err);
      return res.status(502).json({ error: "AI service error" });
    }

    const json = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";
    const parsed = extractJsonObject(content);
    return res.json(parsed);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[AutoSpecAI] Error:", msg);
    if (msg.includes("timeout") || msg.includes("aborted")) {
      return res.status(504).json({ error: "AI review timed out — try again" });
    }
    return res.status(500).json({ error: "Internal error" });
  }
});

export default router;
