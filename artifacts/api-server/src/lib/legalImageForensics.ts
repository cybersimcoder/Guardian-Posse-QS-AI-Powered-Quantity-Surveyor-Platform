/**
 * Legal Image Forensics Engine — AI-Generation Detection
 *
 * GP-#2003  LIGF-CR  Legal Image Forensics Core Receipt
 * GP-#2004  AIFG-CR  AI Forgery Governance Cross-Attestation
 * Patent:   GP-NP-111 (provisional — preparing)
 *
 * Three independent agents examine each image:
 *   AuthenticityAnalyst → GPT (OpenAI) — neutral visual observation
 *   AIArtifactHunter    → Gemini 2.5 Flash — targeted AI-generation detection
 *   GovernanceWitness   → Claude Sonnet — cross-examines both + final verdict
 *
 * The Governance Witness receives both agent findings as text AND sees the
 * original image directly, so it can independently verify or challenge either
 * analyst. If the two primary agents disagree, the Witness elevates suspicion.
 *
 * Scale:
 *   authenticityScore 0–100  (100 = high confidence authentic, 0 = AI-generated)
 *   verdict thresholds:
 *     0–25   → LIKELY_AI
 *     26–50  → SUSPECTED_AI
 *     51–74  → INCONCLUSIVE
 *     75–100 → AUTHENTIC
 */

import { createHash } from "node:crypto";

// ── Env ───────────────────────────────────────────────────────────────────────
const OPENAI_BASE    = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL    ?? "https://api.openai.com/v1";
const OPENAI_KEY     = process.env.AI_INTEGRATIONS_OPENAI_API_KEY     ?? "";
const GEMINI_BASE    = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL    ?? "";
const GEMINI_KEY     = process.env.AI_INTEGRATIONS_GEMINI_API_KEY     ?? "";
const ANTHROPIC_BASE = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL ?? "";
const ANTHROPIC_KEY  = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY  ?? "";

const TIMEOUT_MS = 45_000;

// ── Shared result shape ───────────────────────────────────────────────────────
interface AgentRaw {
  value:      number;  // 0-100; 100 = authentic
  confidence: number;
  reasoning:  string;
  flags:      string[];
  agentAgreement?: "STRONG" | "PARTIAL" | "CONFLICT";  // witness only
}

export interface ForensicAgentResult {
  role:              string;
  model:             string;
  authenticityScore: number;
  confidence:        number;
  reasoning:         string;
  flags:             string[];
  status:            "ok" | "offline";
}

export interface GovernanceWitnessResult extends ForensicAgentResult {
  agentAgreement: "STRONG" | "PARTIAL" | "CONFLICT";
}

export type ForensicVerdict = "AUTHENTIC" | "SUSPECTED_AI" | "LIKELY_AI" | "INCONCLUSIVE";

export interface ForensicReport {
  verdict:        ForensicVerdict;
  finalScore:     number;   // 0-100
  confidence:     number;   // 0-100
  agents:         ForensicAgentResult[];
  witness:        GovernanceWitnessResult;
  imageHash:      string;   // SHA-256 of the raw base64
  governanceHash: string;   // SHA-256 of chained verdict + image hash
  filename?:      string;
  analyzedAt:     string;
}

// ── JSON parser ───────────────────────────────────────────────────────────────
function parseJson(agentName: string, raw: string): AgentRaw | null {
  try {
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) {
      console.warn(`[Forensics] ${agentName}: no JSON — raw: ${raw.slice(0, 200)}`);
      return null;
    }
    const obj = JSON.parse(match[0]) as AgentRaw;
    return {
      value:      Math.max(0, Math.min(100, Number(obj.value) || 50)),
      confidence: Math.max(0, Math.min(100, Number(obj.confidence) || 50)),
      reasoning:  String(obj.reasoning ?? ""),
      flags:      Array.isArray(obj.flags) ? obj.flags.map(String) : [],
      agentAgreement: obj.agentAgreement,
    };
  } catch (err) {
    console.warn(`[Forensics] ${agentName}: parse error`, err);
    return null;
  }
}

