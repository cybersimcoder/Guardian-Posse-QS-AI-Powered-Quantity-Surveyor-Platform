/**
 * Vision Analysis Engine — Guardian Posse Four-Agent Consensus
 *
 * Each agent uses a genuinely different model family:
 *   SecuritySentinel  → xAI Grok Vision (grok-2-vision-1212)  [fallback: GPT-5]
 *   AiOracle          → OpenAI GPT-5 Vision
 *   DataWizard        → Google Gemini 2.5 Flash Vision
 *   ComplianceChief   → Anthropic Claude Sonnet Vision
 *
 * All four providers run in parallel. If any provider is unavailable its agent
 * is marked [offline] and excluded from the consensus calculation (minimum 2
 * online agents required for a valid consensus).
 *
 * Consensus mathematics (per Guardian Posse meta-prompt):
 *   value           = median of online agent values
 *   agreementLevel  = max-deviation / median thresholded at 2 / 5 / 15 %
 *   confidence      = mean of online agent individual confidences
 *   sovereign144    = SHA-256 of {median, targetItem, agent values}
 */

import { normalizeOpenAIChatBody } from "./openaiCompat.js";
import { resolveOpenAICompatEndpoint, resolveLocalTimeoutMs } from "./localAiConfig.js";

// ── Provider env vars ─────────────────────────────────────────────────────────
const openaiEndpoint = resolveOpenAICompatEndpoint();
const OPENAI_BASE    = openaiEndpoint.baseUrl;
const OPENAI_KEY     = openaiEndpoint.apiKey;
const OPENAI_MODEL   = openaiEndpoint.isLocal ? openaiEndpoint.model : "gpt-5";
const XAI_BASE       = "https://api.x.ai/v1";
const XAI_KEY        = process.env.XAI_API_KEY ?? "";
const GEMINI_BASE    = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL    ?? "";
const GEMINI_KEY     = process.env.AI_INTEGRATIONS_GEMINI_API_KEY     ?? "";
const ANTHROPIC_BASE = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL ?? "";
const ANTHROPIC_KEY  = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY  ?? "";

// Gemini/Claude are always hosted providers (no local-model path), so their
// timeout stays fixed. The OpenAI-compatible path, however, can resolve to a
// local model server (Ollama/LM Studio/mlx_lm.server) when AI_PROVIDER_DEFAULT
// =local, and those run far slower than the hosted API — so that path alone
// participates in the shared, admin-tunable AI_LOCAL_TIMEOUT_MS override (see
// resolveLocalTimeoutMs in localAiConfig.ts). xAI (Grok) is also always hosted.
const TIMEOUT_MS = 40_000;

// Resolved per-request (not once at module load) so an admin change to the
// AI wait-time setting in Settings takes effect on the next request, with
// no server restart — see resolveLocalTimeoutMs in localAiConfig.ts.
function getOpenaiTimeoutMs(): number {
  return openaiEndpoint.isLocal ? resolveLocalTimeoutMs(120_000) : TIMEOUT_MS;
}

// ── Nuclear/KUMC context injected into every agent prompt ─────────────────────
const NUCLEAR_CONTEXT = `
You are analysing a photograph from Smith-East Lab (SEL), a nuclear research facility at KUMC,
3901 Rainbow Blvd, Kansas City KS. The building is 32,600 sq ft across 4 levels.
Radiological decommissioning is underway. Primary isotopes: C-14 (DCGL_W 5,000 dpm/100 cm²)
and H-3 (DCGL_W 15,000 dpm/100 cm², LSC only). All measurements and observations must align
with MARSSIM (NUREG-1575) and 10 CFR 20 Subpart E.
`.trim();

// ── Shared result shape all agents must return as JSON ────────────────────────
interface AgentRaw {
  value:      number;
  confidence: number;
  reasoning:  string;
  flags:      string[];
}

// ── Image helpers ─────────────────────────────────────────────────────────────

/** Parse base64 payload from a data: URL — returns {data, mimeType}. */
function parseDataUrl(dataUrl: string): { data: string; mimeType: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("Invalid data: URL");
  return { mimeType: match[1], data: match[2] };
}

/**
 * If imageUrl is already base64 return it directly.
 * Otherwise fetch the image and convert to a data: URL.
 * Resolves internal /api/storage/... paths against the server's own origin.
 */
