/**
 * Vision Question Route — Natural Language QS Interface
 *
 * POST /api/qs/ask
 *   Accepts a plain-English construction quantity question + optional photo context,
 *   parses intent via GPT-4o, selects appropriate vision analysis parameters,
 *   runs the four-agent consensus, and returns a structured answer with evidence.
 *
 * This closes the loop described in the meta-prompt:
 *   "How many cable tray hangers are installed in Building 1, Wing A?"
 *   → NLP parses intent (count, cable_tray_hanger, B1/Wing A)
 *   → vision agents analyse the photo
 *   → consensus answer returned with confidence + Sovereign 144 hash
 */

import { Router } from "express";
import { analyzeImageWithTriad } from "../lib/visionAnalysis.js";
import { sanitizeAiInput, PromptInjectionError } from "../lib/promptSanitizer.js";
import { resolveOpenAICompatEndpoint, adaptChatBodyForEndpoint, resolveLocalTimeoutMs } from "../lib/localAiConfig.js";

const router = Router();

// ── Intent extraction ─────────────────────────────────────────────────────────
interface ParsedIntent {
  target_item:   string;
  category:      "count" | "linear" | "area" | "volume" | "percentage";
  location?:     string;
  time_range?:   string;
  is_comparison: boolean;
  summary:       string;
}

async function parseQuestionIntent(question: string): Promise<ParsedIntent> {
  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    // Fallback: naive keyword extraction
    const q = question.toLowerCase();
    const category =
      q.includes("linear") || q.includes("footage") || q.includes("length") || q.includes("feet") || q.includes("meter") ? "linear"
      : q.includes("sq ft") || q.includes("square") || q.includes("area") || q.includes("coverage") ? "area"
      : q.includes("percent") || q.includes("complete") || q.includes("progress") ? "percentage"
      : q.includes("cubic") || q.includes("volume") || q.includes("gallon") ? "volume"
      : "count";
    return {
      target_item:   question,
      category,
      is_comparison: q.includes("since") || q.includes("new") || q.includes("change"),
      summary:       question,
    };
  }

  const systemPrompt = `You are a construction quantity surveying NLP parser.
Given a question about a construction site, extract:
- target_item: the physical item to count or measure (e.g. "cable tray hangers", "light fixtures", "sprinkler heads")
- category: one of "count" | "linear" | "area" | "volume" | "percentage"
  • count = individual items (fixtures, hangers, bolts, etc.)
  • linear = length-based (cable runs, conduit, pipe, ductwork)
  • area = surface coverage (drywall, flooring, tiles)
  • volume = cubic quantities (concrete, fill)
  • percentage = completion status
- location: building/wing/floor if mentioned (e.g. "Building 1, Wing A, Level 2")
- time_range: if asking about a specific period (e.g. "since March 3", "last week")
- is_comparison: true if comparing two time periods or states
- summary: a concise restatement of what to look for in the image

Return JSON only, no prose:
{"target_item":"...","category":"count","location":"...","time_range":"...","is_comparison":false,"summary":"..."}`;

  try {
    const res = await fetch(`${endpoint.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${endpoint.apiKey}` },
      body: JSON.stringify(adaptChatBodyForEndpoint({
        model: endpoint.model,
        max_completion_tokens: 300,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: `Question: "${question}"` },
        ],
      }, endpoint)),
      signal: AbortSignal.timeout(endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 15_000),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data    = await res.json() as any;
    const raw     = data?.choices?.[0]?.message?.content ?? "";
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    return JSON.parse(cleaned) as ParsedIntent;
  } catch (err) {
    console.warn("[VisionQ] Intent parse failed:", err);
    return {
      target_item:   question,
      category:      "count",
      is_comparison: false,
      summary:       question,
    };
  }
}

