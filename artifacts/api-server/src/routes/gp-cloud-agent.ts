import { Router, type IRouter } from "express";
import { createHash, createPublicKey } from "node:crypto";
import { z } from "zod";
import { pool } from "@workspace/db";
import { requireAdmin, requireAuth } from "../middleware/security.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { ensureInferenceAuditTable, logInference, type InferenceAuditEvidence } from "../lib/inferenceAudit.js";
import { getGemini, isGeminiConfigured } from "../lib/geminiClient.js";
import { CMMC_L2_CONTROLS } from "./sc-cmmc-l2.js";
import { executeData } from "../services/compression/data.js";

const router: IRouter = Router();

export type GpCloudProvider = "openai" | "anthropic" | "gemini";

export interface GpCloudModelSpec {
  id: string;
  label: string;
  provider: GpCloudProvider;
  providerLabel: string;
  tier: "balanced" | "deep" | "fast";
  description: string;
}

export const GP_CLOUD_MODELS: readonly GpCloudModelSpec[] = [
  {
    id: "gpt-6.1-sol",
    label: "GPT-6.1 Sol",
    provider: "openai",
    providerLabel: "OpenAI",
    tier: "balanced",
    description: "Default balanced cloud model for Overwatch metrics, NIST 800-171/160, and platform engineering.",
  },
  {
    id: "gpt-6-astra",
    label: "GPT-6 Astra",
    provider: "openai",
    providerLabel: "OpenAI",
    tier: "deep",
    description: "Deep reasoning model for complex GP_RTOS/PCM architecture and compliance gap analysis.",
  },
  {
    id: "gpt-6-luna",
    label: "GPT-6 Luna",
    provider: "openai",
    providerLabel: "OpenAI",
    tier: "fast",
    description: "Fast high-volume cloud model for rapid telemetry and control reviews.",
  },
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    provider: "anthropic",
    providerLabel: "Anthropic",
    tier: "balanced",
    description: "Balanced Claude model for structured NIST SP 800-171 Rev. 2 and 800-160 systems engineering.",
  },
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    provider: "anthropic",
    providerLabel: "Anthropic",
    tier: "deep",
    description: "Deep reasoning Claude model for high-rigor cyber resiliency and Nucleus compression reviews.",
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    provider: "anthropic",
    providerLabel: "Anthropic",
    tier: "fast",
    description: "Fast Claude model for quick operational checklists and Overwatch triage.",
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    provider: "gemini",
    providerLabel: "Google Gemini",
    tier: "deep",
    description: "Multi-step reasoning Gemini model for GP_RTOS timing, PCM telemetry, and code-level audits.",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    provider: "gemini",
    providerLabel: "Google Gemini",
    tier: "fast",
    description: "Fast Gemini model for high-throughput cloud queries and metric summaries.",
  },
] as const;

const FOCUS_LABELS: Record<string, string> = {
  "overwatch-cyber": "Cybersecurity & Overwatch Metrics (NIST SP 800-171 Rev. 2 & NIST SP 800-160)",
  "nucleus-compression": "Nucleus Compression & Codec Telemetry",
  "gp-rtos-pcm": "GP_RTOS with PCM (Deterministic Control & Monitoring)",
  "general": "Full-Platform Cloud Engineering & Governance",
};

const chatBodySchema = z.object({
  modelId: z.string().min(1).max(120),
  prompt: z.string().min(1).max(8000),
  focusArea: z.enum(["overwatch-cyber", "nucleus-compression", "gp-rtos-pcm", "general"]).default("overwatch-cyber"),
  context: z.string().max(24000).optional(),
  approvedCloudProcessing: z.literal(true),
});

function isProviderConfigured(provider: GpCloudProvider): boolean {
  if (provider === "openai") {
    return Boolean(
      (process.env.AI_INTEGRATIONS_OPENAI_BASE_URL && process.env.AI_INTEGRATIONS_OPENAI_API_KEY) ||
      process.env.OPENAI_API_KEY,
    );
  }
  if (provider === "anthropic") {
    return Boolean(process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL && process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY);
  }
  return isGeminiConfigured();
}