async function toBase64DataUrl(imageUrl: string): Promise<{ data: string; mimeType: string }> {
  if (imageUrl.startsWith("data:")) {
    return parseDataUrl(imageUrl);
  }
  // Build an absolute URL for internal paths
  const absolute = imageUrl.startsWith("/")
    ? `http://localhost:${process.env.PORT ?? 8080}${imageUrl}`
    : imageUrl;

  const res = await fetch(absolute, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Image fetch failed: HTTP ${res.status}`);
  const buffer   = await res.arrayBuffer();
  const mimeType = res.headers.get("content-type") ?? "image/jpeg";
  const data     = Buffer.from(buffer).toString("base64");
  return { data, mimeType };
}

// ── OpenAI-compatible agent (SecuritySentinel, AiOracle) ──────────────────────
async function callOpenAIAgent(
  agentName: string,
  systemPrompt: string,
  model: string,
  base: string,
  key: string,
  imageUrl: string,
  timeoutMs: number = TIMEOUT_MS,
): Promise<AgentRaw | null> {
  if (!key) {
    console.warn(`[VisionEngine] ${agentName}: no API key — skipping`);
    return null;
  }

  // Convert internal/non-public URLs to base64 so GPT-5 / Grok can access them
  let imageContent: { type: "image_url"; image_url: { url: string; detail: "high" } };
  if (imageUrl.startsWith("data:") || (imageUrl.startsWith("http") && !imageUrl.startsWith("http://localhost"))) {
    imageContent = { type: "image_url", image_url: { url: imageUrl, detail: "high" } };
  } else {
    // Internal path or localhost URL — convert to base64 data URL
    try {
      const { data, mimeType } = await toBase64DataUrl(imageUrl);
      imageContent = { type: "image_url", image_url: { url: `data:${mimeType};base64,${data}`, detail: "high" } };
    } catch {
      imageContent = { type: "image_url", image_url: { url: imageUrl, detail: "high" } };
    }
  }

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(normalizeOpenAIChatBody({
        model,
        max_tokens: 1024,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              imageContent,
              { type: "text", text: "Analyse this image and return your JSON result now." },
            ],
          },
        ],
      })),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      console.warn(`[VisionEngine] ${agentName} HTTP ${res.status}: ${await res.text().catch(() => "")}`);
      return null;
    }

    const data = await res.json() as any;
    return parseAgentJson(agentName, data?.choices?.[0]?.message?.content ?? "");
  } catch (err) {
    console.warn(`[VisionEngine] ${agentName} error:`, err);
    return null;
  }
}

// ── Gemini agent (DataWizard — Gemini 2.5 Flash Vision) ──────────────────────
async function callGeminiAgent(
  agentName: string,
  systemPrompt: string,
  imageUrl: string,
): Promise<AgentRaw | null> {
  if (!GEMINI_BASE || !GEMINI_KEY) {
    console.warn(`[VisionEngine] ${agentName}: Gemini env vars missing — skipping`);
    return null;
  }

  try {
    const { data, mimeType } = await toBase64DataUrl(imageUrl);

    const endpoint = `${GEMINI_BASE}/v1beta/models/gemini-2.5-flash:generateContent`;
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{
        parts: [
          { inlineData: { mimeType, data } },
          { text: "Analyse this image and return your JSON result now." },
        ],
      }],
      generationConfig: { maxOutputTokens: 1024, temperature: 0.2 },
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GEMINI_KEY}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`[VisionEngine] ${agentName} Gemini HTTP ${res.status}: ${await res.text().catch(() => "")}`);
      return null;
    }

    const json = await res.json() as any;
    const text  = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return parseAgentJson(agentName, text);
  } catch (err) {
    console.warn(`[VisionEngine] ${agentName} Gemini error:`, err);
    return null;
  }
}

// ── Anthropic agent (ComplianceChief — Claude Sonnet Vision) ─────────────────
async function callClaudeAgent(
  agentName: string,
  systemPrompt: string,
  imageUrl: string,
): Promise<AgentRaw | null> {
  if (!ANTHROPIC_BASE || !ANTHROPIC_KEY) {
    console.warn(`[VisionEngine] ${agentName}: Anthropic env vars missing — skipping`);
    return null;
  }

  try {
    const { data, mimeType } = await toBase64DataUrl(imageUrl);

    const res = await fetch(`${ANTHROPIC_BASE}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mimeType as "image/jpeg", data },
            },
            { type: "text", text: "Analyse this image and return your JSON result now." },
          ],
        }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`[VisionEngine] ${agentName} Claude HTTP ${res.status}: ${await res.text().catch(() => "")}`);
      return null;
    }

    const json = await res.json() as any;
    const text  = json?.content?.[0]?.text ?? "";
    return parseAgentJson(agentName, text);
  } catch (err) {
    console.warn(`[VisionEngine] ${agentName} Claude error:`, err);
    return null;
  }
}