// ── Main route ────────────────────────────────────────────────────────────────
router.post("/qs/ask", async (req, res) => {
  const {
    question,
    photo_url,
    photo_urls,
    project_id,
    is_panorama = false,
  } = req.body as {
    question:     string;
    photo_url?:   string;
    photo_urls?:  string[];
    project_id?:  number;
    is_panorama?: boolean;
  };

  if (!question?.trim()) {
    return res.status(400).json({ error: "question is required" });
  }

  // ── Sanitize user question before passing to AI ──────────────────────────────
  let safeQuestion: string;
  try {
    safeQuestion = sanitizeAiInput(question, "question", 1_000);
  } catch (err) {
    if (err instanceof PromptInjectionError) {
      console.warn(JSON.stringify({
        ts: new Date().toISOString(), type: "PROMPT_INJECTION_BLOCKED",
        route: "vision-question", field: err.fieldName, attackType: err.attackType,
      }));
      return res.status(400).json({ error: "Input contains disallowed content." });
    }
    return res.status(400).json({ error: "Invalid input." });
  }

  const imageUrls = photo_urls?.length
    ? photo_urls
    : photo_url
    ? [photo_url]
    : [];

  const t0 = Date.now();

  try {
    // Step 1: parse intent
    const intent = await parseQuestionIntent(safeQuestion);

    // Step 2: if no photo provided, return an intent-only response
    if (imageUrls.length === 0) {
      return res.json({
        question: safeQuestion,
        intent,
        answer: null,
        message: "Question parsed — please attach one or more photos to run vision analysis.",
        processing_time_ms: Date.now() - t0,
      });
    }

    // Step 3: run vision analysis on each photo and aggregate
    const photoResults = await Promise.all(
      imageUrls.map(url =>
        analyzeImageWithTriad(url, intent.target_item, intent.category, is_panorama)
          .catch(err => {
            console.warn(`[VisionQ] Analysis failed for ${url}:`, err);
            return null;
          })
      )
    );

    const valid = photoResults.filter(Boolean) as Awaited<ReturnType<typeof analyzeImageWithTriad>>[];

    if (valid.length === 0) {
      return res.status(502).json({
        question: safeQuestion,
        intent,
        answer: null,
        error: "Vision analysis failed for all provided photos. Check agent connectivity.",
        processing_time_ms: Date.now() - t0,
      });
    }

    // Step 4: aggregate across multiple photos if provided
    // For percentage/area/volume categories, average rather than sum across photos
    const isAveragingCategory = intent.category === "percentage" || intent.category === "area" || intent.category === "volume";
    const totalValue = isAveragingCategory
      ? Math.round((valid.reduce((sum, r) => sum + r.value, 0) / valid.length) * 10) / 10
      : Math.round(valid.reduce((sum, r) => sum + r.value, 0) * 10) / 10;
    const avgConf    = valid.reduce((sum, r) => sum + r.confidence, 0) / valid.length;
    const allFlags   = [...new Set(valid.flatMap(r => r.flags))].filter(Boolean);

    // Use first result's hash if single photo, else create aggregate hash
    const { createHash } = await import("crypto");
    const aggHash = valid.length === 1
      ? valid[0].sovereign144Hash
      : "S144-AGG-" + createHash("sha256")
          .update(JSON.stringify({ totalValue, question: safeQuestion, photoCount: valid.length }))
          .digest("hex").toUpperCase().slice(0, 32);

    const overallAgreement = valid.every(r => r.agreementLevel === "UNANIMOUS") ? "UNANIMOUS"
      : valid.every(r => r.agreementLevel !== "DISPUTED") ? "STRONG"
      : valid.some(r => r.agreementLevel === "DISPUTED") ? "DISPUTED"
      : "MODERATE";

    // Step 5: generate human-readable answer
    const unitLabel  = valid[0].unit;
    const answerText = imageUrls.length > 1
      ? `Across ${valid.length} photo${valid.length > 1 ? "s" : ""}, a total of **${totalValue} ${unitLabel}** of ${intent.target_item} detected${intent.location ? ` in ${intent.location}` : ""}. Consensus confidence: ${Math.round(avgConf * 100)}% (${overallAgreement}).`
      : `Detected **${totalValue} ${unitLabel}** of ${intent.target_item}${intent.location ? ` in ${intent.location}` : ""}. Consensus: ${overallAgreement} at ${Math.round(avgConf * 100)}% confidence.`;

    return res.json({
      question: safeQuestion,
      intent,
      answer: {
        value:            totalValue,
        unit:             unitLabel,
        text:             answerText,
        confidence:       Math.round(avgConf * 100) / 100,
        agreement_level:  overallAgreement,
        sovereign_144:    aggHash,
        photo_count:      valid.length,
        flags:            allFlags,
        per_photo:        valid.map((r, i) => ({
          photo_url:      imageUrls[i],
          value:          r.value,
          unit:           r.unit,
          confidence:     r.confidence,
          agreement:      r.agreementLevel,
          mean:           r.mean,
          median:         r.median,
          std_dev:        r.stdDev,
          flags:          r.flags,
          agents:         r.agents.map(a => ({
            name:         a.agentName,
            model:        a.model,
            value:        a.value,
            confidence:   a.confidence,
            reasoning:    a.reasoning,
            flags:        a.flags,
          })),
        })),
      },
      processing_time_ms: Date.now() - t0,
    });
  } catch (err) {
    console.error("[VisionQ] Unexpected error:", err);
    return res.status(500).json({
      question: safeQuestion,
      error: "Internal error during vision analysis",
      processing_time_ms: Date.now() - t0,
    });
  }
});

// Suggested questions for a project (used by the UI to populate examples)
router.get("/qs/suggested-questions", (_req, res) => {
  res.json({
    questions: [
      "How many radiation warning signs are visible in this area?",
      "Are there any missing CAUTION RADIOACTIVE MATERIAL postings?",
      "Count all fume hoods and biological safety cabinets visible.",
      "What is the decontamination completion percentage for this room?",
      "Are there any unmarked or improperly labelled containers visible?",
      "How many linear feet of contaminated piping are visible?",
      "Count all survey unit boundary markers in this corridor.",
      "Are there MARSSIM non-conformances visible — missing labels, improper decon, unsecured material?",
      "What large equipment items remain for removal in this room?",
      "Estimate the square footage of floor area that has been decontaminated.",
      "Are radiation area boundaries and roping clearly established?",
      "Count all survey point markers (flags or stickers) visible in this scan.",
    ],
  });
});

export default router;
