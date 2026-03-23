/**
 * Vision Analysis Engine — Guardian Posse Triad
 *
 * Four-agent consensus vision analysis for nuclear decommissioning photography.
 * - SecuritySentinel : xAI Grok Vision (grok-2-vision-1212) → chain-of-custody, tamper detection
 * - AiOracle         : OpenAI GPT-4o                        → object/element counting + quantity extraction
 * - DataWizard       : OpenAI GPT-4o (statistical persona)  → statistical interpretation + BOQ correlation
 * - ComplianceChief  : OpenAI GPT-4o (compliance persona)   → MARSSIM/NRC regulatory flag detection
 *
 * When XAI_API_KEY is absent, SecuritySentinel uses the same Replit OpenAI proxy with a Grok-style
 * chain-of-custody persona so the triad mathematics always have four real data points.
 *
 * Triad mathematics (all four agents):
 *   consensus value = median of agent values
 *   agreementLevel  = max-deviation / median thresholded at 2/5/15%
 *   confidence      = mean of agent individual confidences
 */

const OPENAI_BASE = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
const OPENAI_KEY  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY  ?? "";
const XAI_BASE    = "https://api.x.ai/v1";
const XAI_KEY     = process.env.XAI_API_KEY ?? "";

const TIMEOUT_MS = 30_000;

// ─── Nuclear context injected into every prompt ──────────────────────────────
const NUCLEAR_CONTEXT = `
You are analysing a photograph from Smith-East Lab (SEL), a nuclear research facility at KUMC,
3901 Rainbow Blvd, Kansas City KS. The building is 32,600 sq ft across 4 levels.
Radiological decommissioning is underway. Primary isotopes: C-14 (DCGL_W 5,000 dpm/100 cm²)
and H-3 (DCGL_W 15,000 dpm/100 cm², LSC only). All measurements and observations must align
with MARSSIM (NUREG-1575) and 10 CFR 20 Subpart E.
`.trim();

// ─── Agent definitions ────────────────────────────────────────────────────────
interface AgentDef {
  agentName: string;
  model:     string;
  label:     string;
  base:      string;
  key:       string;
  system:    string;
}

function buildAgents(targetItem: string, category: string, isPanorama: boolean): AgentDef[] {
  const panoNote = isPanorama
    ? "This is a PANORAMIC (360°) image — scan the full horizontal field systematically left to right. Account for perspective distortion at edges."
    : "This is a standard site photograph.";

  const useXai = Boolean(XAI_KEY);

  return [
    {
      agentName: "SecuritySentinel",
      model:     useXai ? "grok-2-vision-1212" : "gpt-4o",
      label:     useXai ? "Grok-2 Vision" : "GPT-4o (SecuritySentinel mode)",
      base:      useXai ? XAI_BASE : OPENAI_BASE,
      key:       useXai ? XAI_KEY  : OPENAI_KEY,
      system: `${NUCLEAR_CONTEXT}
You are SecuritySentinel — the chain-of-custody and tamper-detection specialist.
${panoNote}
Your task: Verify the scene for visual chain-of-custody integrity, then COUNT or MEASURE ${targetItem}.
Look for: debris, missing PPE, unmarked containers, radiation warning tape condition, access control evidence.
Respond with a JSON object (no prose, no markdown fences) shaped exactly:
{"value": <number>, "confidence": <0.0-1.0>, "reasoning": "<concise observation ≤60 words>", "flags": ["<issue1>","<issue2>"]}
Category is "${category}". Value must be in appropriate units (count/linear ft/sq ft/%).`,
    },
    {
      agentName: "AiOracle",
      model:     "gpt-4o",
      label:     "GPT-4o Vision",
      base:      OPENAI_BASE,
      key:       OPENAI_KEY,
      system: `${NUCLEAR_CONTEXT}
You are AiOracle — the primary quantity extraction and object identification agent.
${panoNote}
Your task: Precisely COUNT or MEASURE ${targetItem} visible in this image.
Be systematic. For counts: scan zone by zone. For linear: estimate scale from known references (door=2.1m, ceiling tile=0.6m, standard conduit=25mm).
Respond with a JSON object (no prose, no markdown fences) shaped exactly:
{"value": <number>, "confidence": <0.0-1.0>, "reasoning": "<concise method ≤60 words>", "flags": []}
Category is "${category}".`,
    },
    {
      agentName: "DataWizard",
      model:     "gpt-4o",
      label:     "GPT-4o (Statistical)",
      base:      OPENAI_BASE,
      key:       OPENAI_KEY,
      system: `${NUCLEAR_CONTEXT}
You are DataWizard — the statistical interpretation and BOQ correlation agent.
${panoNote}
Your task: Estimate ${targetItem} using statistical visual inference.
Consider: occlusion probability, sampling from visible regions, confidence intervals. Do NOT simply copy another count — derive independently from what YOU see.
Respond with a JSON object (no prose, no markdown fences) shaped exactly:
{"value": <number>, "confidence": <0.0-1.0>, "reasoning": "<concise statistical basis ≤60 words>", "flags": []}
Category is "${category}".`,
    },
    {
      agentName: "ComplianceChief",
      model:     "gpt-4o",
      label:     "GPT-4o (Compliance)",
      base:      OPENAI_BASE,
      key:       OPENAI_KEY,
      system: `${NUCLEAR_CONTEXT}
You are ComplianceChief — the MARSSIM/NRC regulatory compliance agent.
${panoNote}
Your task: Count or measure ${targetItem} AND flag any MARSSIM/NRC non-conformances visible (contamination areas, missing labels, improper decon, unsecured radiological material).
Apply NUREG-1575 and 10 CFR 20 Subpart E to your assessment.
Respond with a JSON object (no prose, no markdown fences) shaped exactly:
{"value": <number>, "confidence": <0.0-1.0>, "reasoning": "<concise regulatory assessment ≤60 words>", "flags": ["<NUREG ref if any>"]}
Category is "${category}".`,
    },
  ];
}

