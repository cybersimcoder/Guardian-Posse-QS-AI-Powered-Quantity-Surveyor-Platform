/**
 * fda-corpus.ts — FAM-FDA Free Model Domain Adaptation
 * GP-#2376–#2379 · Patent Pending FDA-CR · Filed 2026-08-15
 *
 * GP corpus RAG layer: index GP-domain knowledge, retrieve relevant chunks,
 * inject into free model (Ollama) prompts for grounded, citation-accurate inference.
 *
 * Routes:
 *   POST /fda/corpus/ingest        — add a corpus chunk (CMMC practice, NRC reg, GP spec)
 *   POST /fda/corpus/query         — retrieve top-K relevant chunks for a query
 *   POST /fda/infer                — RAG → free model (Ollama) inference
 *   GET  /fda/status               — corpus stats + model availability
 *   GET  /fda/corpus/chunks        — list corpus chunks (paginated)
 *   DELETE /fda/corpus/:id         — remove a chunk
 */

import { Router, type Request, type Response } from "express";
import { requireAuth } from "../middleware/security.js";
import { pool } from "@workspace/db";
import { cpCompress, cpDecompress } from "../lib/nucleusCompress.js";

const router = Router();

// ── Bootstrap: fda_corpus_chunks table ──────────────────────────────────────
// Uses text similarity (pg_trgm) rather than pgvector to avoid extension dependency.
// pgvector can be added later; trigram search is effective for domain retrieval.
pool.query(`
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE TABLE IF NOT EXISTS fda_corpus_chunks (
    id                SERIAL PRIMARY KEY,
    framework         TEXT NOT NULL,
    section_id        TEXT NOT NULL,
    title             TEXT NOT NULL,
    content           TEXT NOT NULL,
    compressed_payload TEXT,
    seal_tag          TEXT,
    cps               INT,
    tags              TEXT[] NOT NULL DEFAULT '{}',
    source_url        TEXT,
    ingested_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS fda_corpus_content_trgm ON fda_corpus_chunks USING gin(content gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS fda_corpus_framework_idx ON fda_corpus_chunks(framework);
  CREATE INDEX IF NOT EXISTS fda_corpus_tags_gin ON fda_corpus_chunks USING gin(tags);
  CREATE UNIQUE INDEX IF NOT EXISTS fda_corpus_section_uniq ON fda_corpus_chunks(framework, section_id);

  CREATE TABLE IF NOT EXISTS fda_inference_log (
    id          SERIAL PRIMARY KEY,
    query       TEXT NOT NULL,
    framework   TEXT,
    model       TEXT NOT NULL DEFAULT 'local-rag',
    chunks_used INT NOT NULL DEFAULT 0,
    response    TEXT,
    tokens_in   INT,
    tokens_out  INT,
    latency_ms  INT,
    seal_tag    TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`).then(() => {
  console.log("[FDA] corpus tables ready");
  // Seed essential GP corpus entries if empty
  seedCorpusIfEmpty().catch((e: unknown) => console.warn("[FDA] seed error:", e));
}).catch((e: unknown) => console.warn("[FDA] table init:", e));