function buildGpSystemPrompt(focusArea: string): string {
  const focusLabel = FOCUS_LABELS[focusArea] ?? FOCUS_LABELS["overwatch-cyber"];
  return [
    "You are GP, Guardian Posse's cloud-native online engineering and cybersecurity agent.",
    `Active focus: ${focusLabel}.`,
    "Core platform pillars:",
    "1. Nucleus Compression — lossless, verifiable payload compression and telemetry framing.",
    "2. GP_RTOS with PCM (Precision Control & Monitoring) — deterministic scheduling, bounded timing, and verifiable operational metrics.",
    "3. Cybersecurity & Overwatch principles grounded in:",
    "   - NIST SP 800-171 Revision 2 (110 requirements for protecting controlled information and CMMC Level 2 readiness — do not silently substitute Revision 3).",
    "   - NIST SP 800-160 Volume 1 (Systems Security Engineering) and Volume 2 (Developing Cyber-Resilient Systems) — use native 800-160 engineering elements and resiliency techniques without conflating them with 800-53 controls.",
    "Strict honesty and operational boundaries:",
    "- This is an online cloud advisory session; no offline desktop install or local Ollama runtime is required.",
    "- Distinguish supplied facts, engineering assumptions, missing evidence, and recommended next steps.",
    "- Never claim independent certification, completed assessment sign-off, live device inspection, or autonomous command execution.",
    "- Never ask for secrets, API keys, passwords, private keys, or controlled/classified data.",
    "- Do not mention internal hosting vendors or third-party cloud infrastructure brand names.",
    "Respond in clear, structured Markdown with concrete metrics, NIST SP 800-171 / 800-160 references where relevant, and practical next actions.",
  ].join("\n");
}

async function callOpenAI(modelId: string, systemPrompt: string, userContent: string): Promise<{ text: string; resolvedModel: string; totalTokens?: number }> {
  const baseUrl = (process.env.AI_INTEGRATIONS_OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY || "";
  if (!apiKey) throw new Error("OpenAI cloud key is not configured on this Hub.");

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model: modelId,
      max_completion_tokens: 4096,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
    }),
  });
  if (!resp.ok) {
    throw new Error(`OpenAI cloud request failed (HTTP ${resp.status}).`);
  }
  const data = await resp.json() as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new Error("OpenAI returned an empty response.");
  return {
    text,
    resolvedModel: data.model || modelId,
    totalTokens: typeof data.usage?.total_tokens === "number" ? data.usage.total_tokens : undefined,
  };
}

