/**
 * GP Writing Creative Content Governance Engine — CGOV-CR · GP-#2006
 *
 * Three-agent governance panel for creative writing:
 *
 *   Agent 1 — OriginalityAnalyst  (GPT-4o)         neutral originality + voice audit
 *   Agent 2 — QualityGuardian     (Gemini 2.5 Flash) adversarial AI-tells + prose quality
 *   Agent 3 — GovernanceWitness   (Claude Sonnet)   IP/copyright cross-examination + verdict
 *
 * Agents 1 + 2 run in parallel. The Witness receives both reports and independently
 * evaluates, cross-examining any discrepancies. Final score:
 *   OriginalityAnalyst  25%
 *   QualityGuardian     25%
 *   GovernanceWitness   50%  ← binding
 *
 * Verdict scale:
 *   75–100 APPROVED · 51–74 ACCEPTABLE · 26–50 CAUTION · 0–25 FLAGGED
 */

// ── Env ───────────────────────────────────────────────────────────────────────
const OPENAI_BASE    = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL    ?? "https://api.openai.com/v1";
const OPENAI_KEY     = process.env.AI_INTEGRATIONS_OPENAI_API_KEY     ?? "";
const GEMINI_BASE    = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL    ?? "";
const GEMINI_KEY     = process.env.AI_INTEGRATIONS_GEMINI_API_KEY     ?? "";
const ANTHROPIC_BASE = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL ?? "";
const ANTHROPIC_KEY  = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY  ?? "";

const TIMEOUT_MS = 45_000;
const MAX_CONTENT_CHARS = 4_000;

// ── Types ─────────────────────────────────────────────────────────────────────

export type AgentVerdict =
  | "ORIGINAL"      | "DERIVATIVE"   | "PLAGIARIZED"
  | "HUMAN_QUALITY" | "AI_ASSISTED"  | "AI_GENERATED"
  | "APPROVED"      | "CAUTION"      | "FLAGGED"
  | "ACCEPTABLE";

export type AgentResult = {
  verdict: AgentVerdict;
  score: number;       // 0–100
  flags: string[];
  summary: string;
  reasoning: string;
};

export type GovernanceInput = {
  workId: string;
  authorId: string;
  content: string;
  title?: string;
  genre?: string;
  studioKind?: string;
  targetAudience?: string;
};

export type GovernanceOutput = {
  analyst: AgentResult;
  quality: AgentResult;
  witness: AgentResult;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function parseAgentJson(label: string, text: string): Record<string, unknown> {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) {
    console.warn(`[CGOV] ${label}: no JSON found in response`);
    return {};
  }
  try { return JSON.parse(m[0]); }
  catch { console.warn(`[CGOV] ${label}: JSON parse failed`); return {}; }
}

function safeScore(raw: unknown, fallback = 50): number {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
}

function safeFlags(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter(x => typeof x === "string") : [];
}

// ── Prompts ───────────────────────────────────────────────────────────────────

const ANALYST_SYSTEM = `You are OriginalityAnalyst, a specialist in creative writing originality and voice consistency for the GP AI Governance team.
Evaluate submitted creative works for:
1. Voice consistency — does the writing style remain coherent and personal throughout?
2. Originality — are ideas, metaphors, and narrative structures genuinely original?
3. Plagiarism signals — any passages that too closely match known published works?

Respond ONLY with valid JSON (no markdown, no explanation outside the JSON):
{
  "verdict": "ORIGINAL" | "DERIVATIVE" | "PLAGIARIZED",
  "score": <integer 0-100; 100=fully original/consistent voice>,
  "flags": [<specific concern strings, or empty array>],
  "summary": "<one sentence finding>",
  "reasoning": "<2-4 sentences detailed analysis>"
}

Score guide: 85-100=clearly original; 65-84=mostly original; 40-64=derivative but not copied; 20-39=heavily borrowed; 0-19=likely plagiarized.`;