// ── Seed function ─────────────────────────────────────────────────────────────
async function seedCorpusIfEmpty() {
  const { rows } = await pool.query<{ cnt: string }>("SELECT COUNT(*) cnt FROM fda_corpus_chunks");
  if (parseInt(rows[0].cnt) > 0) return;

  const seeds: { framework: string; section_id: string; title: string; content: string; tags: string[] }[] = [
    {
      framework: "CMMC",
      section_id: "AC.1.001",
      title: "Limit system access — CMMC AC.1.001",
      content: "Limit information system access to authorized users, processes acting on behalf of authorized users, and devices (including other information systems). This is a foundational access control practice at CMMC Level 1. Evidence: access control policy, user provisioning records, system access reviews, account management logs.",
      tags: ["access-control", "cmmc-l1", "cmmc-l2", "AC"],
    },
    {
      framework: "CMMC",
      section_id: "AC.2.006",
      title: "Use non-privileged accounts — CMMC AC.2.006",
      content: "Use non-privileged accounts or roles when accessing non-security functions. Privileged accounts should only be used for administrative tasks. CMMC Level 2 practice. Evidence: role-based access policy, admin account audit logs, privilege escalation records.",
      tags: ["access-control", "cmmc-l2", "AC", "privilege"],
    },
    {
      framework: "CMMC",
      section_id: "IR.2.093",
      title: "Incident response — track and document — CMMC IR.2.093",
      content: "Track, document, and report incidents to designated authorities both internal and external. CMMC Level 2 incident response practice. Evidence: incident response policy, IR tickets, after-action reports, notification records to CISA/DoD as applicable.",
      tags: ["incident-response", "cmmc-l2", "IR"],
    },
    {
      framework: "NIST-800-53",
      section_id: "IR-4",
      title: "Incident Handling — NIST SP 800-53 IR-4",
      content: "Implement an incident handling capability for security incidents that includes preparation, detection and analysis, containment, eradication, and recovery. IR-4(1): Automated incident handling. IR-4(6): Insider threats. Severity levels: Low (no PII, no CUI impact), Medium (limited CUI exposure), High (systemic compromise or CUI breach).",
      tags: ["incident-response", "nist-800-53", "IR"],
    },
    {
      framework: "NIST-800-53",
      section_id: "AC-2",
      title: "Account Management — NIST SP 800-53 AC-2",
      content: "Manage information system accounts, including establishing, activating, modifying, reviewing, disabling, and removing accounts. Defines account types: individual, shared, group, system, guest. AC-2(1): automated account management. AC-2(12): account monitoring for atypical usage.",
      tags: ["access-control", "nist-800-53", "account-management", "AC"],
    },
    {
      framework: "NRC",
      section_id: "10-CFR-73.54",
      title: "Protection of digital computer and communication systems — NRC 10 CFR 73.54",
      content: "Each nuclear power plant licensee shall provide high assurance that digital computer and communication systems and networks are adequately protected against cyber attacks. Requires cyber security plan, implementation schedule, and periodic assessments. Reporting: significant cyber attacks must be reported to NRC Operations Center within 1 hour.",
      tags: ["nuclear", "cyber-security", "NRC", "10-CFR-73"],
    },
    {
      framework: "NRC",
      section_id: "10-CFR-50.55a",
      title: "Codes and standards — NRC 10 CFR 50.55a",
      content: "Requires that components important to safety comply with the applicable edition and addenda of ASME Boiler and Pressure Vessel Code and other codes. Relevant to nuclear D&D when decommissioning safety-critical systems. Compliance evidence: ISI program, code case applications, relief requests.",
      tags: ["nuclear", "codes-standards", "NRC", "10-CFR-50", "decommissioning"],
    },
    {
      framework: "IEC-62443",
      section_id: "SR-1.1",
      title: "Human user identification and authentication — IEC 62443-3-3 SR 1.1",
      content: "The control system shall provide the capability to identify and authenticate all human users. Includes multifactor authentication for high-security zones. Requirement Enhancements: SR 1.1 RE 1 (hardware security tokens), SR 1.1 RE 2 (unique identification and authentication). OT environments: applies to DCS, PLC, SCADA, HMI operators.",
      tags: ["ot-security", "iec-62443", "authentication", "SR"],
    },
    {
      framework: "GP",
      section_id: "CRTA-schema",
      title: "GP CRTA Receipt Schema",
      content: "CRTA (Compliance Receipt and Trust Attestation) is GP's tamper-evident audit receipt. Schema: { receipt_id: UUID, seal_tag: string (sha256 HMAC hex), prior_tag: string (chain link), sealed_at: ISO-8601, data_hash: string, algorithm: 'sha256-hmac', patent: 'GP-NP-*' }. A receipt is valid if HMAC(data, SESSION_SECRET) === seal_tag AND prior_tag matches the prior receipt. Chain break = tamper detected.",
      tags: ["gp-platform", "crta", "audit", "cryptography"],
    },
    {
      framework: "GP",
      section_id: "posture-scoring",
      title: "GP Compliance Posture Scoring Rubric",
      content: "GP posture scores range 0–100. PASS: control has at least one CRTA-sealed evidence receipt and no open POA&M items. WARN: evidence exists but POA&M item is open or evidence is >90 days old. FAIL: no evidence receipt or POA&M is overdue. Overall posture = (PASS × 1.0 + WARN × 0.5 + FAIL × 0) / total_practices × 100. Threshold: 80+ = compliant, 60–79 = conditional, <60 = non-compliant.",
      tags: ["gp-platform", "posture", "scoring", "compliance"],
    },
    {
      framework: "GP",
      section_id: "cmmc-l2-summary",
      title: "CMMC Level 2 — 110 Practices Summary",
      content: "CMMC Level 2 maps directly to NIST SP 800-171. 110 practices across 14 domains: AC (22), AU (9), AT (3), CM (9), IA (11), IR (3), MA (6), MP (9), PE (6), PS (2), RA (3), CA (2), SC (16), SI (7). All 110 must be implemented for full compliance. Evidence artifacts: policy docs, CRTA-sealed audit logs, POA&M, SSP control implementation statements.",
      tags: ["cmmc-l2", "cmmc", "nist-800-171", "overview"],
    },
    {
      framework: "GP",
      section_id: "nuclear-dd-workflow",
      title: "Nuclear D&D Decommissioning Workflow",
      content: "GP Nuclear Decommissioning & Decontamination workflow: 1) MARSSIM survey (final status survey, >95% DCGLs met), 2) RWP (radiation work permit) per activity, 3) SFP (spent fuel pool) interim storage management, 4) ALARA (as low as reasonably achievable) optimization, 5) NRC License Termination Plan submission. Key regs: 10 CFR 20 Subpart E, 10 CFR 50.82, NUREG-1700. GP calculates dose rates, waste volumes, schedule compliance via MARSSIM module.",
      tags: ["nuclear", "decommissioning", "MARSSIM", "NRC", "nuclear-dd"],
    },
  ];

  for (const s of seeds) {
    const compressed = cpCompress(s.content);
    await pool.query(
      `INSERT INTO fda_corpus_chunks (framework, section_id, title, content, compressed_payload, seal_tag, cps, tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (framework, section_id) DO NOTHING`,
      [s.framework, s.section_id, s.title, s.content, compressed.compressedPayload, compressed.sealTag, compressed.cps, s.tags]
    ).catch(() => {});
  }
  console.log(`[FDA] seeded ${seeds.length} GP corpus chunks`);
}