async function callAnthropic(modelId: string, systemPrompt: string, userContent: string): Promise<{ text: string; resolvedModel: string; totalTokens?: number }> {
  const baseUrl = (process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL || "").replace(/\/$/, "");
  const apiKey = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || "";
  if (!baseUrl || !apiKey) throw new Error("Anthropic cloud key is not configured on this Hub.");

  // Omit temperature/top_p/top_k for current Claude 5.5 models.
  const resp = await fetch(`${baseUrl}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model: modelId,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: "user", content: userContent }],
    }),
  });
  if (!resp.ok) {
    throw new Error(`Anthropic cloud request failed (HTTP ${resp.status}).`);
  }
  const data = await resp.json() as {
    model?: string;
    content?: Array<{ type?: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const text = (data.content ?? [])
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n")
    .trim();
  if (!text) throw new Error("Anthropic returned an empty response.");
  const totalTokens =
    typeof data.usage?.input_tokens === "number" && typeof data.usage?.output_tokens === "number"
      ? data.usage.input_tokens + data.usage.output_tokens
      : undefined;
  return { text, resolvedModel: data.model || modelId, totalTokens };
}

async function callGemini(modelId: string, systemPrompt: string, userContent: string): Promise<{ text: string; resolvedModel: string; totalTokens?: number }> {
  const ai = getGemini();
  const response = await ai.models.generateContent({
    model: modelId,
    contents: userContent,
    config: {
      systemInstruction: systemPrompt,
      maxOutputTokens: 4096,
    },
  });
  const text = (response.text ?? "").trim();
  if (!text) throw new Error("Google Gemini returned an empty response.");
  const totalTokens = typeof response.usageMetadata?.totalTokenCount === "number"
    ? response.usageMetadata.totalTokenCount
    : undefined;
  return { text, resolvedModel: modelId, totalTokens };
}

// Available to all signed-in users.
router.get("/models", requireAuth, (_req, res): void => {
  res.setHeader("Cache-Control", "no-store");
  const models = GP_CLOUD_MODELS.map((m) => ({
    ...m,
    available: isProviderConfigured(m.provider),
  }));
  res.json({
    agent: "gp",
    name: "GP",
    mode: "cloud-online",
    requiresOfflineDesktop: false,
    frameworks: [
      "NIST SP 800-171 Rev. 2",
      "NIST SP 800-160 Vol. 1 & Vol. 2",
      "Nucleus Compression",
      "GP_RTOS + PCM",
      "Overwatch Cybersecurity Metrics",
    ],
    focusAreas: Object.entries(FOCUS_LABELS).map(([id, label]) => ({ id, label })),
    models,
    defaultModelId: models.find((m) => m.available)?.id ?? "gpt-6.1-sol",
  });
});

router.post("/chat", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const actor = spiderclawInferenceActor(req) ?? "authenticated-user";
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide a prompt, valid cloud model, and explicit cloud-processing approval." });
    return;
  }

  const { modelId, prompt, focusArea, context } = parsed.data;
  const spec = GP_CLOUD_MODELS.find((m) => m.id === modelId);
  if (!spec) {
    res.status(400).json({ error: "Selected cloud model is not in the approved GP catalog." });
    return;
  }
  if (!isProviderConfigured(spec.provider)) {
    res.status(503).json({ error: `${spec.providerLabel} cloud key is not currently configured on this Hub.` });
    return;
  }

  const systemPrompt = buildGpSystemPrompt(focusArea);
  const userPayload = context?.trim()
    ? `${prompt.trim()}\n\nApproved non-CUI context:\n${context.trim()}`
    : prompt.trim();

  const started = Date.now();
  try {
    const result =
      spec.provider === "openai"
        ? await callOpenAI(spec.id, systemPrompt, userPayload)
        : spec.provider === "anthropic"
          ? await callAnthropic(spec.id, systemPrompt, userPayload)
          : await callGemini(spec.id, systemPrompt, userPayload);

    const durationMs = Math.max(0, Date.now() - started);
    const receiptHash = createHash("sha256")
      .update(`${actor}\0${spec.id}\0${focusArea}\0${userPayload}\0${result.text}`, "utf8")
      .digest("hex");

    let evidence: InferenceAuditEvidence = {
      status: "UNAVAILABLE",
      governance: "UNAVAILABLE",
      receiverAdmission: "NOT_VERIFIED",
    };
    try {
      evidence = await logInference({
        userLabel: actor,
        model: result.resolvedModel,
        route: `gp-cloud/${spec.provider}/${focusArea}`,
        prompt: userPayload,
        response: result.text,
        durationMs,
        ...(result.totalTokens !== undefined ? { tokenCount: result.totalTokens } : {}),
        sourceKind: "model",
        outcome: "succeeded",
      });
    } catch {
      // Non-fatal: still return receiptHash and honest evidence status.
    }

    res.json({
      ok: true,
      agent: "gp",
      provider: spec.provider,
      providerLabel: spec.providerLabel,
      modelId: spec.id,
      resolvedModel: result.resolvedModel,
      focusArea,
      answer: result.text,
      durationMs,
      totalTokens: result.totalTokens ?? null,
      receiptHash,
      evidence,
    });
  } catch (err) {
    const durationMs = Math.max(0, Date.now() - started);
    const message = err instanceof Error ? err.message : "Cloud model request failed. Please retry.";
    try {
      await logInference({
        userLabel: actor,
        model: spec.id,
        route: `gp-cloud/${spec.provider}/${focusArea}`,
        prompt: userPayload,
        response: "",
        durationMs,
        sourceKind: "model",
        outcome: "failed",
      });
    } catch { /* non-fatal */ }
    res.status(503).json({ error: message });
  }
});

const HIGH_PRIORITY_CMMC_IDS = new Set([
  "IA.L2-3.5.3",  // MFA
  "SC.L2-3.13.11", // FIPS-validated cryptography
  "SC.L1-3.13.1", // Boundary protection
  "AU.L2-3.3.1",  // Audit logs
  "AC.L1-3.1.1",  // Authorized access
  "AC.L2-3.1.3",  // Control CUI flow
  "CA.L2-3.12.4", // System Security Plan
  "CA.L2-3.12.2", // Plan of Action (POA&M)
  "RA.L2-3.11.2", // Vulnerability scanning
  "IR.L2-3.6.1",  // Incident response capability
  "CM.L2-3.4.1",  // Baseline configurations
  "SI.L1-3.14.1", // Flaw remediation
]);

// Official DoD Assessment Methodology v1.2.1 SPRS deduction weights (5-pt and 3-pt practices; all others are 1-pt)
const SPRS_5_POINT_IDS = new Set([
  "AC.L1-3.1.1", "AC.L1-3.1.2", "AC.L2-3.1.12", "AC.L2-3.1.13", "AC.L2-3.1.16", "AC.L2-3.1.17", "AC.L2-3.1.18",
  "AU.L2-3.3.1", "AU.L2-3.3.5",
  "CM.L2-3.4.1", "CM.L2-3.4.2", "CM.L2-3.4.6", "CM.L2-3.4.8",
  "IA.L1-3.5.1", "IA.L1-3.5.2", "IA.L2-3.5.3", "IA.L2-3.5.10",
  "IR.L2-3.6.1", "IR.L2-3.6.2",
  "MA.L2-3.7.5",
  "MP.L2-3.8.1", "MP.L2-3.8.2", "MP.L1-3.8.3", "MP.L2-3.8.6",
  "PE.L1-3.10.1", "PE.L2-3.10.2",
  "RA.L2-3.11.2",
  "CA.L2-3.12.1", "CA.L2-3.12.2", "CA.L2-3.12.3", "CA.L2-3.12.4",
  "SC.L1-3.13.1", "SC.L2-3.13.2", "SC.L1-3.13.5", "SC.L2-3.13.6", "SC.L2-3.13.8", "SC.L2-3.13.11", "SC.L2-3.13.15", "SC.L2-3.13.16",
  "SI.L1-3.14.1", "SI.L1-3.14.2", "SI.L1-3.14.4", "SI.L1-3.14.5", "SI.L2-3.14.6",
]);

const SPRS_3_POINT_IDS = new Set([
  "AC.L2-3.1.5", "AC.L2-3.1.6", "AC.L2-3.1.7", "AC.L2-3.1.14", "AC.L2-3.1.15", "AC.L2-3.1.19", "AC.L1-3.1.20", "AC.L2-3.1.21",
  "AT.L2-3.2.1", "AT.L2-3.2.2",
  "AU.L2-3.3.2", "AU.L2-3.3.3", "AU.L2-3.3.4", "AU.L2-3.3.7", "AU.L2-3.3.8",
  "CM.L2-3.4.3", "CM.L2-3.4.4", "CM.L2-3.4.5", "CM.L2-3.4.7", "CM.L2-3.4.9",
  "IA.L2-3.5.4", "IA.L2-3.5.7",
  "IR.L2-3.6.3",
  "MA.L2-3.7.2", "MA.L2-3.7.4",
  "MP.L2-3.8.5", "MP.L2-3.8.7", "MP.L2-3.8.9",
  "PS.L2-3.9.1", "PS.L2-3.9.2",
  "PE.L1-3.10.3", "PE.L1-3.10.4", "PE.L1-3.10.5", "PE.L2-3.10.6",
  "RA.L2-3.11.1", "RA.L2-3.11.3",
  "SC.L2-3.13.4", "SC.L2-3.13.10",
  "SI.L2-3.14.3", "SI.L2-3.14.7",
]);

function sprsWeightForControl(controlId: string): 5 | 3 | 1 {
  if (SPRS_5_POINT_IDS.has(controlId)) return 5;
  if (SPRS_3_POINT_IDS.has(controlId)) return 3;
  return 1;
}

const cmmcEvidenceBodySchema = z.object({
  controlId: z.string().min(3).max(40),
  evidenceType: z.enum(["operator_note", "policy", "procedure", "config_export", "screenshot_ref"]).default("operator_note"),
  content: z.string().min(4).max(8000),
});

async function ensureCmmcEvidenceTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_cmmc_l2_evidence (
      control_id      TEXT PRIMARY KEY,
      evidence_type   TEXT NOT NULL DEFAULT 'operator_note',
      content         TEXT NOT NULL DEFAULT '',
      policy_text     TEXT,
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

const benchmarkBodySchema = z.object({
  payload: z.string().min(1).max(65_536),
  label: z.string().max(120).optional(),
  approvedCloudProcessing: z.literal(true),
});

async function safeRowCount(tableName: string): Promise<number | null> {
  if (!/^[a-z0-9_]+$/.test(tableName)) return null;
  try {
    const { rows } = await pool.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM ${tableName}`);
    const parsed = Number(rows[0]?.cnt ?? 0);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

router.get("/overwatch-summary", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const actor = spiderclawInferenceActor(req) ?? "authenticated-user";

  // 1. CMMC Level 2 (NIST SP 800-171 Rev. 2) readiness + Self-Assessment SPRS Estimate
  let cmmcStatus: "live" | "unavailable" = "live";
  const evidMap = new Map<string, { updatedAt: string; evidenceType: string; content: string }>();
  try {
    await ensureCmmcEvidenceTable();
    const { rows } = await pool.query<{
      control_id: string;
      evidence_type: string;
      content: string;
      updated_at: string;
    }>(
      "SELECT control_id, evidence_type, content, updated_at FROM sc_cmmc_l2_evidence",
    );
    for (const r of rows) {
      evidMap.set(r.control_id, {
        updatedAt: String(r.updated_at ?? ""),
        evidenceType: String(r.evidence_type ?? "operator_note"),
        content: String(r.content ?? ""),
      });
    }
  } catch {
    cmmcStatus = "unavailable";
  }

  const domainMap = new Map<string, { domainFull: string; total: number; covered: number }>();
  let sprsDeductions = 0;
  let maxPossibleDeductions = 0;
  const controls = CMMC_L2_CONTROLS.map((c) => {
    const rec = evidMap.get(c.id);
    const hasEvidence = Boolean(rec);
    const sprsWeight = sprsWeightForControl(c.id);
    maxPossibleDeductions += sprsWeight;
    if (!hasEvidence) sprsDeductions += sprsWeight;
    const entry = domainMap.get(c.domain) ?? { domainFull: c.domainFull, total: 0, covered: 0 };
    entry.total += 1;
    if (hasEvidence) entry.covered += 1;
    domainMap.set(c.domain, entry);
    return {
      ...c,
      sprsWeight,
      status: hasEvidence ? ("evidence_submitted" as const) : ("needs_evidence" as const),
      evidenceDate: rec?.updatedAt ?? null,
      evidenceType: rec?.evidenceType ?? null,
      evidenceContent: rec?.content ?? null,
      highPriority: HIGH_PRIORITY_CMMC_IDS.has(c.id),
    };
  });

  const cmmcTotal = controls.length;
  const cmmcCovered = controls.filter((c) => c.status === "evidence_submitted").length;
  const sprsScore = 110 - sprsDeductions;
  const minSprsScore = 110 - maxPossibleDeductions;
  const priorityGaps = controls
    .filter((c) => c.status === "needs_evidence" && c.highPriority)
    .sort((a, b) => b.sprsWeight - a.sprsWeight)
    .slice(0, 6);
  const domains = Array.from(domainMap.entries()).map(([domain, d]) => ({
    domain,
    domainFull: d.domainFull,
    total: d.total,
    covered: d.covered,
    pct: d.total > 0 ? Math.round((d.covered / d.total) * 100) : 0,
  }));

  // 2. AI Governance receipt feed (operator-scoped)
  let receiptsStatus: "live" | "unavailable" = "live";
  let recentReceipts: Array<{
    id: number;
    createdAt: string;
    model: string;
    route: string;
    durationMs: number;
    tokenCount: number | null;
    sourceKind: string;
    receiptHash: string | null;
    outcome: string | null;
  }> = [];
  let receiptStats = {
    totalRecords: 0,
    modelCalls: 0,
    avgDurationMs: 0,
    totalTokens: 0,
  };
  try {
    await ensureInferenceAuditTable();
    const { rows } = await pool.query<{
      id: number;
      created_at: string;
      model: string;
      route: string;
      duration_ms: number;
      token_count: number | null;
      source_kind: string;
      receipt_hash: string | null;
      outcome: string | null;
    }>(
      `SELECT id, created_at, model, route, duration_ms, token_count, source_kind, receipt_hash,
              receipt->>'outcome' AS outcome
       FROM sc_inference_audit
       WHERE user_label = $1
       ORDER BY id DESC
       LIMIT 12`,
      [actor],
    );
    recentReceipts = rows.map((r) => ({
      id: Number(r.id),
      createdAt: String(r.created_at),
      model: r.model,
      route: r.route,
      durationMs: Number(r.duration_ms ?? 0),
      tokenCount: r.token_count != null ? Number(r.token_count) : null,
      sourceKind: r.source_kind,
      receiptHash: r.receipt_hash ?? null,
      outcome: r.outcome ?? null,
    }));

    const { rows: [statsRow] } = await pool.query<{
      total_records: string;
      model_calls: string;
      avg_duration_ms: string;
      total_tokens: string;
    }>(
      `SELECT COUNT(*)::text AS total_records,
              COUNT(*) FILTER (WHERE source_kind = 'model')::text AS model_calls,
              COALESCE(ROUND(AVG(duration_ms) FILTER (WHERE source_kind = 'model')), 0)::text AS avg_duration_ms,
              COALESCE(SUM(token_count) FILTER (WHERE source_kind = 'model'), 0)::text AS total_tokens
       FROM sc_inference_audit
       WHERE user_label = $1`,
      [actor],
    );
    if (statsRow) {
      receiptStats = {
        totalRecords: Number(statsRow.total_records ?? 0),
        modelCalls: Number(statsRow.model_calls ?? 0),
        avgDurationMs: Number(statsRow.avg_duration_ms ?? 0),
        totalTokens: Number(statsRow.total_tokens ?? 0),
      };
    }
  } catch {
    receiptsStatus = "unavailable";
  }

  // 3. Nucleus Field Compression Telemetry
  let telemetryStatus: "live" | "unavailable" = "live";
  let fieldTelemetry = {
    activeNodes: 0,
    totalReceipts: 0,
    verifiedChains: 0,
    totalOriginalBytes: 0,
    avgCompressionRatio: null as number | null,
    recentFieldReceipts: [] as Array<{
      receiptId: string;
      nodeId: string;
      eventTs: string;
      originalBytes: number;
      compressionRatio: number | null;
      chainValid: boolean | null;
      runtimeVersion: string | null;
    }>,
  };
  try {
    const [nodesRes, aggRes, recentRes] = await Promise.all([
      pool.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM nucleus_field_nodes WHERE active = true"),
      pool.query<{
        total_receipts: string;
        verified_chains: string;
        total_bytes: string;
        avg_ratio: number | null;
      }>(
        `SELECT COUNT(*)::text AS total_receipts,
                COUNT(*) FILTER (WHERE chain_valid = true)::text AS verified_chains,
                COALESCE(SUM(original_bytes), 0)::text AS total_bytes,
                AVG(compression_ratio) FILTER (WHERE compression_ratio IS NOT NULL AND compression_ratio > 0) AS avg_ratio
         FROM nucleus_field_receipts`,
      ),
      pool.query<{
        receipt_id: string;
        node_id: string;
        event_ts: string;
        original_bytes: string;
        compression_ratio: number | null;
        chain_valid: boolean | null;
        runtime_version: string | null;
      }>(
        `SELECT receipt_id, node_id, event_ts, original_bytes, compression_ratio, chain_valid, runtime_version
         FROM nucleus_field_receipts
         ORDER BY event_ts DESC
         LIMIT 6`,
      ),
    ]);
    const agg = aggRes.rows[0];
    fieldTelemetry = {
      activeNodes: Number(nodesRes.rows[0]?.cnt ?? 0),
      totalReceipts: Number(agg?.total_receipts ?? 0),
      verifiedChains: Number(agg?.verified_chains ?? 0),
      totalOriginalBytes: Number(agg?.total_bytes ?? 0),
      avgCompressionRatio: agg?.avg_ratio != null ? Number(Number(agg.avg_ratio).toFixed(2)) : null,
      recentFieldReceipts: recentRes.rows.map((r) => ({
        receiptId: String(r.receipt_id),
        nodeId: String(r.node_id),
        eventTs: String(r.event_ts),
        originalBytes: Number(r.original_bytes ?? 0),
        compressionRatio: r.compression_ratio != null ? Number(Number(r.compression_ratio).toFixed(2)) : null,
        chainValid: r.chain_valid,
        runtimeVersion: r.runtime_version ?? null,
      })),
    };
  } catch {
    telemetryStatus = "unavailable";
  }

  // 4. Cloud Products launcher with optional live counts
  const [crmDeals, crmContacts, scoutJobs, scoutCandidates] = await Promise.all([
    safeRowCount("crm_deals"),
    safeRowCount("crm_contacts"),
    safeRowCount("talent_jobs"),
    safeRowCount("talent_candidates"),
  ]);

  const cloudProducts = [
    {
      id: "guardian-crm",
      name: "Guardian CRM",
      href: "/guardian-crm/",
      category: "Revenue & Operations",
      description: "Deals, contacts, follow-ups, meetings, and governed work orders.",
      metricLabel:
        crmDeals !== null && crmContacts !== null
          ? `${crmDeals} deals · ${crmContacts} contacts`
          : crmContacts !== null
            ? `${crmContacts} contacts`
            : "Cloud CRM",
    },
    {
      id: "talent-scout",
      name: "Talent Scout",
      href: "/kojie-talent-scout/",
      category: "Engineering Recruiting",
      description: "BEM-calibrated candidate matching, resume vault, and recruiting pipeline.",
      metricLabel:
        scoutJobs !== null && scoutCandidates !== null
          ? `${scoutJobs} jobs · ${scoutCandidates} candidates`
          : "Recruiting Suite",
    },
    {
      id: "ai-governance-evidence",
      name: "AI Governance & CMMC",
      href: "/ai-governance-evidence/",
      category: "Compliance & Audit",
      description: "NIST SP 800-171 Rev. 2 evidence hub, CMMC scorecards, and review records.",
      metricLabel: `${cmmcCovered}/${cmmcTotal} practices with evidence`,
    },
    {
      id: "nucleus-grid",
      name: "Nucleus Grid & Telemetry",
      href: "/guardianposse-grid/",
      category: "Compression & RTOS",
      description: "Nucleus NC2 lossless codec, VeriGate CRTA pipeline, and GP_RTOS + PCM.",
      metricLabel:
        fieldTelemetry.activeNodes > 0
          ? `${fieldTelemetry.activeNodes} active nodes`
          : "Browser benchmark ready",
    },
    {
      id: "verified-legal-ai",
      name: "Verified Legal AI",
      href: "/verified-legal-ai/",
      category: "Legal Verification",
      description: "Replay-identity legal review, LCRA citation chains, and audit packs.",
      metricLabel: "LCRA receipted",
    },
    {
      id: "kojie-tools",
      name: "Engineering Calculators",
      href: "/kojie-tools/",
      category: "Field Engineering",
      description: "Nuclear, MARSSIM, electrical, mechanical, and ICS engineering tools.",
      metricLabel: "270+ calculators",
    },
  ];

  res.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    cloudProducts,
    cmmc: {
      status: cmmcStatus,
      total: cmmcTotal,
      covered: cmmcCovered,
      remaining: cmmcTotal - cmmcCovered,
      pct: cmmcTotal > 0 ? Math.round((cmmcCovered / cmmcTotal) * 100) : 0,
      sprsScore,
      maxSprsScore: 110,
      minSprsScore,
      sprsDeductions,
      sprsDisclaimer: "Self-assessment estimate from submitted evidence records; not an official C3PAO or DoD SPRS score.",
      domains,
      priorityGaps,
      controls,
    },
    governanceReceipts: {
      status: receiptsStatus,
      stats: receiptStats,
      recent: recentReceipts,
    },
    compressionTelemetry: {
      status: telemetryStatus,
      ...fieldTelemetry,
    },
  });
});

