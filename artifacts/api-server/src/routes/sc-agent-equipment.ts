/**
 * Agent Equipment — FAM-AEQ · Inventions AEQI (GP-#1090) + AEQP (GP-#1089)
 * Internet probe, AI mode switcher, and pre-deployment readiness checklist.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { ensureInferenceAuditTable } from "../lib/inferenceAudit.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";

const router = Router();

// ── Internet Probe + Mode info ────────────────────────────────────────────────

router.get("/agent/internet-probe", async (_req, res) => {
  const ep = resolveOpenAICompatEndpoint();
  let online = false;
  let latencyMs: number | null = null;

  try {
    const start = Date.now();
    const r = await fetch("https://dns.google/resolve?name=example.com&type=A", {
      signal: AbortSignal.timeout(5_000),
    });
    latencyMs = Date.now() - start;
    online = r.ok;
  } catch { /* offline */ }

  res.json({
    online,
    latencyMs,
    currentProvider: ep.isLocal ? "local" : "hosted",
    model: ep.model,
    baseUrl: ep.baseUrl,
    recommendation: online && !ep.isLocal
      ? "Hosted AI active — full capability available."
      : online && ep.isLocal
      ? "Online but local AI configured — set AI_PROVIDER_DEFAULT=hosted to use cloud."
      : "Offline — local AI required. Ensure Ollama is running.",
  });
});

// ── Pre-Deploy Readiness Checklist ────────────────────────────────────────────

