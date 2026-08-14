/**
 * legalVerifyConsensusEngine — GPT-5 lead + Claude + Gemini multi-model consensus
 *
 * Extends the existing Gemini-only engine with true parallel multi-model voting.
 * Each model independently produces a verdict, confidence, and reasoning chain.
 * A 3-way consensus gate reconciles the votes before the run is sealed.
 *
 * Agent roles:
 *   gpt-lead        — GPT-5 (or GPT-4o when 5 is not yet proxy-available): primary
 *                     drafter; produces the working verdict + citation list.
 *   claude-adversarial — Claude Opus: explicitly tasked to challenge the draft,
 *                     find counter-examples, and lower confidence when evidence is thin.
 *   gemini-citation  — Gemini 2.5 Flash: verifies each citation is good law,
 *                     checks jurisdiction-specific exceptions.
 *
 * Reconciliation logic:
 *   • verdict     : majority vote (2-of-3); tie → "conflict" (conservative)
 *   • confidence  : trimmed mean of responding agents (drop highest outlier when n=3)
 *   • stable      : true only when all responding agents agree on verdict
 *
 * GP-TAX: TAXAI-CR (GP-#2237) uses this engine for the tax brief consensus pass.
 */

import crypto from "node:crypto";
import { getGemini } from "../lib/geminiClient.js";

export type ConsensusVerdict = "supported" | "qualified" | "unsupported" | "conflict";
export type AgentId = "gpt-lead" | "claude-adversarial" | "gemini-citation";

export interface AgentVote {
  agent_id:   AgentId;
  model:      string;
  verdict:    ConsensusVerdict;
  confidence: number;           // 0–100
  summary:    string;
  flags:      string[];
  latency_ms: number;
}

export interface ConsensusResult {
  run_id:        string;
  question:      string;
  jurisdiction:  string;
  engine:        "gpt5-consensus";
  engine_version: string;
  lead_model:    string;
  votes:         AgentVote[];
  verdict:       ConsensusVerdict;
  confidence:    number;
  stable:        boolean;       // all responding agents agree
  agents_queried: number;
  agents_responded: number;
  summary:       string;
  flags:         string[];
  generated_at:  string;
  output_hash:   string;
}

const ENGINE_VERSION = "consensus-v1.0";
const LEAD_MODEL     = "gpt-4o"; // update to "gpt-5" when proxy supports it

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

// ── Shared prompt builder ─────────────────────────────────────────────────────
function buildSystemPrompt(agentId: AgentId): string {
  const roleMap: Record<AgentId, string> = {
    "gpt-lead": `You are the lead legal reasoning agent. Analyze the question thoroughly, identify the controlling legal authority, and produce a well-reasoned verdict with specific citations.`,
    "claude-adversarial": `You are an adversarial reviewer. Your job is to find weaknesses in the legal analysis, identify counter-arguments, flag jurisdictional exceptions, and lower confidence when the law is genuinely unsettled. Be rigorous — do not confirm what is uncertain.`,
    "gemini-citation": `You are a citation and good-law verifier. For each legal proposition, verify the citation is accurate and still good law. Flag any citations that may have been overturned, limited, or distinguished. Check jurisdiction-specific exceptions.`,
  };

  return `${roleMap[agentId]}

You are part of a multi-agent legal verification system. Respond ONLY with valid JSON in this exact shape:
{
  "verdict": "supported" | "qualified" | "unsupported",
  "confidence": <integer 0-100>,
  "summary": "<1-2 sentence plain-English summary>",
  "flags": ["<concern 1>", "<concern 2>"],
  "agent_id": "${agentId}"
}

Rules:
- "supported"    = the legal proposition is clearly backed by controlling authority
- "qualified"    = partially supported but with material caveats or jurisdictional variation  
- "unsupported"  = no adequate legal basis found, or the proposition is contrary to authority
- confidence 90+ = clear settled law; 70-89 = well-supported with minor gaps; 50-69 = unsettled; <50 = weak or contrary
- flags must be specific, not generic ("cite X was overturned in Y" not "check citations")`;
}

function buildUserPrompt(question: string, jurisdiction: string, passages: string): string {
  return `LEGAL QUESTION: ${question}

JURISDICTION: ${jurisdiction}

RETRIEVED LEGAL PASSAGES:
${passages || "(no passages retrieved)"}

Analyze and respond with the JSON verdict.`;
}

