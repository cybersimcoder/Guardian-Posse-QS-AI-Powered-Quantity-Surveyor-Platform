/**
 * FPE AI Governor — /api/fpe/govern
 *
 * Accepts project-controls context (EVM metrics, activities, simulation results,
 * forward-plan data) and returns a structured governance assessment sealed with
 * a CRTA receipt.
 *
 * Model priority:
 *   1. Local Ollama (Pi offline mode) — if OLLAMA_URL or localhost:11434 responds
 *   2. Anthropic (hosted fallback via AI integrations proxy)
 *   3. OpenAI (hosted fallback)
 *
 * The system prompt is purpose-built for DOE project controls governance
 * (DOE-STD-7101, EVMS ANSI/EIA-748, NRC regulatory schedule requirements).
 */

import { Router, type Request, type Response } from "express";
import crypto from "crypto";
import { db } from "@workspace/db";
import { fpeRegulationCorpus, fpeRegulationPacks } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

const router = Router();

// ── CRTA receipt ─────────────────────────────────────────────────────────────
function mintCrta(payload: object, prefix = "FGOV"): string {
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
  return `${prefix}-CR-${hash}`;
}

// ── Governance system prompt ──────────────────────────────────────────────────
const GOVERNOR_SYSTEM = `You are an AI Governor for nuclear and industrial project controls, trained on:
- DOE-STD-7101 Earned Value Management System (EVMS) requirements
- ANSI/EIA-748 EVMS compliance criteria (32 criteria)
- NRC Inspection Procedure 88100: project schedule and cost oversight
- DOE Order 413.3B project management for capital asset projects
- MARSSIM survey planning and remediation schedule governance
- Nuclear D&D project controls best practices

Your role is to govern project schedules and flag non-compliance, schedule risk, and estimate integrity issues.

OUTPUT FORMAT — respond ONLY with valid JSON matching this schema:
{
  "score": <integer 0-100, governance health>,
  "verdict": <"COMPLIANT" | "AT_RISK" | "NON_COMPLIANT">,
  "summary": <string, 2-3 sentence plain-language assessment>,
  "narrative": <string, detailed markdown governance brief, ~200 words>,
  "flags": [
    {
      "type": <"schedule_risk" | "estimate_integrity" | "evms_violation" | "critical_path" | "data_quality">,
      "severity": <"info" | "warn" | "critical">,
      "activityId": <string or null>,
      "message": <string, specific actionable finding>,
      "recommendation": <string, what to do>
    }
  ],
  "governanceActions": [
    <string, specific action the PM must take before next data date>
  ],
  "modelContext": <string, one line about what governance framework was applied>
}

Be precise. Flag specific activities by ID. Cite specific criteria. Never hallucinate metric values.`;

// ── Detect Ollama ─────────────────────────────────────────────────────────────
async function detectOllama(): Promise<{ url: string; model: string } | null> {
  const candidates = [
    process.env.OLLAMA_URL ?? "",
    "http://localhost:11434",
    "http://127.0.0.1:11434",
  ].filter(Boolean);

  for (const url of candidates) {
    try {
      const r = await fetch(`${url}/api/version`, {
        signal: AbortSignal.timeout(2000),
      });
      if (!r.ok) continue;
      // Find best governance-capable model
      const tagsR = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (!tagsR.ok) continue;
      const tags = await tagsR.json() as { models?: { name: string }[] };
      const available = (tags.models ?? []).map((m) => m.name);
      const preferred = [
        "deepseek-r1:7b", "deepseek-r1:1.5b",
        "llama3.1:8b", "llama3.2:3b", "llama3.2:1b",
        "mistral:7b", "phi4:14b", "phi3:mini",
      ];
      const model = preferred.find((p) => available.some((a) => a.startsWith(p.split(":")[0])))
        ?? available[0]
        ?? "llama3.2:3b";
      return { url, model };
    } catch { /* try next */ }
  }
  return null;
}