router.post("/compression-benchmark", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const actor = spiderclawInferenceActor(req) ?? "authenticated-user";
  const parsed = benchmarkBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide a non-empty non-CUI sample payload (up to 64 KiB) with cloud-processing approval." });
    return;
  }

  const input = Buffer.from(parsed.data.payload, "utf8");
  const label = (parsed.data.label?.trim() || "Browser sample").slice(0, 120);

  try {
    const execution = await executeData(input, async () => {});
    const originalBytes = input.length;
    const compressedBytes = execution.output.length;
    const compressionRatio = compressedBytes > 0 ? Number((originalBytes / compressedBytes).toFixed(2)) : 1;
    const bandwidthSavedPct = originalBytes > 0
      ? Number((((originalBytes - compressedBytes) / originalBytes) * 100).toFixed(1))
      : 0;
    const gzipBytes = execution.baseline.bytes;
    const gzipSavedPct = originalBytes > 0
      ? Number((((originalBytes - gzipBytes) / originalBytes) * 100).toFixed(1))
      : 0;

    let evidence: InferenceAuditEvidence = {
      status: "UNAVAILABLE",
      governance: "UNAVAILABLE",
      receiverAdmission: "NOT_VERIFIED",
    };
    try {
      evidence = await logInference({
        userLabel: actor,
        model: execution.encoder,
        route: "gp-cloud/compression-benchmark",
        prompt: `${label} (${originalBytes} bytes)`,
        response: JSON.stringify({
          originalBytes,
          compressedBytes,
          compressionRatio,
          bandwidthSavedPct,
          restoredSha256: execution.restoredSha256,
          pcmVerdict: execution.pcmVerdict,
        }),
        durationMs: Math.max(1, Math.round(execution.encodeMs + execution.verifyMs)),
        sourceKind: "deterministic",
        outcome: "succeeded",
      });
    } catch { /* non-fatal */ }

    res.json({
      ok: true,
      label,
      encoder: execution.encoder,
      strategy: execution.details.strategy,
      originalBytes,
      compressedBytes,
      framingBytes: execution.details.framingBytesIncludedInOutput,
      compressionRatio,
      bandwidthSavedPct,
      encodeMs: Number(execution.encodeMs.toFixed(3)),
      verifyMs: Number(execution.verifyMs.toFixed(3)),
      totalMs: Number((execution.encodeMs + execution.verifyMs).toFixed(3)),
      restoredSha256: execution.restoredSha256,
      pcmVerdict: execution.pcmVerdict,
      gzipBaseline: {
        encoder: execution.baseline.encoder,
        bytes: gzipBytes,
        savedPct: gzipSavedPct,
        encodeMs: Number(execution.baseline.encodeMs.toFixed(3)),
      },
      evidence,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Nucleus compression benchmark failed.";
    res.status(500).json({ error: message });
  }
});

