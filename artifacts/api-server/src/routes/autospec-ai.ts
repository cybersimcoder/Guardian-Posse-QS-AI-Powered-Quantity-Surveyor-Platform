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

const router = Router();

const OPENAI_BASE = "https://api.openai.com/v1";
const OPENAI_KEY  = process.env.OPENAI_API_KEY ?? "";

const CALC_CONTEXT: Record<string, string> = {
  "vfd-sizer":         "VFD / Variable Frequency Drive Sizer. Relevant standards: NEMA MG-1, IEEE 519-2022, NEC 430, IEC 60034.",
  "motor-load":        "Motor & Load Calculator (conveyor, pump, fan, linear actuator). Relevant standards: NEMA MG-1, HI Pump Standards, AGMA.",
  "inertia":           "Moment of Inertia / Servo Matcher. Relevant standards: NEMA ICS-2, SMMA servo application guides, servo OEM inertia ratio guidelines.",
  "harmonic-thd":      "Harmonic Distortion Analyzer / IEEE 519-2022. Relevant standards: IEEE 519-2022 PCC limits, IEEE 1159, IEC 61000-3-2.",
  "accel-time":        "Acceleration / Deceleration Time Calculator. Relevant standards: NEMA MG-1 Part 12, IEC 60034-12.",
  "braking-resistor":  "Braking Resistor Sizer. Relevant standards: NEMA MG-1, IEC 60947-4-1.",
  "power-factor":      "Power Factor Correction / Capacitor Bank Sizer. Relevant standards: IEEE 1036, NEC 460, utility tariff guidelines.",
  "robot-joint":       "Robot Joint Torque Calculator. Relevant standards: ISO 10218, RIA R15.06, robot OEM payload guidelines.",
  "motion-profile":    "Trapezoidal Motion Profile. Relevant standards: NEMA ICS-2 servo, machine builder guidelines.",
  "panel-heat":        "Panel / Enclosure Heat Dissipation. Relevant standards: NEMA 250, UL 508A, IEC 62208, ASHRAE.",
  "starter-selector":  "Soft-Starter vs. VFD Selector. Relevant standards: NEMA MG-1, IEEE 1349, NEC 430.",
};

const SYSTEM_PROMPT = `
You are a senior automation and electrical engineer with 20+ years of experience in industrial drive systems, motor controls, robotics, and power quality. You perform rigorous peer reviews of engineering calculations.

Your job: review the provided calculator inputs and outputs and return a JSON object with findings. Be technically precise — cite specific standard clauses, thresholds, and real numbers from the inputs/outputs. Do not be generic.

Rules:
- Only flag real engineering concerns based on the actual numbers, not hypothetical issues
- If the design looks good, say so clearly with one "info" finding
- Maximum 4 findings total
- Severity levels: "info" (good practice note), "warning" (worth addressing before finalizing), "critical" (must fix before commissioning)
- relatedTool: optional path to an AutoSpec tool that would help resolve the finding (e.g. "/harmonic-thd", "/inertia", "/braking-resistor", "/panel-heat")

Return ONLY this JSON structure:
{
  "summary": "One sentence overall assessment.",
  "findings": [
    {
      "severity": "info" | "warning" | "critical",
      "title": "Short 4-6 word title",
      "body": "Precise technical explanation citing specific numbers from the inputs/outputs and the relevant standard clause.",
      "relatedTool": "/path-or-omit"
    }
  ]
}
`.trim();

router.post("/api/autospec-ai", async (req, res) => {
  const { calculator, inputs, outputs } = req.body as {
    calculator: string;
    inputs: Record<string, unknown>;
    outputs: Record<string, unknown>;
  };

  if (!calculator || !outputs) {
    return res.status(400).json({ error: "calculator and outputs are required" });
  }

  const context = CALC_CONTEXT[calculator] ?? `${calculator} engineering calculator.`;

  const userMsg = `
Calculator: ${context}

INPUTS:
${JSON.stringify(inputs, null, 2)}

CALCULATED OUTPUTS:
${JSON.stringify(outputs, null, 2)}

Review these results as a senior engineer and return your findings JSON.
`.trim();

  if (!OPENAI_KEY) {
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
    const aiRes = await fetchWithTimeout(`${OPENAI_BASE}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({
        model: "gpt-4o",
        temperature: 0.15,
        max_tokens: 800,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: userMsg },
        ],
      }),
    }, 25_000);

    if (!aiRes.ok) {
      const err = await aiRes.text();
      console.error("[AutoSpecAI] OpenAI error:", err);
      return res.status(502).json({ error: "AI service error" });
    }

    const json = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
    const content = json.choices?.[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(content);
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