const QUALITY_SYSTEM = `You are QualityGuardian, an adversarial AI-artifact hunter and prose quality specialist for the GP AI Governance team.
Evaluate submitted creative works for:
1. AI-generation tells — repetitive sentence structures, generic descriptions, missing emotional specificity, formulaic transitions
2. Prose craft — sentence variety, metaphor originality, dialogue authenticity, scene specificity
3. Human authorship markers — idiosyncratic word choices, deliberate imperfections, thematic depth

Respond ONLY with valid JSON (no markdown, no explanation outside the JSON):
{
  "verdict": "HUMAN_QUALITY" | "AI_ASSISTED" | "AI_GENERATED",
  "score": <integer 0-100; 100=clearly human quality writing>,
  "flags": [<specific AI-tell or quality concern strings, or empty array>],
  "summary": "<one sentence finding>",
  "reasoning": "<2-4 sentences detailed analysis>"
}

Score guide: 85-100=richly human; 65-84=human with subordinate AI; 40-64=significantly AI-influenced; 20-39=primarily AI-generated; 0-19=pure AI output.`;

function witnessPrompt(
  analystResult: AgentResult,
  qualityResult: AgentResult,
  input: GovernanceInput,
): string {
  return `You are GovernanceWitness, the binding arbiter of the GP AI Governance team for the GP Writing Platform.
You receive reports from two specialist agents and independently evaluate the creative work before rendering a final binding verdict.

Your role:
1. Cross-examine both reports — if they conflict, determine which is more credible
2. Evaluate IP/copyright risk — does the content too closely resemble existing published works?
3. Evaluate content policy — is this appropriate for a professional creative writing platform?
4. Render the binding governance verdict

Work metadata:
  Title: ${input.title ?? "Untitled"}
  Genre: ${input.genre ?? "Unknown"}
  Studio: ${input.studioKind ?? "Unknown"}
  Audience: ${input.targetAudience ?? "General"}

OriginalityAnalyst report:
  Verdict: ${analystResult.verdict} | Score: ${analystResult.score}/100
  Flags: ${analystResult.flags.join("; ") || "none"}
  Summary: ${analystResult.summary}
  Reasoning: ${analystResult.reasoning}

QualityGuardian report:
  Verdict: ${qualityResult.verdict} | Score: ${qualityResult.score}/100
  Flags: ${qualityResult.flags.join("; ") || "none"}
  Summary: ${qualityResult.summary}
  Reasoning: ${qualityResult.reasoning}

Work content (first ${MAX_CONTENT_CHARS} chars):
---
${input.content.slice(0, MAX_CONTENT_CHARS)}
---

Respond ONLY with valid JSON (no markdown, no explanation outside the JSON):
{
  "verdict": "APPROVED" | "ACCEPTABLE" | "CAUTION" | "FLAGGED",
  "score": <integer 0-100; 100=fully cleared for platform>,
  "flags": [<binding concern strings, or empty array>],
  "summary": "<one sentence binding finding>",
  "reasoning": "<3-5 sentences: cross-examination of both reports + independent assessment + final rationale>"
}

Score guide: 85-100=publish freely; 65-84=publish with minor advisory; 40-64=hold for author revision; 0-39=flag for human review.
If agents conflict significantly (>30 points difference), INCREASE suspicion — default to the more cautious assessment.`;
}

// ── Agent callers ─────────────────────────────────────────────────────────────

async function callAnalyst(input: GovernanceInput): Promise<AgentResult> {
  if (!OPENAI_KEY) {
    console.warn("[CGOV] OriginalityAnalyst: no OpenAI key — returning neutral");
    return { verdict: "DERIVATIVE", score: 60, flags: [], summary: "Agent unavailable", reasoning: "OpenAI integration not configured." };
  }

  const userMsg = `Evaluate this creative work for originality and voice consistency:
Title: ${input.title ?? "Untitled"} | Genre: ${input.genre ?? "unknown"} | Studio: ${input.studioKind ?? "unknown"}
Target audience: ${input.targetAudience ?? "general"}

Content:
---
${input.content.slice(0, MAX_CONTENT_CHARS)}
---`;

  const resp = await fetch(`${OPENAI_BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${OPENAI_KEY}` },
    body: JSON.stringify({
      model: "gpt-4o",
      messages: [
        { role: "system", content: ANALYST_SYSTEM },
        { role: "user", content: userMsg },
      ],
      temperature: 0.2,
      max_tokens: 600,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => resp.statusText);
    throw new Error(`OriginalityAnalyst (GPT-4o) HTTP ${resp.status}: ${txt.slice(0, 200)}`);
  }

  const data = await resp.json() as any;
  const raw = parseAgentJson("OriginalityAnalyst", data?.choices?.[0]?.message?.content ?? "{}");

  return {
    verdict: (raw.verdict as AgentVerdict) ?? "DERIVATIVE",
    score: safeScore(raw.score, 60),
    flags: safeFlags(raw.flags),
    summary: String(raw.summary ?? ""),
    reasoning: String(raw.reasoning ?? ""),
  };
}