// ── GPT agent (AuthenticityAnalyst) ──────────────────────────────────────────
async function callGptAgent(
  systemPrompt: string,
  dataUrl: string,
): Promise<AgentRaw | null> {
  if (!OPENAI_KEY) {
    console.warn("[Forensics] AuthenticityAnalyst: no OpenAI key — skipping");
    return null;
  }
  try {
    const res = await fetch(`${OPENAI_BASE}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({
        model: "gpt-4o",
        max_tokens: 900,
        temperature: 0.1,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: dataUrl, detail: "high" } },
              { type: "text", text: "Examine this image for authenticity. Return your JSON forensic report now." },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[Forensics] GPT HTTP ${res.status}: ${await res.text().catch(() => "")}`);
      return null;
    }
    const json = await res.json() as any;
    return parseJson("AuthenticityAnalyst", json?.choices?.[0]?.message?.content ?? "");
  } catch (err) {
    console.warn("[Forensics] GPT error:", err);
    return null;
  }
}

// ── Gemini agent (AIArtifactHunter) ──────────────────────────────────────────
async function callGeminiAgent(
  systemPrompt: string,
  base64Data: string,
  mimeType: string,
): Promise<AgentRaw | null> {
  if (!GEMINI_BASE || !GEMINI_KEY) {
    console.warn("[Forensics] AIArtifactHunter: no Gemini env vars — skipping");
    return null;
  }
  try {
    const endpoint = `${GEMINI_BASE}/v1beta/models/gemini-2.5-flash:generateContent`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${GEMINI_KEY}` },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            { text: "Hunt for AI generation artifacts in this image. Return your JSON forensic report now." },
          ],
        }],
        generationConfig: { maxOutputTokens: 900, temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[Forensics] Gemini HTTP ${res.status}: ${await res.text().catch(() => "")}`);
      return null;
    }
    const json = await res.json() as any;
    return parseJson("AIArtifactHunter", json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
  } catch (err) {
    console.warn("[Forensics] Gemini error:", err);
    return null;
  }
}

// ── Claude agent (GovernanceWitness) ─────────────────────────────────────────
async function callClaudeWitness(
  systemPrompt: string,
  base64Data: string,
  mimeType: string,
): Promise<AgentRaw | null> {
  if (!ANTHROPIC_BASE || !ANTHROPIC_KEY) {
    console.warn("[Forensics] GovernanceWitness: no Anthropic env vars — skipping");
    return null;
  }
  try {
    const res = await fetch(`${ANTHROPIC_BASE}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mimeType as "image/jpeg", data: base64Data },
            },
            { type: "text", text: "Cross-examine the two agent reports and render your final governance verdict. Return JSON now." },
          ],
        }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[Forensics] Claude HTTP ${res.status}: ${await res.text().catch(() => "")}`);
      return null;
    }
    const json = await res.json() as any;
    return parseJson("GovernanceWitness", json?.content?.[0]?.text ?? "");
  } catch (err) {
    console.warn("[Forensics] Claude error:", err);
    return null;
  }
}

// ── System prompts ────────────────────────────────────────────────────────────
const ANALYST_PROMPT = `You are a court-appointed forensic image examiner. Your task is to assess whether this image is authentic (photographically captured) or artificially generated by an AI system (Midjourney, DALL-E, Stable Diffusion, Sora, Adobe Firefly, or similar).

Examine these signals:
1. SENSOR NOISE — real cameras produce grain/noise; AI images are often unnaturally smooth
2. EDGE CONSISTENCY — check for bleeding, halo artifacts, or unnaturally sharp/soft transitions
3. PHYSICS — lighting direction, shadow placement, reflections must obey real physics
4. FINE DETAIL — fingers, hair, fabric weave, brick mortar, text rendering consistency
5. BACKGROUND COHERENCE — AI often degrades detail far from the primary subject
6. JPEG/COMPRESSION artifacts — authentic photos have consistent compression throughout
7. FACES & EYES — pupil symmetry, iris detail, skin pore consistency
8. TEXT IN IMAGE — AI models often produce garbled, mirrored, or inconsistent lettering
9. REPETITIVE PATTERNS — AI often introduces unnaturally repeating textures

Return ONLY valid JSON (no markdown):
{
  "value": <integer 0-100; 100 = highly authentic, 0 = definitely AI-generated>,
  "confidence": <integer 0-100>,
  "reasoning": "<2-4 sentences describing what you observed and why you reached your score>",
  "flags": ["<specific artifact or concern, max 5>"]
}`;