router.get("/agent/checklist", async (req, res) => {
  // Resolve the actual configured provider (not forced-local) so that
  // when the deployment uses a hosted AI provider, Ollama checks are
  // correctly classified as "info" (not applicable) rather than "fail".
  const ep = resolveOpenAICompatEndpoint({});
  const ollamaBase = ep.isLocal
    ? ep.baseUrl.replace(/\/v1\/?$/, "")
    : "http://localhost:11434";

  // Run all checks in parallel for speed
  const [internetResult, ollamaResult, ragResult, jobsResult] = await Promise.allSettled([
    // 1. Internet
    fetch("https://dns.google/resolve?name=example.com&type=A", { signal: AbortSignal.timeout(4_000) })
      .then(r => ({ ok: r.ok })).catch(() => ({ ok: false })),

    // 2. Ollama models
    fetch(`${ollamaBase}/api/tags`, { signal: AbortSignal.timeout(3_000) })
      .then(r => r.json() as Promise<{ models?: { name: string; digest?: unknown }[] }>)
      .catch(() => ({ models: [] as { name: string; digest?: unknown }[] })),

    // 3. RAG corpus
    pool.query<{ doc_count: string; chunk_count: string }>(`
      SELECT COUNT(DISTINCT d.id)::text AS doc_count, COUNT(c.id)::text AS chunk_count
      FROM sc_rag_docs d LEFT JOIN sc_rag_chunks c ON c.doc_id = d.id
    `).catch(() => ({ rows: [{ doc_count: "0", chunk_count: "0" }] })),

    // 4. Active scheduled jobs
    pool.query<{ ct: string }>(
      `SELECT COUNT(*)::text AS ct FROM sc_ai_jobs WHERE enabled = TRUE`
    ).catch(() => ({ rows: [{ ct: "0" }] })),
  ]);

  const online = internetResult.status === "fulfilled" && internetResult.value.ok;
  const inventory = ollamaResult.status === "fulfilled" && Array.isArray(ollamaResult.value.models)
    ? ollamaResult.value.models.filter(m => typeof m?.name === "string")
    : [];
  const models = inventory.map(m => m.name);
  const exact = inventory.filter(m => m.name === ep.model || (!ep.model.includes(":") && m.name === `${ep.model}:latest`));
  const candidateDigest = exact.length === 1 ? exact[0].digest : undefined;
  const modelDigest = ep.isLocal && process.env.SPIDERCLAW_LOCAL_COMMANDS === "1" &&
    typeof candidateDigest === "string" && /^(?:sha256:)?[0-9a-f]{64}$/i.test(candidateDigest)
    ? candidateDigest : undefined;
  const ollamaOk = models.length > 0;
  const modelInstalled = models.some(m => m.startsWith(ep.model.split(":")[0]));

  const ragRows = ragResult.status === "fulfilled"
    ? (ragResult.value as { rows: { doc_count: string; chunk_count: string }[] }).rows
    : [{ doc_count: "0", chunk_count: "0" }];
  const ragDocs = parseInt(ragRows[0]?.doc_count ?? "0");
  const ragChunks = parseInt(ragRows[0]?.chunk_count ?? "0");

  const jobRows = jobsResult.status === "fulfilled"
    ? (jobsResult.value as { rows: { ct: string }[] }).rows
    : [{ ct: "0" }];
  const activeJobs = parseInt(jobRows[0]?.ct ?? "0");

  // Check inference audit + command history tables exist
  let auditRows = 0;
  let auditAvailable = false;
  let commandRows = 0;
  try {
    await ensureInferenceAuditTable();
    const { rows: ar } = await pool.query<{ ct: string }>(
      `SELECT COUNT(*)::text AS ct FROM sc_inference_audit WHERE user_label=$1 AND source_kind='model'`,
      [spiderclawInferenceActor(req)]
    );
    auditRows = parseInt(ar[0]?.ct ?? "0");
    auditAvailable = true;
  } catch { /* Unavailable is not an observed zero. */ }
  try {
    const { rows: cr } = await pool.query<{ ct: string }>(
      `SELECT COUNT(*)::text AS ct FROM sc_command_history`
    );
    commandRows = parseInt(cr[0]?.ct ?? "0");
  } catch { /* table not yet created */ }

  const items = [
    {
      id: "ollama",
      label: "Ollama running",
      // Not applicable when using a hosted AI provider — Ollama is only
      // required for fully-offline / local-first deployments.
      status: ep.isLocal ? (ollamaOk ? "pass" : "fail") : "info",
      detail: ep.isLocal
        ? (ollamaOk ? `${models.length} model(s) available` : "Ollama not reachable at localhost:11434")
        : "Hosted AI provider active — Ollama not required for this deployment",
    },
    {
      id: "model",
      label: "Configured model installed",
      status: ep.isLocal
        ? (modelInstalled ? "pass" : ollamaOk ? "warn" : "fail")
        : "info",
      detail: ep.isLocal
        ? (modelInstalled ? `${ep.model} ✓` : `${ep.model} not found — run: ollama pull ${ep.model}`)
        : `Using hosted model: ${ep.model}`,
    },
    {
      id: "rag",
      label: "RAG skill corpus loaded",
      status: ragDocs >= 3 ? "pass" : ragDocs > 0 ? "warn" : (ep.isLocal ? "fail" : "warn"),
      detail: ragDocs === 0
        ? "No documents — ingest cybersecurity/compliance docs into RAG"
        : `${ragDocs} doc(s), ${ragChunks} chunk(s) embedded`,
    },
    {
      id: "internet",
      label: "Internet connectivity",
      status: online ? "pass" : "warn",
      detail: online ? "Online — hosted AI fallback available" : "Offline — local-only mode active",
    },
    {
      id: "jobs",
      label: "Daily ops jobs scheduled",
      status: activeJobs >= 1 ? "pass" : "warn",
      detail: activeJobs === 0
        ? "No scheduled jobs — create a daily briefing job"
        : `${activeJobs} active job(s)`,
    },
    {
      id: "audit",
      label: "Inference audit trail",
      status: !auditAvailable ? "warn" : auditRows > 0 ? "pass" : "info",
      detail: !auditAvailable ? "Audit storage unavailable — inspect the Hub database connection, then refresh" :
        auditRows === 0 ? "Recording is automatic. Run a model check above to create the first real observation." :
        `${auditRows} model attempt(s) retained for this operator. Verify a receipt above; retention is not receiver admission.`,
    },
    {
      id: "command",
      label: "Command history chain",
      status: commandRows > 0 ? "pass" : "info",
      detail: commandRows === 0 ? "No commands executed yet" : `${commandRows} commands in chain`,
    },
  ];

  const passCount = items.filter(i => i.status === "pass").length;
  const failCount = items.filter(i => i.status === "fail").length;
  const warnCount = items.filter(i => i.status === "warn").length;

  let readiness: "ready" | "partial" | "not-ready";
  if (failCount === 0 && warnCount === 0) readiness = "ready";
  else if (failCount === 0) readiness = "partial";
  else readiness = "not-ready";

  res.json({
    readiness,
    passCount,
    warnCount,
    failCount,
    provider: { isLocal: ep.isLocal, model: ep.model, baseUrl: ep.baseUrl },
    online,
    models,
    ...(modelDigest ? { modelDigest } : {}),
    items,
    ts: new Date().toISOString(),
  });
});

export default router;