// ── Retrieval helper ──────────────────────────────────────────────────────────
async function retrieveChunks(
  query: string,
  framework: string | null,
  k = 6
): Promise<{ id: number; framework: string; section_id: string; title: string; content: string; tags: string[] }[]> {
  const fwFilter = framework ? `AND framework = $3` : "";
  const params: (string | number)[] = [query, k];
  if (framework) params.push(framework);

  const { rows } = await pool.query<{
    id: number; framework: string; section_id: string; title: string; content: string; tags: string[];
  }>(
    `SELECT id, framework, section_id, title, content, tags,
       similarity(content, $1) AS sim
     FROM fda_corpus_chunks
     WHERE similarity(content, $1) > 0.05 ${fwFilter}
     ORDER BY sim DESC
     LIMIT $2`,
    params
  );
  return rows;
}

// ── Build GP system prompt ────────────────────────────────────────────────────
function buildGpPrompt(
  query: string,
  chunks: { framework: string; section_id: string; title: string; content: string }[]
): string {
  const ctx = chunks.map(c =>
    `[${c.framework} § ${c.section_id}] ${c.title}\n${c.content}`
  ).join("\n\n---\n\n");

  return `You are a GP Sovereign Compliance AI operating on the Guardian Posse platform.
You speak in CRTA-sealed posture language. You cite regulations by exact section number.
You never hallucinate a control — if you cannot find it in the context below, say so explicitly.
Your output feeds a human-readable compliance brief that is cryptographically verified.
Always reference the specific framework and section (e.g., "CMMC AC.1.001", "NRC 10 CFR 73.54").

RETRIEVED CONTEXT:
${ctx}

USER QUERY:
${query}

Respond with: (1) direct answer citing retrieved sections, (2) implementation guidance, (3) evidence needed for CRTA-sealed attestation, (4) any open risks or POA&M recommendations.`;
}