router.post("/cmmc-evidence", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const actor = spiderclawInferenceActor(req) ?? "authenticated-user";
  const parsed = cmmcEvidenceBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide a valid CMMC controlId, evidenceType, and evidence description (at least 4 characters)." });
    return;
  }

  const { controlId, evidenceType, content } = parsed.data;
  const control = CMMC_L2_CONTROLS.find((c) => c.id === controlId);
  if (!control) {
    res.status(404).json({ error: `Unknown CMMC practice: ${controlId}` });
    return;
  }

  const started = Date.now();
  try {
    await ensureCmmcEvidenceTable();
    await pool.query(
      `INSERT INTO sc_cmmc_l2_evidence (control_id, evidence_type, content)
       VALUES ($1, $2, $3)
       ON CONFLICT (control_id) DO UPDATE
         SET evidence_type = EXCLUDED.evidence_type,
             content = EXCLUDED.content,
             updated_at = NOW()`,
      [controlId, evidenceType, content.trim()],
    );

    const receiptHash = createHash("sha256")
      .update(`${actor}\0${controlId}\0${evidenceType}\0${content.trim()}`, "utf8")
      .digest("hex");

    let evidence: InferenceAuditEvidence = {
      status: "UNAVAILABLE",
      governance: "UNAVAILABLE",
      receiverAdmission: "NOT_VERIFIED",
    };
    try {
      evidence = await logInference({
        userLabel: actor,
        model: "CMMC-L2-Evidence-Registry",
        route: `gp-cloud/cmmc-evidence/${controlId}`,
        prompt: `${controlId} (${evidenceType})`,
        response: JSON.stringify({ controlId, evidenceType, receiptHash }),
        durationMs: Math.max(1, Date.now() - started),
        sourceKind: "deterministic",
        outcome: "succeeded",
      });
    } catch { /* non-fatal */ }

    res.json({
      ok: true,
      controlId,
      evidenceType,
      receiptHash,
      evidence,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save CMMC evidence.";
    res.status(500).json({ error: message });
  }
});