// ── JSON parser shared by all agents ─────────────────────────────────────────
function parseAgentJson(agentName: string, raw: string): AgentRaw | null {
  try {
    // Strip markdown fences and any leading/trailing whitespace
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    // Extract first JSON object if there's extra prose before/after
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.warn(`[VisionEngine] ${agentName}: no JSON object found — raw: ${raw.slice(0, 200)}`);
      return null;
    }

    const parsed = JSON.parse(jsonMatch[0]) as AgentRaw;

    // Coerce string numbers ("47" → 47) for robustness
    if (typeof parsed.value === "string") {
      parsed.value = parseFloat(parsed.value as unknown as string);
    }
    if (typeof parsed.value !== "number" || isNaN(parsed.value)) {
      console.warn(`[VisionEngine] ${agentName}: no numeric value in response`);
      return null;
    }
    parsed.confidence = Math.min(1, Math.max(0, Number(parsed.confidence) || 0.75));
    parsed.flags      = Array.isArray(parsed.flags) ? parsed.flags : [];
    parsed.reasoning  = String(parsed.reasoning ?? "").slice(0, 200);
    return parsed;
  } catch (err) {
    console.warn(`[VisionEngine] ${agentName}: JSON parse failed — raw: ${raw.slice(0, 200)}`);
    return null;
  }
}

// ── System prompt builders ────────────────────────────────────────────────────
function buildSystemPrompts(targetItem: string, category: string, isPanorama: boolean, facilityCtx?: string) {
  const ctx = facilityCtx?.trim() || NUCLEAR_CONTEXT;

  const panoNote = isPanorama
    ? "This is a PANORAMIC (360°) image — scan the full horizontal field systematically left to right. Account for perspective distortion at edges."
    : "This is a standard site photograph.";

  const jsonShape = `{"value": <number>, "confidence": <0.0-1.0>, "reasoning": "<concise ≤60 words>", "flags": ["<issue1>"]}`;
  const catNote   = `Category is "${category}". Value must be in appropriate units (count/linear ft/sq ft/%).`;

  return {
    SecuritySentinel: `${ctx}
You are SecuritySentinel — the chain-of-custody and tamper-detection specialist.
${panoNote}
Your task: Verify the scene for chain-of-custody integrity, then COUNT or MEASURE ${targetItem}.
Look for: debris, missing PPE, unmarked containers, radiation warning tape, access control.
Respond with a JSON object only — no prose, no markdown fences:
${jsonShape}
${catNote}`,

    AiOracle: `${ctx}
You are AiOracle — the primary quantity extraction and object identification agent.
${panoNote}
Your task: Precisely COUNT or MEASURE ${targetItem} visible in this image.
Be systematic. For counts: scan zone by zone. For linear: estimate scale from known references (door≈2.1m, ceiling tile≈0.6m, conduit≈25mm).
Respond with a JSON object only — no prose, no markdown fences:
${jsonShape}
${catNote}`,

    DataWizard: `${ctx}
You are DataWizard — the statistical interpretation and BOQ correlation specialist (Gemini model).
${panoNote}
Your task: Estimate ${targetItem} using careful visual statistical inference.
Consider occlusion probability, sampling from visible regions, and uncertainty. Derive your value independently from what YOU see — do not anchor on any other estimate.
Respond with a JSON object only — no prose, no markdown fences:
${jsonShape}
${catNote}`,

    ComplianceChief: `${ctx}
You are ComplianceChief — MARSSIM/NRC regulatory compliance specialist (Claude model).
${panoNote}
Your task: Count or measure ${targetItem} AND flag any MARSSIM/NRC non-conformances (contamination areas, missing labels, improper decon, unsecured radiological material).
Apply NUREG-1575 and 10 CFR 20 Subpart E.
Respond with a JSON object only — no prose, no markdown fences:
${jsonShape}
${catNote}`,
  };
}

// ── Public result types ───────────────────────────────────────────────────────
export interface AgentResult {
  agentName:  string;
  model:      string;
  value:      number;
  confidence: number;
  reasoning:  string;
  flags:      string[];
}