// ── POST /fda/corpus/ingest ───────────────────────────────────────────────────
router.post("/fda/corpus/ingest", requireAuth, async (req: Request, res: Response) => {
  const { framework, section_id, title, content, tags = [], source_url } =
    req.body as {
      framework: string; section_id: string; title: string; content: string;
      tags?: string[]; source_url?: string;
    };

  if (!framework || !section_id || !title || !content) {
    res.status(400).json({ ok: false, error: "framework, section_id, title, content required" });
    return;
  }

  const compressed = cpCompress(content);
  await pool.query(
    `INSERT INTO fda_corpus_chunks (framework, section_id, title, content, compressed_payload, seal_tag, cps, tags, source_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (framework, section_id) DO UPDATE
     SET title=$3, content=$4, compressed_payload=$5, seal_tag=$6, cps=$7, tags=$8, source_url=$9, ingested_at=NOW()`,
    [framework, section_id, title, content, compressed.compressedPayload, compressed.sealTag, compressed.cps, tags, source_url ?? null]
  );

  res.json({
    ok: true, framework, section_id, title,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
    cps: compressed.cps,
    patent: "FAM-FDA GP-#2376 FDA-CR",
  });
});

// ── POST /fda/corpus/query ────────────────────────────────────────────────────
router.post("/fda/corpus/query", requireAuth, async (req: Request, res: Response) => {
  const { query, framework, k = 6 } = req.body as { query: string; framework?: string; k?: number };
  if (!query) { res.status(400).json({ ok: false, error: "query required" }); return; }

  const chunks = await retrieveChunks(query, framework ?? null, Math.min(k, 10));
  res.json({
    ok: true,
    query,
    framework: framework ?? "all",
    chunksReturned: chunks.length,
    chunks: chunks.map(c => ({ id: c.id, framework: c.framework, section_id: c.section_id, title: c.title, tags: c.tags, contentPreview: c.content.slice(0, 200) + "…" })),
    patent: "FAM-FDA GP-#2376 FDA-CR",
  });
});