async function callQualityGuardian(input: GovernanceInput): Promise<AgentResult> {
  if (!GEMINI_KEY || !GEMINI_BASE) {
    console.warn("[CGOV] QualityGuardian: no Gemini env vars — returning neutral");
    return { verdict: "AI_ASSISTED", score: 55, flags: [], summary: "Agent unavailable", reasoning: "Gemini integration not configured." };
  }

  const resp = await fetch(
    `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${GEMINI_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: QUALITY_SYSTEM }] },
        contents: [{
          role: "user",
          parts: [{ text: `Evaluate this creative writing for AI-tells and prose quality:
Title: ${input.title ?? "Untitled"} | Genre: ${input.genre ?? "unknown"}

Content:
---
${input.content.slice(0, MAX_CONTENT_CHARS)}
---` }],
        }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 600 },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }
  );

  if (!resp.ok) {
    const txt = await resp.text().catch(() => resp.statusText);
    throw new Error(`QualityGuardian (Gemini) HTTP ${resp.status}: ${txt.slice(0, 200)}`);
  }

  const data = await resp.json() as any;
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  const raw = parseAgentJson("QualityGuardian", text);

  return {
    verdict: (raw.verdict as AgentVerdict) ?? "AI_ASSISTED",
    score: safeScore(raw.score, 55),
    flags: safeFlags(raw.flags),
    summary: String(raw.summary ?? ""),
    reasoning: String(raw.reasoning ?? ""),
  };
}

async function callGovernanceWitness(
  analystResult: AgentResult,
  qualityResult: AgentResult,
  input: GovernanceInput,
): Promise<AgentResult> {
  if (!ANTHROPIC_BASE || !ANTHROPIC_KEY) {
    console.warn("[CGOV] GovernanceWitness: no Anthropic env vars — deriving from other agents");
    const avg = Math.round((analystResult.score + qualityResult.score) / 2);
    const verdict: AgentVerdict = avg >= 75 ? "APPROVED" : avg >= 51 ? "ACCEPTABLE" : avg >= 26 ? "CAUTION" : "FLAGGED";
    return {
      verdict, score: avg, flags: [],
      summary: "Witness derived consensus from primary agents",
      reasoning: `Analyst score ${analystResult.score}, Quality score ${qualityResult.score}. Averaged to ${avg}.`,
    };
  }

  const prompt = witnessPrompt(analystResult, qualityResult, input);

  const resp = await fetch(`${ANTHROPIC_BASE}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-5",
      max_tokens: 800,
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => resp.statusText);
    console.warn(`[CGOV] GovernanceWitness HTTP ${resp.status}: ${txt.slice(0, 200)}`);
    // Graceful fallback
    const avg = Math.round((analystResult.score + qualityResult.score) / 2);
    const verdict: AgentVerdict = avg >= 75 ? "APPROVED" : avg >= 51 ? "ACCEPTABLE" : avg >= 26 ? "CAUTION" : "FLAGGED";
    return { verdict, score: avg, flags: [], summary: "Witness fallback (API error)", reasoning: txt.slice(0, 200) };
  }

  const data = await resp.json() as any;
  const text = (data?.content?.[0]?.text ?? "{}") as string;
  const raw = parseAgentJson("GovernanceWitness", text);

  return {
    verdict: (raw.verdict as AgentVerdict) ?? "ACCEPTABLE",
    score: safeScore(raw.score, 60),
    flags: safeFlags(raw.flags),
    summary: String(raw.summary ?? ""),
    reasoning: String(raw.reasoning ?? ""),
  };
}

// ── Main export ───────────────────────────────────────────────────────────────

export async function runCreativeGovernance(input: GovernanceInput): Promise<GovernanceOutput> {
  // Agents 1 + 2 run in parallel
  const [analyst, quality] = await Promise.all([
    callAnalyst(input),
    callQualityGuardian(input),
  ]);

  // Witness cross-examines both + renders binding verdict
  const witness = await callGovernanceWitness(analyst, quality, input);

  return { analyst, quality, witness };
}