const HUNTER_PROMPT = `You are an expert AI-generated image detection specialist. Your ONLY job is to find evidence that this image was produced by a generative AI model rather than a camera.

Aggressively look for:
1. GAN CHECKERBOARD — repeating grid artifacts in gradients, sky, walls
2. DIFFUSION HALLUCINATIONS — objects that are almost-correct but subtly wrong (extra windows, impossible perspective)
3. FACES — too-perfect bilateral symmetry, iris inconsistencies, jawline blending into hair
4. HANDS & FINGERS — extra, missing, or merged fingers; knuckle topology errors
5. TEXT — garbled, mirrored, or font-weight inconsistencies within a single word
6. LIGHT SOURCING — multiple shadows pointing different directions; inconsistent highlights
7. BOUNDARY ARTIFACTS — foreground objects bleeding into backgrounds with a soft haze
8. TEXTURE REPETITION — identically repeated fabric, stone, wood grain patterns
9. OVERLY CLEAN — too-perfect skin, too-uniform surfaces, implausibly lint-free clothing
10. METADATA SIGNALS — does the overall rendering feel processed vs. optically captured?

Be adversarial. If you find ANY of these signals, report them.

Return ONLY valid JSON (no markdown):
{
  "value": <integer 0-100; 100 = you found NO AI artifacts and believe it is authentic, 0 = clear AI generation>,
  "confidence": <integer 0-100>,
  "reasoning": "<2-4 sentences on the strongest evidence you found for or against AI generation>",
  "flags": ["<specific AI artifact found, max 6>"]
}`;

function witnessPrompt(
  analyst: AgentRaw | null,
  hunter: AgentRaw | null,
): string {
  const a1 = analyst
    ? `Score: ${analyst.value}/100 (authentic). Reasoning: ${analyst.reasoning}. Flags: ${analyst.flags.join("; ") || "none"}.`
    : "OFFLINE — no result available.";
  const a2 = hunter
    ? `Score: ${hunter.value}/100 (authentic). Reasoning: ${hunter.reasoning}. Flags: ${hunter.flags.join("; ") || "none"}.`
    : "OFFLINE — no result available.";

  return `You are the Governance Witness in a three-agent legal forensics review. Two independent agents have already examined the attached image. You will now see the image yourself AND their reports. Your role is to cross-examine both reports for consistency, identify where they agree or contradict, and render the authoritative final verdict.

GOVERNANCE RULE: If the two agents contradict each other on any specific artifact, you must independently verify that claim by examining the image. Lean toward the more concerning finding when evidence is ambiguous — courts prefer false positives to false negatives on evidence authenticity.

[AGENT 1 — AUTHENTICITY ANALYST (neutral examiner)]:
${a1}

[AGENT 2 — AI ARTIFACT HUNTER (adversarial detector)]:
${a2}

Now look at the image yourself. Reconcile their findings and render your final verdict.

Return ONLY valid JSON (no markdown):
{
  "value": <integer 0-100; 100 = definitively authentic, 0 = definitively AI-generated>,
  "confidence": <integer 0-100>,
  "reasoning": "<3-5 sentences — cite where agents agreed, where they disagreed, and what you observed directly>",
  "flags": ["<final list of significant concerns, max 6>"],
  "agentAgreement": "<STRONG if both scores within 15 points, PARTIAL if 15-35, CONFLICT if >35>"
}`;
}

// ── Score → verdict ───────────────────────────────────────────────────────────
function scoreToVerdict(score: number): ForensicVerdict {
  if (score <= 25) return "LIKELY_AI";
  if (score <= 50) return "SUSPECTED_AI";
  if (score <= 74) return "INCONCLUSIVE";
  return "AUTHENTIC";
}