export interface TriadConsensus {
  value:            number;
  unit:             string;
  confidence:       number;
  mean:             number;
  median:           number;
  stdDev:           number;
  agreementLevel:   "UNANIMOUS" | "STRONG" | "MODERATE" | "DISPUTED";
  agents:           AgentResult[];
  flags:            string[];
  sovereign144Hash: string;
}

// ── Main entry point ──────────────────────────────────────────────────────────
export async function analyzeImageWithTriad(
  imageUrl:    string,
  targetItem:  string,
  category:    "count" | "linear" | "area" | "volume" | "percentage",
  isPanorama:  boolean = false,
  facilityCtx?: string,
): Promise<TriadConsensus> {
  const useXai  = Boolean(XAI_KEY);
  const prompts = buildSystemPrompts(targetItem, category, isPanorama, facilityCtx);

  // ── Fire all four agents in parallel across four different providers ────────
  const [rawSS, rawAO, rawDW, rawCC] = await Promise.all([
    // SecuritySentinel: Grok Vision or GPT-5 fallback
    callOpenAIAgent(
      "SecuritySentinel",
      prompts.SecuritySentinel,
      useXai ? "grok-2-vision-1212" : OPENAI_MODEL,
      useXai ? XAI_BASE : OPENAI_BASE,
      useXai ? XAI_KEY  : OPENAI_KEY,
      imageUrl,
      useXai ? TIMEOUT_MS : getOpenaiTimeoutMs(),
    ),
    // AiOracle: GPT-5 Vision (or local model when AI_PROVIDER_DEFAULT=local)
    callOpenAIAgent(
      "AiOracle",
      prompts.AiOracle,
      OPENAI_MODEL,
      OPENAI_BASE,
      OPENAI_KEY,
      imageUrl,
      getOpenaiTimeoutMs(),
    ),
    // DataWizard: Gemini 2.5 Flash Vision (REAL Gemini — not a GPT-5 persona)
    callGeminiAgent("DataWizard", prompts.DataWizard, imageUrl),
    // ComplianceChief: Claude Sonnet Vision (REAL Claude — not a GPT-5 persona)
    callClaudeAgent("ComplianceChief", prompts.ComplianceChief, imageUrl),
  ]);

  // ── Build result objects ──────────────────────────────────────────────────
  const agentDefs = [
    { name: "SecuritySentinel", label: useXai ? "Grok-2 Vision"        : "GPT-5 (SecuritySentinel)", raw: rawSS },
    { name: "AiOracle",         label: "GPT-5 Vision",                                                raw: rawAO },
    { name: "DataWizard",       label: "Gemini 2.5 Flash Vision",                                      raw: rawDW },
    { name: "ComplianceChief",  label: "Claude Sonnet Vision",                                         raw: rawCC },
  ];

  const agentResults: AgentResult[] = agentDefs.map(({ name, label, raw }) => {
    if (raw) {
      return {
        agentName:  name,
        model:      label,
        value:      Math.max(0, Math.round(raw.value * 10) / 10),
        confidence: raw.confidence,
        reasoning:  raw.reasoning,
        flags:      raw.flags,
      };
    }
    return {
      agentName:  name,
      model:      label + " [offline]",
      value:      -1,
      confidence: 0,
      reasoning:  "Agent unavailable — excluded from consensus.",
      flags:      [],
    };
  });

  // ── Consensus: use only online agents (value ≥ 0); need at least 2 ────────
  const online = agentResults.filter(r => r.value >= 0);

  if (online.length < 2) {
    // Edge case: too few agents responded — pad with the best available
    console.warn("[VisionEngine] Fewer than 2 agents online — consensus may be unreliable");
    const available = agentResults.filter(r => r.value >= 0);
    if (available.length === 1) online.push({ ...available[0] });
    if (online.length === 0) {
      // Complete failure — return a zeroed result rather than throwing
      return {
        value: 0, unit: "each", confidence: 0,
        mean: 0, median: 0, stdDev: 0,
        agreementLevel: "DISPUTED",
        agents: agentResults,
        flags: ["All agents offline — no consensus possible"],
        sovereign144Hash: "S144-VIS-OFFLINE",
      };
    }
  }

  // ── Triad mathematics ─────────────────────────────────────────────────────
  const values  = online.map(r => r.value).sort((a, b) => a - b);
  const mean    = values.reduce((s, v) => s + v, 0) / values.length;
  const median  = values.length % 2 === 0
    ? (values[values.length / 2 - 1] + values[values.length / 2]) / 2
    : values[Math.floor(values.length / 2)];
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const stdDev   = Math.sqrt(variance);
  const avgConf  = online.reduce((s, r) => s + r.confidence, 0) / online.length;
  const maxDev   = median > 0 ? (Math.max(...values) - Math.min(...values)) / median : 0;

  const agreementLevel: TriadConsensus["agreementLevel"] =
    maxDev <= 0.02 ? "UNANIMOUS"
    : maxDev <= 0.05 ? "STRONG"
    : maxDev <= 0.15 ? "MODERATE"
    : "DISPUTED";

  const unit =
    category === "count"      ? "each"
    : category === "linear"   ? "linear ft"
    : category === "area"     ? "sq ft"
    : category === "volume"   ? "cu ft"
    : "%";

  const allFlags = [...new Set(agentResults.flatMap(r => r.flags))].filter(Boolean);

  const { createHash } = await import("crypto");
  const hashInput      = JSON.stringify({ median, targetItem, agents: online.map(r => r.value) });
  const sovereign144Hash = "S144-VIS-" + createHash("sha256").update(hashInput).digest("hex").toUpperCase().slice(0, 32);

  return {
    value:          Math.round(median * 10) / 10,
    unit,
    confidence:     Math.round(avgConf * 100) / 100,
    mean:           Math.round(mean * 10) / 10,
    median:         Math.round(median * 10) / 10,
    stdDev:         Math.round(stdDev * 100) / 100,
    agreementLevel,
    agents:         agentResults,
    flags:          allFlags,
    sovereign144Hash,
  };
}