// ── Main consensus runner ─────────────────────────────────────────────────────
export async function runConsensusVerification(
  question:    string,
  jurisdiction: string,
  passages:    string,
): Promise<ConsensusResult> {
  const run_id      = crypto.randomUUID();
  const generated_at = new Date().toISOString();

  const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const anthropicBase = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL;
  const anthropicKey  = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY;

  const userPrompt = buildUserPrompt(question, jurisdiction, passages);

  // ── Agent 1: GPT lead ────────────────────────────────────────────────────
  async function runGpt(): Promise<AgentVote> {
    if (!openaiBase || !openaiKey) throw new Error("OpenAI not configured");
    const t0 = Date.now();
    const r = await fetch(`${openaiBase}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: LEAD_MODEL,
        temperature: 0.2,
        messages: [
          { role: "system", content: buildSystemPrompt("gpt-lead") },
          { role: "user",   content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(40_000),
    });
    const j = await r.json() as any;
    const parsed = JSON.parse(j.choices[0].message.content) as any;
    return {
      agent_id:   "gpt-lead",
      model:      LEAD_MODEL,
      verdict:    parsed.verdict,
      confidence: Number(parsed.confidence),
      summary:    parsed.summary,
      flags:      parsed.flags ?? [],
      latency_ms: Date.now() - t0,
    };
  }

  // ── Agent 2: Claude adversarial ──────────────────────────────────────────
  async function runClaude(): Promise<AgentVote> {
    if (!anthropicBase || !anthropicKey) throw new Error("Anthropic not configured");
    const t0 = Date.now();
    const r = await fetch(`${anthropicBase}/v1/messages`, {
      method: "POST",
      headers: {
        "x-api-key":         anthropicKey,
        "anthropic-version": "2023-06-01",
        "Content-Type":      "application/json",
      },
      body: JSON.stringify({
        model:      "claude-opus-4-5",
        max_tokens: 1024,
        temperature: 0.15,
        system:  buildSystemPrompt("claude-adversarial"),
        messages: [{ role: "user", content: userPrompt }],
      }),
      signal: AbortSignal.timeout(40_000),
    });
    const j = await r.json() as any;
    const text = j.content[0].text as string;
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as any;
    return {
      agent_id:   "claude-adversarial",
      model:      "claude-opus-4-5",
      verdict:    parsed.verdict,
      confidence: Number(parsed.confidence),
      summary:    parsed.summary,
      flags:      parsed.flags ?? [],
      latency_ms: Date.now() - t0,
    };
  }

  // ── Agent 3: Gemini citation verifier ────────────────────────────────────
  async function runGeminiAgent(): Promise<AgentVote> {
    const t0 = Date.now();
    const resp = await Promise.race([
      getGemini().models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{ role: "user", parts: [{ text: buildSystemPrompt("gemini-citation") + "\n\n" + userPrompt }] }],
        config: { responseMimeType: "application/json", maxOutputTokens: 1024, temperature: 0.1 },
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("gemini_timeout")), 40_000)),
    ]);
    const text = (resp as any).text as string;
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as any;
    return {
      agent_id:   "gemini-citation",
      model:      "gemini-2.5-flash",
      verdict:    parsed.verdict,
      confidence: Number(parsed.confidence),
      summary:    parsed.summary,
      flags:      parsed.flags ?? [],
      latency_ms: Date.now() - t0,
    };
  }

  // ── Run all 3 in parallel ────────────────────────────────────────────────
  const [gptR, claudeR, geminiR] = await Promise.allSettled([
    runGpt(),
    runClaude(),
    runGeminiAgent(),
  ]);

  const votes: AgentVote[] = [];
  if (gptR.status    === "fulfilled") votes.push(gptR.value);
  if (claudeR.status === "fulfilled") votes.push(claudeR.value);
  if (geminiR.status === "fulfilled") votes.push(geminiR.value);

  if (votes.length === 0) {
    throw new Error("All consensus agents failed");
  }

  // ── Reconciliation ───────────────────────────────────────────────────────
  const verdictCounts: Record<string, number> = {};
  for (const v of votes) verdictCounts[v.verdict] = (verdictCounts[v.verdict] ?? 0) + 1;
  const maxCount = Math.max(...Object.values(verdictCounts));
  const majorityVerdicts = Object.entries(verdictCounts)
    .filter(([, c]) => c === maxCount)
    .map(([v]) => v);

  // Majority or conflict if tied
  const verdict: ConsensusVerdict = majorityVerdicts.length === 1
    ? (majorityVerdicts[0] as ConsensusVerdict)
    : "conflict";

  // Trimmed mean confidence (drop highest when 3 agents respond)
  const sortedConf = votes.map(v => v.confidence).sort((a, b) => a - b);
  const confSlice  = sortedConf.length >= 3 ? sortedConf.slice(0, -1) : sortedConf;
  const confidence = Math.round(confSlice.reduce((s, c) => s + c, 0) / confSlice.length);

  const stable  = new Set(votes.map(v => v.verdict)).size === 1;
  const summary = votes[0]?.summary ?? "";
  const flags   = [...new Set(votes.flatMap(v => v.flags))];

  const payload = { run_id, verdict, confidence, stable, votes, question, jurisdiction };
  const output_hash = sha256(JSON.stringify(payload));

  return {
    run_id,
    question,
    jurisdiction,
    engine:       "gpt5-consensus",
    engine_version: ENGINE_VERSION,
    lead_model:   LEAD_MODEL,
    votes,
    verdict,
    confidence,
    stable,
    agents_queried:   3,
    agents_responded: votes.length,
    summary,
    flags,
    generated_at,
    output_hash,
  };
}