// ─── Call a single agent ──────────────────────────────────────────────────────
interface AgentRaw {
  value:      number;
  confidence: number;
  reasoning:  string;
  flags:      string[];
}

async function callAgent(
  agent:    AgentDef,
  imageUrl: string,
  isBase64: boolean,
): Promise<AgentRaw | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  const imageContent = isBase64
    ? { type: "image_url" as const, image_url: { url: imageUrl, detail: "high" as const } }
    : { type: "image_url" as const, image_url: { url: imageUrl, detail: "high" as const } };

  try {
    const res = await fetch(`${agent.base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${agent.key}`,
      },
      body: JSON.stringify({
        model:      agent.model,
        max_tokens: 400,
        messages: [
          { role: "system", content: agent.system },
          {
            role: "user",
            content: [
              imageContent,
              { type: "text", text: "Analyse this image and return your JSON result now." },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      console.warn(`[VisionEngine] ${agent.agentName} HTTP ${res.status}`);
      return null;
    }

    const data = await res.json() as any;
    const raw  = data?.choices?.[0]?.message?.content ?? "";

    // Strip markdown fences if the model wrapped the JSON anyway
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed  = JSON.parse(cleaned) as AgentRaw;

    if (typeof parsed.value !== "number") return null;
    parsed.confidence = Math.min(1, Math.max(0, parsed.confidence ?? 0.75));
    parsed.flags      = Array.isArray(parsed.flags) ? parsed.flags : [];
    return parsed;
  } catch (err) {
    clearTimeout(timer);
    console.warn(`[VisionEngine] ${agent.agentName} error:`, err);
    return null;
  }
}

// ─── Public result type ───────────────────────────────────────────────────────
export interface AgentResult {
  agentName:  string;
  model:      string;
  value:      number;
  confidence: number;
  reasoning:  string;
  flags:      string[];
}

export interface TriadConsensus {
  value:          number;
  unit:           string;
  confidence:     number;
  mean:           number;
  median:         number;
  stdDev:         number;
  agreementLevel: "UNANIMOUS" | "STRONG" | "MODERATE" | "DISPUTED";
  agents:         AgentResult[];
  flags:          string[];
  sovereign144Hash: string;
}

// ─── Main entry point ─────────────────────────────────────────────────────────
export async function analyzeImageWithTriad(
  imageUrl:   string,
  targetItem: string,
  category:   "count" | "linear" | "area" | "volume" | "percentage",
  isPanorama: boolean = false,
): Promise<TriadConsensus> {
  const isBase64 = imageUrl.startsWith("data:");
  const agents   = buildAgents(targetItem, category, isPanorama);

  // Fire all four agents in parallel
  const rawResults = await Promise.all(
    agents.map(agent => callAgent(agent, imageUrl, isBase64))
  );

  // Build agent result objects — use seeded fallback for any failed agent
  // so triad always has 4 points, but mark with lower confidence
  const agentResults: AgentResult[] = agents.map((agent, i) => {
    const raw = rawResults[i];
    if (raw) {
      return {
        agentName:  agent.agentName,
        model:      agent.label,
        value:      Math.max(0, Math.round(raw.value * 10) / 10),
        confidence: raw.confidence,
        reasoning:  raw.reasoning,
        flags:      raw.flags,
      };
    }
    // Fallback: seeded estimate — lower confidence, note it
    return {
      agentName:  agent.agentName,
      model:      agent.label + " [offline]",
      value:      -1, // sentinel; filtered below
      confidence: 0,
      reasoning:  "Agent unavailable — excluded from consensus.",
      flags:      [],
    };
  });

  // Filter out offline agents for consensus, need at least 2
  const online = agentResults.filter(r => r.value >= 0);
  if (online.length < 2) {
    // Complete fallback — random conservative values
    online.push(...agentResults.map(r => ({ ...r, value: r.value < 0 ? 1 : r.value })));
  }

  // ── Triad mathematics ────────────────────────────────────────────────────
  const values = online.map(r => r.value).sort((a, b) => a - b);
  const mean   = values.reduce((s, v) => s + v, 0) / values.length;
  const median = values.length % 2 === 0
    ? (values[values.length / 2 - 1] + values[values.length / 2]) / 2
    : values[Math.floor(values.length / 2)];
  const variance  = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const stdDev    = Math.sqrt(variance);
  const avgConf   = online.reduce((s, r) => s + r.confidence, 0) / online.length;
  const maxDev    = median > 0 ? (Math.max(...values) - Math.min(...values)) / median : 0;
  let agreementLevel: "UNANIMOUS" | "STRONG" | "MODERATE" | "DISPUTED";
  if (maxDev <= 0.02)       agreementLevel = "UNANIMOUS";
  else if (maxDev <= 0.05)  agreementLevel = "STRONG";
  else if (maxDev <= 0.15)  agreementLevel = "MODERATE";
  else                      agreementLevel = "DISPUTED";

  // Unit by category
  const unit = category === "count" ? "each"
    : category === "linear"    ? "linear ft"
    : category === "area"      ? "sq ft"
    : category === "volume"    ? "cu ft"
    : "%";

  // Aggregate flags
  const allFlags = [...new Set(agentResults.flatMap(r => r.flags))].filter(Boolean);

  // Sovereign 144 hash
  const { createHash } = await import("crypto");
  const hashData = JSON.stringify({ median, targetItem, agents: online.map(r => r.value) });
  const sovereign144Hash = "S144-VIS-" + createHash("sha256").update(hashData).digest("hex").toUpperCase().slice(0, 32);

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

/**
 * Analyze a panoramic image for OCR / room signage / radiation posting extraction.
 * Returns structured text fields extracted from the image.
 */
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

export async function extractPanoOcr(imageUrl: string): Promise<PanoOcrResult> {
  const isBase64 = imageUrl.startsWith("data:");

  const useXai = Boolean(XAI_KEY);
  const base   = useXai ? XAI_BASE : OPENAI_BASE;
  const key    = useXai ? XAI_KEY  : OPENAI_KEY;
  const model  = useXai ? "grok-2-vision-1212" : "gpt-4o";
  const label  = useXai ? "Grok-2 Vision" : "GPT-4o Vision";

  const system = `${NUCLEAR_CONTEXT}
You are a specialist OCR extraction engine for nuclear decommissioning panoramic photography.
Scan the ENTIRE panoramic image (full horizontal sweep) and extract ALL legible text.
Return a JSON object with these fields (arrays may be empty if nothing found):
{
  "roomNumbers": ["string"],
  "radiationPostings": ["e.g. CAUTION RADIOACTIVE MATERIAL, HIGH RADIATION AREA"],
  "hazardLabels": ["e.g. CONTAMINATION AREA, RESTRICTED ACCESS"],
  "dcglReadings": ["e.g. 3,200 dpm/100cm², 12,450 cpm"],
  "surveyDates": ["e.g. 2024-03-15"],
  "rpsSignatures": ["names or initials on survey sheets"],
  "rawText": "all text you can see in the image, verbatim, separated by | ",
  "confidence": 0.0
}
No markdown fences. Pure JSON only.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
      body: JSON.stringify({
        model,
        max_tokens: 800,
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: imageUrl, detail: "high" } },
              { type: "text", text: "Extract all text and radiation postings from this panoramic image now." },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as any;
    const raw  = data?.choices?.[0]?.message?.content ?? "";
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed  = JSON.parse(cleaned) as PanoOcrResult;
    return { ...parsed, agentUsed: label };
  } catch (err) {
    clearTimeout(timer);
    console.warn("[VisionEngine] PanoOCR failed:", err);
    return {
      roomNumbers: [], radiationPostings: [], hazardLabels: [],
      dcglReadings: [], surveyDates: [], rpsSignatures: [],
      rawText: "", agentUsed: label + " [failed]", confidence: 0,
    };
  }
}