// ── POST /fda/infer ───────────────────────────────────────────────────────────
// Full RAG pipeline: retrieve → build GP prompt → call Ollama or fallback to OpenAI proxy
router.post("/fda/infer", requireAuth, async (req: Request, res: Response) => {
  const { query, framework, model = "gemma3:4b", k = 6 } =
    req.body as { query: string; framework?: string; model?: string; k?: number };
  if (!query) { res.status(400).json({ ok: false, error: "query required" }); return; }

  const t0 = Date.now();
  const chunks = await retrieveChunks(query, framework ?? null, Math.min(k, 8));
  const systemPrompt = buildGpPrompt(query, chunks);

  // Try Ollama first (local, free), fall back to OpenAI proxy
  let responseText = "";
  let usedModel = model;
  let tokensIn = 0;
  let tokensOut = 0;

  const ollamaUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
  try {
    const ollamaRes = await fetch(`${ollamaUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt: systemPrompt,
        stream: false,
        options: { temperature: 0.1, num_predict: 1024 },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (ollamaRes.ok) {
      const d = await ollamaRes.json() as { response?: string; eval_count?: number; prompt_eval_count?: number };
      responseText = d.response ?? "";
      tokensIn  = d.prompt_eval_count ?? 0;
      tokensOut = d.eval_count ?? 0;
      usedModel = `ollama/${model}`;
    } else {
      throw new Error(`Ollama ${ollamaRes.status}`);
    }
  } catch {
    // Fallback: OpenAI proxy (AI_INTEGRATIONS_OPENAI_BASE_URL)
    const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
    const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
    if (!openaiBase || !openaiKey) {
      // Return RAG context only (no LLM available)
      responseText = `[No LLM available — returning RAG context only]\n\n${systemPrompt}`;
      usedModel = "rag-context-only";
    } else {
      const oRes = await fetch(`${openaiBase}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "system", content: systemPrompt }],
          max_tokens: 1024,
          temperature: 0.1,
        }),
      });
      const od = await oRes.json() as {
        choices?: { message: { content: string } }[];
        usage?: { prompt_tokens: number; completion_tokens: number };
      };
      responseText = od.choices?.[0]?.message?.content ?? "";
      tokensIn  = od.usage?.prompt_tokens ?? 0;
      tokensOut = od.usage?.completion_tokens ?? 0;
      usedModel = "openai/gpt-4o-mini (fallback)";
    }
  }

  const latencyMs = Date.now() - t0;
  const sealTag = `fda_${Date.now().toString(36)}`;

  await pool.query(
    `INSERT INTO fda_inference_log (query, framework, model, chunks_used, response, tokens_in, tokens_out, latency_ms, seal_tag)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [query, framework ?? null, usedModel, chunks.length, responseText, tokensIn, tokensOut, latencyMs, sealTag]
  );

  res.json({
    ok:        true,
    query,
    framework: framework ?? "all",
    model:     usedModel,
    chunksUsed: chunks.length,
    response:  responseText,
    sources:   chunks.map(c => `${c.framework} § ${c.section_id}`),
    latencyMs,
    sealTag,
    patent:    "FAM-FDA GP-#2376 FDA-CR",
    note:      usedModel.startsWith("ollama") ? "Local inference — no API cost." : "Cloud fallback used.",
  });
});

// ── GET /fda/status ───────────────────────────────────────────────────────────
router.get("/fda/status", requireAuth, async (_req: Request, res: Response) => {
  const [corpusStats, inferStats, frameworks] = await Promise.all([
    pool.query<{ cnt: string; avg_cps: string }>(
      `SELECT COUNT(*) cnt, ROUND(AVG(cps)) avg_cps FROM fda_corpus_chunks`
    ),
    pool.query<{ cnt: string; avg_latency: string }>(
      `SELECT COUNT(*) cnt, ROUND(AVG(latency_ms)) avg_latency FROM fda_inference_log`
    ),
    pool.query<{ framework: string; cnt: string }>(
      `SELECT framework, COUNT(*) cnt FROM fda_corpus_chunks GROUP BY framework ORDER BY cnt DESC`
    ),
  ]);

  // Probe Ollama availability
  const ollamaUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
  let ollamaAvailable = false;
  try {
    const r = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(2000) });
    ollamaAvailable = r.ok;
  } catch { ollamaAvailable = false; }

  res.json({
    ok: true,
    corpus:    { totalChunks: corpusStats.rows[0].cnt, avgCps: corpusStats.rows[0].avg_cps },
    inferences: { total: inferStats.rows[0].cnt, avgLatencyMs: inferStats.rows[0].avg_latency },
    frameworks: frameworks.rows,
    ollama:    { available: ollamaAvailable, baseUrl: ollamaUrl },
    openai:    { available: !!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL },
    patent:    "FAM-FDA GP-#2376 FDA-CR",
  });
});

// ── GET /fda/corpus/chunks ────────────────────────────────────────────────────
router.get("/fda/corpus/chunks", requireAuth, async (req: Request, res: Response) => {
  const limit     = Math.min(100, parseInt((req.query["limit"] as string) ?? "50", 10));
  const framework = req.query["framework"] as string | undefined;
  const fwFilter  = framework ? "WHERE framework = $2" : "";
  const params: (string | number)[] = framework ? [limit, framework] : [limit];
  const { rows } = await pool.query(
    `SELECT id, framework, section_id, title, tags, cps, ingested_at FROM fda_corpus_chunks ${fwFilter} ORDER BY ingested_at DESC LIMIT $1`,
    params
  );
  res.json({ ok: true, chunks: rows, patent: "FAM-FDA GP-#2376 FDA-CR" });
});

// ── DELETE /fda/corpus/:id ────────────────────────────────────────────────────
router.delete("/fda/corpus/:id", requireAuth, async (req: Request, res: Response) => {
  await pool.query("DELETE FROM fda_corpus_chunks WHERE id=$1", [req.params["id"]]);
  res.json({ ok: true, deleted: req.params["id"] });
});

export default router;
