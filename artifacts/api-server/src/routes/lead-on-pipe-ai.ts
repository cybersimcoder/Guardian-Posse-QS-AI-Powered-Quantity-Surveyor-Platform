/**
 * Lead-on-Pipe AI Engineering Reviewer
 *
 * POST /api/lead-on-pipe-ai
 * Body: { mode: "pipe" | "pump", inputs: {...}, results: {...} }
 *
 * Sends the deterministic ASME B31.1 / API 610 / MSS SP-58 result to
 * Grok-4 Fast (with GPT-4o fallback) for an engineering review in plain regulator
 * language. The numbers are unchanged — this is a second-opinion narrative.
 *
 * Public route (matches blog-ask / nda-isotope-id) — calculator is unauth'd.
 */
import { Router } from "express";
import { chatWithFallback } from "../lib/aiClient.js";
import { sanitizeAiInput, PromptInjectionError, sanitizeForPrompt } from "../lib/promptSanitizer.js";

const router = Router();

interface ReviewFinding {
  severity: "info" | "warning" | "critical";
  title: string;
  body: string;
}
interface ReviewResult {
  summary:    string;
  findings:   ReviewFinding[];
  nextSteps:  string[];
}

const SYSTEM_PROMPT = `
You are a senior piping / structural / Health-Physics shielding engineer with 25+ years on NRC-licensed nuclear D&D and operating-plant lead-shielding installs. You review proposed lead-shielding load cases against ASME B31.1 sustained-stress, ASME B31.1 Table 121.5 spans, MSS SP-58 hanger allowables, ASCE 7-22 §13.3 seismic, and concrete-anchor capacity (ICC-ES ESR-1917 / ESR-3814 family).

You are reviewing a result from a deterministic calculator. The numbers are correct; your job is the engineering interpretation. Speak directly to the responsible engineer — not the layman. Cite specific code clauses where they bear on a finding.

Severity levels:
- "info":     Engineering note, good practice, or efficiency suggestion (no required action)
- "warning":  Margin concern, weak assumption, or a load case the calc did not cover that should be checked
- "critical": Code-violation, life-safety risk, or item that will fail a vendor / regulator review as currently designed

Specific things to look at every time:
- Stress utilization: green if < 0.7, watch if 0.7-0.9, hot at 0.9-1.0, fail > 1.0
- Per-hanger load vs rod cap: is rod sized with margin? trapeze needed?
- Deflection: L/240 is industrial baseline; L/360 if instrument piping or sag-sensitive insulation
- Continuous vs simply-supported moment factor (8 vs 10) — when assumption changes margins
- Seismic Fp adds to vertical static; transverse bracing per MSS SP-127 needed if Fp / Wp > 0.1
- Concrete anchor: edge distance, embedment, cracked vs uncracked concrete (cracked = ~0.5×) — and if anchor is in seismic-design-category D/E/F, ICC-ES often forces 0.75× reduction
- API 610 nozzles: vendor-specific allowables can be 1.0×, 1.7×, or 2.0× Table 5 — never assume vendor multiplier without data sheet
- Lead vs lead-composite (LeadX / MarShield) density variance can shift weight ±15%
- Long-term creep: lead has cold-flow under sustained load; verify retention method (banding, jacket, formed half-rounds)

Return ONLY this JSON:
{
  "summary": "1–2 sentences. Headline engineering verdict.",
  "findings": [
    { "severity": "info|warning|critical", "title": "≤7 word title", "body": "1–3 sentences with specific numbers and code cites where relevant." }
  ],
  "nextSteps": ["concrete next-step actions for the engineer, ≤6 items"]
}

Maximum 5 findings, maximum 6 next steps. Quote specific numbers from the inputs/results — do not be generic.
`.trim();