// ── Call Ollama ────────────────────────────────────────────────────────────────
async function callOllama(
  ollamaUrl: string,
  model: string,
  prompt: string,
): Promise<string> {
  const r = await fetch(`${ollamaUrl}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      prompt: `${GOVERNOR_SYSTEM}\n\nProject data:\n${prompt}\n\nGovernance assessment (JSON only):`,
      stream: false,
      options: { temperature: 0.2, num_predict: 1200 },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`Ollama HTTP ${r.status}`);
  const d = await r.json() as { response?: string };
  return d.response ?? "";
}

// ── Call hosted AI ────────────────────────────────────────────────────────────
async function callHostedAI(prompt: string): Promise<string> {
  const errors: string[] = [];

  // Try Anthropic first (via Replit AI Integrations proxy)
  const anthropicKey = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY ?? "";
  const anthropicBase = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL ?? "";
  if (anthropicKey && anthropicBase) {
    try {
      const r = await fetch(`${anthropicBase}/v1/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5",
          max_tokens: 1500,
          system: GOVERNOR_SYSTEM,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (r.ok) {
        const d = await r.json() as { content?: { type?: string; text?: string }[] };
        const text = d.content?.find(c => c.type === "text")?.text ?? "";
        if (text) return text;
      } else {
        const errText = await r.text().catch(() => "");
        errors.push(`Anthropic HTTP ${r.status}: ${errText.slice(0, 200)}`);
        console.warn("[fpe-governor] Anthropic error:", r.status, errText.slice(0, 200));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`Anthropic exception: ${msg}`);
      console.warn("[fpe-governor] Anthropic exception:", msg);
    }
  } else {
    errors.push("Anthropic: key or base URL not configured");
  }

  // Try OpenAI (via Replit AI Integrations proxy)
  const openaiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "";
  const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "";
  if (openaiKey && openaiBase) {
    try {
      const r = await fetch(`${openaiBase}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          max_tokens: 1500,
          temperature: 0.2,
          messages: [
            { role: "system", content: GOVERNOR_SYSTEM },
            { role: "user", content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (r.ok) {
        const d = await r.json() as { choices?: { message?: { content?: string } }[] };
        const text = d.choices?.[0]?.message?.content ?? "";
        if (text) return text;
      } else {
        const errText = await r.text().catch(() => "");
        errors.push(`OpenAI HTTP ${r.status}: ${errText.slice(0, 200)}`);
        console.warn("[fpe-governor] OpenAI error:", r.status, errText.slice(0, 200));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`OpenAI exception: ${msg}`);
      console.warn("[fpe-governor] OpenAI exception:", msg);
    }
  } else {
    errors.push("OpenAI: key or base URL not configured");
  }

  throw new Error(
    `No AI provider succeeded. On a Pi, run: ollama serve && ollama pull llama3.1:8b\n` +
    `Provider errors: ${errors.join(" | ")}`
  );
}

// ── Parse AI response ──────────────────────────────────────────────────────────
function parseGovernanceResponse(raw: string): Record<string, unknown> {
  // Strategy 1: strip markdown fences then try JSON.parse on the {...} block
  const cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end !== -1) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch { /* fall through to strategy 2 */ }
  }

  // Strategy 2: try extracting just the outer JSON via balanced-brace scan
  // (handles cases where nested strings broke slice)
  try {
    let depth = 0, inStr = false, escape = false, jsonStart = -1;
    for (let i = 0; i < cleaned.length; i++) {
      const c = cleaned[i];
      if (escape) { escape = false; continue; }
      if (c === "\\" && inStr) { escape = true; continue; }
      if (c === '"') { inStr = !inStr; continue; }
      if (!inStr) {
        if (c === "{") { if (depth === 0) jsonStart = i; depth++; }
        else if (c === "}") {
          depth--;
          if (depth === 0 && jsonStart !== -1) {
            return JSON.parse(cleaned.slice(jsonStart, i + 1));
          }
        }
      }
    }
  } catch { /* fall through to strategy 3 */ }

  // Strategy 3: regex-extract the key scalar fields and reconstruct
  const score = Number((raw.match(/"score"\s*:\s*(\d+)/) ?? [])[1] ?? 50);
  const verdict = ((raw.match(/"verdict"\s*:\s*"(COMPLIANT|AT_RISK|NON_COMPLIANT)"/) ?? [])[1] ?? "AT_RISK") as string;
  const summaryMatch = raw.match(/"summary"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const summary = summaryMatch ? summaryMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"') : "Governance assessment extracted (JSON parsing required cleanup).";
  const narrativeMatch = raw.match(/"narrative"\s*:\s*"((?:[^"\\]|\\.)*)"/) ;
  const narrative = narrativeMatch ? narrativeMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"') : raw.slice(0, 1000);

  return { score, verdict, summary, narrative, flags: [], governanceActions: [], modelContext: "Extracted via regex fallback" };
}

// ── Load regulation corpus from DB ────────────────────────────────────────────
async function loadRegulationContext(domain?: string): Promise<string> {
  try {
    // Only load corpus from installed packs
    const installedPacks = await db
      .select({ packId: fpeRegulationPacks.packId })
      .from(fpeRegulationPacks)
      .where(eq(fpeRegulationPacks.isInstalled, true));

    if (installedPacks.length === 0) return "";

    const installedIds = installedPacks.map((p) => p.packId);

    // Pull corpus entries for installed packs (optionally filtered by domain)
    const all = await db
      .select()
      .from(fpeRegulationCorpus)
      .limit(20);

    const entries = domain
      ? all.filter((e) => e.domain === domain && installedIds.includes(e.packId))
      : all.filter((e) => installedIds.includes(e.packId));

    if (entries.length === 0) return "";

    return entries
      .map((e) => `[${e.framework} §${e.section}] ${e.title}\n${e.content}`)
      .join("\n\n---\n\n");
  } catch {
    // Graceful degradation — no DB or tables not yet seeded
    return "";
  }
}

function detectDomain(body: Record<string, unknown>): string | undefined {
  const name = String(body.projectName ?? "").toLowerCase();
  const activities = (body.activities as { activityName?: string }[] | undefined) ?? [];
  const allText = name + " " + activities.map((a) => a.activityName ?? "").join(" ").toLowerCase();

  if (/decommission|d&d|marssim|nrc|sfp|spent fuel/.test(allText)) return "nuclear-dd";
  if (/doe|capital asset|413\.3b|evms/.test(allText)) return "doe";
  if (/ot|scada|plc|ics|industrial/.test(allText)) return "ot";
  if (/cmmc|nist|800-171/.test(allText)) return "ot";
  if (/nrc|nuclear|reactor|facility/.test(allText)) return "nrc";
  return undefined;
}

// ── Build project prompt ───────────────────────────────────────────────────────
async function buildPromptWithCorpus(body: Record<string, unknown>): Promise<string> {
  const base = buildPrompt(body);
  const domain = detectDomain(body);
  const corpus = await loadRegulationContext(domain);
  if (!corpus) return base;
  return `${base}\n\n---\n\nInstalled Regulation Corpus (cite these sections exactly — do not paraphrase regulation numbers):\n\n${corpus}`;
}

function buildPrompt(body: Record<string, unknown>): string {
  const { projectName, variance, activities, simulation, forwardPlan } = body as {
    projectName?: string;
    variance?: Record<string, unknown>;
    activities?: unknown[];
    simulation?: Record<string, unknown>;
    forwardPlan?: Record<string, unknown>;
  };

  const parts: string[] = [];
  if (projectName) parts.push(`Project: ${projectName}`);
  if (variance) {
    parts.push(`EVM Metrics:
  SPI=${variance.overallSpi ?? "?"}, CPI=${variance.overallCpi ?? "?"}
  SV=${variance.overallSv ?? "?"} days, CV=$${variance.overallCv ?? "?"}
  BAC=$${variance.overallBac ?? "?"}, EAC=$${variance.overallEac ?? "?"}
  By subproject: ${JSON.stringify(variance.bySubproject ?? []).slice(0, 400)}`);
  }
  if (activities && Array.isArray(activities)) {
    const critical = activities.filter((a: any) => a.isCritical);
    const highRisk = activities.filter((a: any) => a.riskLevel === "high" || a.riskLevel === "critical");
    parts.push(`Activities: ${activities.length} total, ${critical.length} critical, ${highRisk.length} high-risk
Critical path sample: ${JSON.stringify(critical.slice(0, 5)).slice(0, 500)}
High-risk activities: ${JSON.stringify(highRisk.slice(0, 5)).slice(0, 400)}`);
    // Flag estimate integrity issues
    const badEstimates = activities.filter((a: any) => {
      const o = a.optimisticDuration ?? 0;
      const p = a.pessimisticDuration ?? 0;
      return o > 0 && p > 0 && p / o > 3;
    });
    if (badEstimates.length > 0) {
      parts.push(`Estimate integrity concerns (pessimistic/optimistic ratio > 3x): ${JSON.stringify(badEstimates.map((a: any) => ({ id: a.activityId, name: a.activityName, o: a.optimisticDuration, ml: a.mostLikelyDuration, p: a.pessimisticDuration }))).slice(0, 600)}`);
    }
  }
  if (simulation) {
    parts.push(`Monte Carlo Simulation (${simulation.runCount ?? "?"} runs):
  P10=${simulation.p10FinishDate}, P50=${simulation.p50FinishDate}
  P80=${simulation.p80FinishDate}, P90=${simulation.p90FinishDate}
  Mean duration: ${simulation.meanDurationDays ?? "?"} days, StdDev: ${simulation.stdDevDays ?? "?"} days`);
  }
  if (forwardPlan) {
    parts.push(`Forward Plan:
  Recommended finish: ${forwardPlan.recommendedFinishDate ?? "?"}
  Confidence: ${forwardPlan.confidenceStatement ?? "?"}
  Milestones: ${JSON.stringify((forwardPlan.milestones as unknown[] ?? []).slice(0, 3)).slice(0, 400)}`);
  }

  return parts.join("\n\n");
}

// ── POST /fpe/govern (mounted at /api/fpe/govern by app.ts) ──────────────────
router.post("/fpe/govern", async (req: Request, res: Response) => {
  const t0 = Date.now();
  try {
    const body = req.body as Record<string, unknown>;
    const prompt = await buildPromptWithCorpus(body);

    // Detect model source
    const ollama = await detectOllama();
    let rawResponse: string;
    let isOffline = false;
    let modelUsed: string;

    if (ollama) {
      rawResponse = await callOllama(ollama.url, ollama.model, prompt);
      isOffline = true;
      modelUsed = `${ollama.model} (Ollama local)`;
    } else {
      rawResponse = await callHostedAI(prompt);
      modelUsed = "hosted AI (cloud fallback)";
    }

    // Parse response
    let assessment: Record<string, unknown>;
    try {
      assessment = parseGovernanceResponse(rawResponse);
    } catch {
      assessment = {
        score: 50,
        verdict: "AT_RISK",
        summary: "Governance assessment could not be fully parsed. See raw output.",
        narrative: rawResponse.slice(0, 800),
        flags: [],
        governanceActions: ["Re-run governance scan with complete project data"],
        modelContext: "Parse error — raw AI output preserved",
      };
    }

    // Mint CRTA receipt
    const receiptPayload = {
      ts: new Date().toISOString(),
      projectName: body.projectName,
      score: assessment.score,
      verdict: assessment.verdict,
      modelUsed,
      promptHash: crypto.createHash("sha256").update(prompt).digest("hex").slice(0, 16),
    };
    const receipt = mintCrta(receiptPayload, "FGOV");

    res.json({
      ok: true,
      assessment,
      receipt,
      modelUsed,
      isOffline,
      inferenceMs: Date.now() - t0,
      ts: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[fpe-governor]", err);
    res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      hint: "Ensure Ollama is running (ollama serve) or hosted AI keys are configured.",
    });
  }
});

// ── GET /fpe/govern/models — list available Ollama models ─────────────────────
router.get("/fpe/govern/models", async (_req: Request, res: Response) => {
  const ollama = await detectOllama();
  if (!ollama) {
    return res.json({ online: false, models: [], recommended: PI_MODEL_GUIDE });
  }
  try {
    const r = await fetch(`${ollama.url}/api/tags`, { signal: AbortSignal.timeout(4000) });
    const d = await r.json() as { models?: { name: string; size?: number; modified_at?: string }[] };
    return res.json({
      online: true,
      ollamaUrl: ollama.url,
      models: d.models ?? [],
      activeModel: ollama.model,
      recommended: PI_MODEL_GUIDE,
    });
  } catch (e) {
    return res.status(500).json({ online: false, error: String(e), recommended: PI_MODEL_GUIDE });
  }
});

// ── Pi model guide (returned from /models endpoint) ────────────────────────────
const PI_MODEL_GUIDE = [
  {
    tier: "home",
    tierLabel: "Home Network",
    model: "llama3.2:3b",
    pullCommand: "ollama pull llama3.2:3b",
    ramRequired: "2 GB",
    inferenceTime: "~8–15 s on Pi 5",
    governanceCapability: "Schedule narrative, EVM flags, basic PERT review",
    recommended: false,
  },
  {
    tier: "enterprise",
    tierLabel: "Enterprise LAN",
    model: "llama3.1:8b",
    pullCommand: "ollama pull llama3.1:8b",
    ramRequired: "5 GB",
    inferenceTime: "~25–45 s on Pi 5",
    governanceCapability: "Full EVM analysis, ANSI/EIA-748 compliance scan, critical path governance",
    recommended: true,
  },
  {
    tier: "ot",
    tierLabel: "OT / Industrial",
    model: "deepseek-r1:7b",
    pullCommand: "ollama pull deepseek-r1:7b",
    ramRequired: "5 GB",
    inferenceTime: "~30–60 s on Pi 5",
    governanceCapability: "Reasoning model — deep schedule risk analysis, DOE-STD-7101 full compliance",
    recommended: false,
  },
  {
    tier: "nuclear",
    tierLabel: "Nuclear DMZ",
    model: "deepseek-r1:7b",
    pullCommand: "ollama pull deepseek-r1:7b",
    ramRequired: "5 GB",
    inferenceTime: "~30–60 s on Pi 5",
    governanceCapability: "DOE Order 413.3B + NRC IP 88100 compliance, MARSSIM schedule review, WCET-bounded",
    recommended: false,
  },
];

export default router;