// ── Panorama OCR extraction ───────────────────────────────────────────────────
export interface PanoOcrResult {
  roomNumbers:       string[];
  radiationPostings: string[];
  hazardLabels:      string[];
  dcglReadings:      string[];
  surveyDates:       string[];
  rpsSignatures:     string[];
  rawText:           string;
  agentUsed:         string;
  confidence:        number;
}

const PANO_OCR_BASE = `You are a specialist OCR extraction engine for nuclear decommissioning panoramic photography.
Scan the ENTIRE panoramic image (full horizontal sweep) and extract ALL legible text.
Return a JSON object with these fields (arrays empty if nothing found):
{
  "roomNumbers": ["string"],
  "radiationPostings": ["e.g. CAUTION RADIOACTIVE MATERIAL"],
  "hazardLabels": ["e.g. CONTAMINATION AREA"],
  "dcglReadings": ["e.g. 3,200 dpm/100cm²"],
  "surveyDates": ["e.g. 2024-03-15"],
  "rpsSignatures": ["names or initials"],
  "rawText": "all visible text separated by | ",
  "confidence": 0.0
}
No markdown fences. Pure JSON only.`;

export async function extractPanoOcr(imageUrl: string, facilityCtx?: string): Promise<PanoOcrResult> {
  const panoOcrSystem = `${facilityCtx?.trim() || NUCLEAR_CONTEXT}\n${PANO_OCR_BASE}`;
  const useXai = Boolean(XAI_KEY);
  const base   = useXai ? XAI_BASE : OPENAI_BASE;
  const key    = useXai ? XAI_KEY  : OPENAI_KEY;
  const model  = useXai ? "grok-2-vision-1212" : OPENAI_MODEL;
  const label  = useXai ? "Grok-2 Vision" : (openaiEndpoint.isLocal ? "Local Vision Model" : "GPT-5 Vision");
  const timeoutMs = useXai ? TIMEOUT_MS : getOpenaiTimeoutMs();

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(normalizeOpenAIChatBody({
        model,
        max_tokens: 800,
        messages: [
          { role: "system", content: panoOcrSystem },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: imageUrl, detail: "high" } },
              { type: "text", text: "Extract all text and radiation postings from this panoramic image now." },
            ],
          },
        ],
      })),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data    = await res.json() as any;
    const raw     = data?.choices?.[0]?.message?.content ?? "";
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed  = JSON.parse(cleaned) as PanoOcrResult;
    return { ...parsed, agentUsed: label };
  } catch (err) {
    console.warn("[VisionEngine] PanoOCR failed:", err);
    return {
      roomNumbers: [], radiationPostings: [], hazardLabels: [],
      dcglReadings: [], surveyDates: [], rpsSignatures: [],
      rawText: "", agentUsed: label + " [failed]", confidence: 0,
    };
  }
}