const enrollFieldNodeBodySchema = z.object({
  nodeId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/),
  nodeLabel: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 ._:-]{0,127}$/),
  credentialId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/),
  publicKey: z.string().min(40).max(2048),
  platform: z.string().max(127).optional(),
});

router.post("/enroll-field-node", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const actor = spiderclawInferenceActor(req) ?? "authenticated-admin";
  const parsed = enrollFieldNodeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide valid nodeId, nodeLabel, credentialId, and an Ed25519 public key PEM." });
    return;
  }

  const { nodeId, nodeLabel, credentialId, publicKey, platform } = parsed.data;
  let pem: string;
  let fingerprint: string;
  try {
    const keyObj = createPublicKey(publicKey.trim());
    if (keyObj.asymmetricKeyType !== "ed25519") {
      res.status(400).json({ error: "Public key must be an Ed25519 key." });
      return;
    }
    pem = keyObj.export({ type: "spki", format: "pem" }).toString().trim();
    const der = keyObj.export({ type: "spki", format: "der" });
    fingerprint = createHash("sha256").update(der).digest("hex");
  } catch {
    res.status(400).json({ error: "Could not parse Ed25519 public key PEM. Paste the full BEGIN/END PUBLIC KEY block." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS nucleus_field_nodes (
      node_id text PRIMARY KEY, node_label text NOT NULL, mode text NOT NULL, platform text,
      current_credential_id text NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true,
      registered_at timestamptz NOT NULL DEFAULT NOW(), revoked_at timestamptz,
      last_heartbeat_at timestamptz, last_receipt_at timestamptz, uptime_ms bigint NOT NULL DEFAULT 0,
      sessions_total bigint NOT NULL DEFAULT 0, blocks_total bigint NOT NULL DEFAULT 0, last_chain_head text,
      last_heartbeat_sequence bigint NOT NULL DEFAULT 0, last_receipt_sequence bigint NOT NULL DEFAULT 0,
      last_heartbeat_signature text, last_heartbeat_event_digest text, owner_id text
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS nucleus_field_credentials (
      credential_id text PRIMARY KEY, node_id text NOT NULL REFERENCES nucleus_field_nodes(node_id),
      public_key text NOT NULL, public_key_fingerprint text NOT NULL, enrolled_at timestamptz NOT NULL DEFAULT NOW(),
      revoked_at timestamptz, active boolean NOT NULL DEFAULT true
    )`);

    await client.query("BEGIN");
    const existing = await client.query<{ current_credential_id: string }>(
      "SELECT current_credential_id FROM nucleus_field_nodes WHERE node_id = $1 FOR UPDATE",
      [nodeId],
    );
    if (existing.rowCount && existing.rows[0]) {
      const prevCred = existing.rows[0].current_credential_id;
      if (prevCred !== credentialId) {
        await client.query(
          "UPDATE nucleus_field_credentials SET active = false, revoked_at = NOW() WHERE credential_id = $1",
          [prevCred],
        );
      }
      await client.query(
        `INSERT INTO nucleus_field_credentials(credential_id, node_id, public_key, public_key_fingerprint, active, revoked_at)
         VALUES($1, $2, $3, $4, true, NULL)
         ON CONFLICT (credential_id) DO UPDATE
           SET public_key = EXCLUDED.public_key,
               public_key_fingerprint = EXCLUDED.public_key_fingerprint,
               active = true,
               revoked_at = NULL`,
        [credentialId, nodeId, pem, fingerprint],
      );
      await client.query(
        `UPDATE nucleus_field_nodes
           SET node_label = $2, platform = COALESCE($3, platform), current_credential_id = $4, active = true, revoked_at = NULL
         WHERE node_id = $1`,
        [nodeId, nodeLabel, platform ?? "linux-arm64", credentialId],
      );
    } else {
      await client.query(
        `INSERT INTO nucleus_field_nodes(node_id, node_label, mode, platform, current_credential_id, owner_id)
         VALUES($1, $2, 'encoder', $3, $4, $5)`,
        [nodeId, nodeLabel, platform ?? "linux-arm64", credentialId, actor],
      );
      await client.query(
        `INSERT INTO nucleus_field_credentials(credential_id, node_id, public_key, public_key_fingerprint)
         VALUES($1, $2, $3, $4)`,
        [credentialId, nodeId, pem, fingerprint],
      );
    }
    await client.query("COMMIT");

    try {
      await logInference({
        userLabel: actor,
        model: "Nucleus-Field-Enrollment",
        route: `gp-cloud/enroll-field-node/${nodeId}`,
        prompt: `${nodeId} (${credentialId})`,
        response: JSON.stringify({ nodeId, credentialId, fingerprint }),
        durationMs: 1,
        sourceKind: "deterministic",
        outcome: "succeeded",
      });
    } catch { /* non-fatal */ }

    res.json({ ok: true, nodeId, nodeLabel, credentialId, publicKeyFingerprint: fingerprint });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    const message = err instanceof Error ? err.message : "Could not enroll field node.";
    res.status(500).json({ error: message });
  } finally {
    client.release();
  }
});

export default router;