router.post("/lead-on-pipe-ai", async (req, res) => {
  // ── Strict shape validation (no silent coercion) ───────────────────────────
  const rawMode = req.body?.mode;
  if (rawMode !== "pipe" && rawMode !== "pump") {
    return res.status(400).json({ error: "mode must be 'pipe' or 'pump'" });
  }
  const mode: "pipe" | "pump" = rawMode;

  const inputs  = req.body?.inputs;
  const results = req.body?.results;
  const isPlainObject = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (!isPlainObject(inputs) || !isPlainObject(results)) {
    return res.status(400).json({ error: "inputs and results must be plain objects" });
  }

  // ── Recursive sanitize + injection-detect on every string in the payload ──
  // Numerics, booleans, null pass through unchanged. Arrays of primitives
  // allowed (mapped element-wise). Nested objects recursed. Depth-capped to
  // prevent pathological payloads. Throws PromptInjectionError on first hit.
  const MAX_DEPTH = 6;
  function deepSanitize(value: unknown, fieldPath: string, depth = 0): unknown {
    if (depth > MAX_DEPTH) return null;
    if (value === null || value === undefined) return value;
    if (typeof value === "number" || typeof value === "boolean") return value;
    if (typeof value === "string") {
      // Empty / very short strings: just sanitize for control chars
      if (value.length === 0) return value;
      // Run full injection detection on every meaningful string field
      return sanitizeAiInput(value, fieldPath, 240);
    }
    if (Array.isArray(value)) {
      return value.slice(0, 50).map((v, i) => deepSanitize(v, `${fieldPath}[${i}]`, depth + 1));
    }
    if (typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        const safeKey = sanitizeForPrompt(k, 80);
        out[safeKey] = deepSanitize(v, `${fieldPath}.${safeKey}`, depth + 1);
      }
      return out;
    }
    return null; // functions, symbols, etc.
  }

  // Free-text field-notes context — runs through same sanitizer
  const rawContext = req.body?.context;
  let context = "";
  let safeInputs: Record<string, unknown>;
  let safeResults: Record<string, unknown>;
  try {
    if (typeof rawContext === "string" && rawContext.trim()) {
      context = sanitizeAiInput(rawContext, "context", 600);
    }
    safeInputs  = deepSanitize(inputs,  "inputs")  as Record<string, unknown>;
    safeResults = deepSanitize(results, "results") as Record<string, unknown>;
  } catch (e) {
    if (e instanceof PromptInjectionError) {
      return res.status(400).json({ error: `Rejected ${e.fieldName} (${e.attackType}). Use plain descriptive text only.` });
    }
    throw e;
  }

  const userMsg = `
LEAD-SHIELDING LOAD CASE REVIEW · MODE = ${mode.toUpperCase()}
${context ? `\nFIELD CONTEXT: ${context}\n` : ""}
INPUTS:
${JSON.stringify(safeInputs, null, 2)}

CALCULATED RESULTS:
${JSON.stringify(safeResults, null, 2)}

Review this design. Identify margin concerns, missing checks, and the next concrete actions before the lead goes up.
`.trim();

  try {
    const result = await chatWithFallback<ReviewResult>(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userMsg },
      ],
      // grok-4-fast (xAI Grok-4 Fast via OpenRouter) is what we actually run
      // here — full grok-4 has been observed to hang upstream at OpenRouter
      // for >60 s, which makes the edge proxy return its own HTML 5xx page.
      // grok-4-fast answers in ~2-5 s with the same reasoning quality for
      // bounded engineering review prompts. GPT-4o stays as the fallback.
      "grok-fast",
      "openai",
      // 50 s total budget: primary 22 s, fallback ≥ 28 s. Both stay under
      // the ~60 s edge-proxy cutoff so timeouts always return JSON, not HTML.
      { jsonMode: true, temperature: 0.1, maxTokens: 1100, timeoutMs: 50_000, primaryTimeoutMs: 22_000 },
    );

    if (!result.json) {
      return res.status(502).json({ error: "AI returned non-JSON", raw: result.content.slice(0, 240) });
    }
    const j = result.json as Partial<ReviewResult>;
    const safe: ReviewResult = {
      summary: String(j.summary ?? "").slice(0, 600) || "AI did not return a summary.",
      findings: Array.isArray(j.findings)
        ? j.findings.slice(0, 5).map(f => ({
            severity: f?.severity === "critical" || f?.severity === "warning" ? f.severity : "info",
            title:    String(f?.title ?? "").slice(0, 100) || "Note",
            body:     String(f?.body  ?? "").slice(0, 700),
          }))
        : [],
      nextSteps: Array.isArray(j.nextSteps)
        ? j.nextSteps.filter(s => typeof s === "string").slice(0, 6).map(s => s.slice(0, 300))
        : [],
    };
    return res.json({ ...safe, provider: result.provider, model: result.model });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Lead-on-Pipe AI]", msg);
    if (msg.includes("timed out")) return res.status(504).json({ error: "AI request timed out — retry" });
    if (msg.includes("no API key")) return res.status(503).json({ error: "AI provider not configured" });
    return res.status(500).json({ error: "Internal AI error" });
  }
});

export default router;