// ── Main export ───────────────────────────────────────────────────────────────
export async function analyzeImageForgery(
  imageBase64: string,
  mimeType: string,
  filename?: string,
): Promise<ForensicReport> {
  const dataUrl = `data:${mimeType};base64,${imageBase64}`;

  // Hash the raw image for the receipt
  const imageHash = createHash("sha256")
    .update(imageBase64)
    .digest("hex");

  // ── Phase 1: Run Analyst + Hunter in parallel ────────────────────────────
  const [analyst, hunter] = await Promise.all([
    callGptAgent(ANALYST_PROMPT, dataUrl),
    callGeminiAgent(HUNTER_PROMPT, imageBase64, mimeType),
  ]);

  // ── Phase 2: Governance Witness cross-examines both ─────────────────────
  const witness = await callClaudeWitness(
    witnessPrompt(analyst, hunter),
    imageBase64,
    mimeType,
  );

  // ── Aggregate final score (weighted: witness 50%, analyst 25%, hunter 25%) ─
  const online = [analyst, hunter, witness].filter(Boolean) as AgentRaw[];
  if (online.length === 0) {
    // All providers offline — return inconclusive with a clear flag
    return {
      verdict: "INCONCLUSIVE",
      finalScore: 50,
      confidence: 0,
      agents: [],
      witness: {
        role: "GovernanceWitness", model: "claude-sonnet-4-6",
        authenticityScore: 50, confidence: 0,
        reasoning: "All forensic agents offline — no verdict possible.",
        flags: ["ALL_AGENTS_OFFLINE"],
        status: "offline",
        agentAgreement: "CONFLICT",
      },
      imageHash,
      governanceHash: createHash("sha256").update(`OFFLINE|${imageHash}`).digest("hex"),
      filename,
      analyzedAt: new Date().toISOString(),
    };
  }

  const witnessScore  = witness  ? witness.value  : 50;
  const analystScore  = analyst  ? analyst.value  : 50;
  const hunterScore   = hunter   ? hunter.value   : 50;

  const finalScore = Math.round(
    witnessScore  * 0.50 +
    analystScore  * 0.25 +
    hunterScore   * 0.25,
  );

  const confidence = Math.round(
    online.reduce((s, a) => s + a.confidence, 0) / online.length,
  );

  const verdict = scoreToVerdict(finalScore);

  // ── Governance hash ──────────────────────────────────────────────────────
  const governanceHash = createHash("sha256")
    .update(`${finalScore}|${analystScore}|${hunterScore}|${witnessScore}|${imageHash}`)
    .digest("hex");

  // ── Build result ─────────────────────────────────────────────────────────
  const agentResults: ForensicAgentResult[] = [
    {
      role: "AuthenticityAnalyst",
      model: "gpt-4o",
      authenticityScore: analystScore,
      confidence: analyst?.confidence ?? 0,
      reasoning: analyst?.reasoning ?? "",
      flags: analyst?.flags ?? [],
      status: analyst ? "ok" : "offline",
    },
    {
      role: "AIArtifactHunter",
      model: "gemini-2.5-flash",
      authenticityScore: hunterScore,
      confidence: hunter?.confidence ?? 0,
      reasoning: hunter?.reasoning ?? "",
      flags: hunter?.flags ?? [],
      status: hunter ? "ok" : "offline",
    },
  ];

  const witnessResult: GovernanceWitnessResult = {
    role: "GovernanceWitness",
    model: "claude-sonnet-4-6",
    authenticityScore: witnessScore,
    confidence: witness?.confidence ?? 0,
    reasoning: witness?.reasoning ?? "",
    flags: witness?.flags ?? [],
    status: witness ? "ok" : "offline",
    agentAgreement: (witness?.agentAgreement as any) ?? "PARTIAL",
  };

  return {
    verdict,
    finalScore,
    confidence,
    agents: agentResults,
    witness: witnessResult,
    imageHash,
    governanceHash,
    filename,
    analyzedAt: new Date().toISOString(),
  };
}
