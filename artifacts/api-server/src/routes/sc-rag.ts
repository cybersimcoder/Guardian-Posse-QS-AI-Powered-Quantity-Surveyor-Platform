/**
 * SpiderClaw RAG — Invention #10
 * Offline Retrieval-Augmented Generation against a local document store.
 * Chunks → embeds via Ollama /v1/embeddings → stores in PG → cosine-ranks on query.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { ensureSpiderclawSchema } from "../lib/spiderclawSchema.js";
import { authorizeSpiderclawInference, InferencePolicyError } from "../lib/spiderclawInferencePolicy.js";
import { requireAuth } from "../middleware/security.js";

const router = Router();
router.use("/rag", requireAuth);

async function ready() {
  await ensureSpiderclawSchema("rag-v1", `
    CREATE TABLE IF NOT EXISTS sc_rag_docs (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS sc_rag_chunks (
      id SERIAL PRIMARY KEY,
      doc_id INTEGER REFERENCES sc_rag_docs(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      embedding JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

function chunkText(text: string, size = 600, overlap = 60): string[] {
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + size).trim());
    i += size - overlap;
  }
  return chunks.filter(c => c.length > 20);
}

function cosine(a: number[], b: number[]): number {
  let dot = 0, ma = 0, mb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; ma += a[i] ** 2; mb += b[i] ** 2; }
  return ma && mb ? dot / (Math.sqrt(ma) * Math.sqrt(mb)) : 0;
}

async function embed(text: string, baseUrl: string, apiKey: string, model: string, actor: string, isLocal: boolean): Promise<number[]> {
  const requestBody = JSON.stringify({ model, input: text });
  const authorizationRequestId = await authorizeSpiderclawInference({
    actor, route: "sc-rag/embedding", requestBody, provider: isLocal ? "local" : "configured-hosted",
  });
  const start = Date.now();
  let completed = false;
  try {
    const response = await fetch(`${baseUrl}/embeddings`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: requestBody, signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error("Configured embedding model request failed");
    const data = await response.json() as { data?: { embedding: number[] }[]; usage?: { total_tokens?: number } };
    const embedding = data.data?.[0]?.embedding;
    if (!Array.isArray(embedding) || !embedding.length || !embedding.every(Number.isFinite))
      throw new Error("Invalid embedding returned");
    completed = true;
    const evidence = await logInference({ userLabel: actor, model, route: "sc-rag/embedding",
      prompt: requestBody, response: JSON.stringify(embedding), sourceKind: "model",
      durationMs: Date.now() - start, tokenCount: data.usage?.total_tokens ?? 0, authorizationRequestId });
    if (evidence.status !== "RECORDED")
      throw new InferencePolicyError("Embedding returned but its audit could not be retained; no document chunk was stored", 503);
    return embedding;
  } catch (error) {
    if (!completed) await logInference({ userLabel: actor, model, route: "sc-rag/embedding",
      prompt: requestBody, response: "EMBEDDING_REQUEST_FAILED", sourceKind: "model",
      outcome: "failed", durationMs: Date.now() - start, authorizationRequestId });
    throw error;
  }
}

// POST /api/spiderclaw/rag/ingest
router.post("/rag/ingest", async (req, res) => {
  const actor = spiderclawInferenceActor(req);
  if (!actor) return void res.status(401).json({ error: "Verified API-session principal required" });
  try {
    await ready();
    const { title, content } = req.body as { title?: string; content?: string };
    if (!title?.trim() || !content?.trim())
      return void res.status(400).json({ error: "title and content required" });

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const chunks = chunkText(content.trim());
    if (!chunks.length) return void res.status(400).json({ error: "No content to chunk" });

    const { rows: [doc] } = await pool.query<{ id: number }>(
      `INSERT INTO sc_rag_docs (title) VALUES ($1) RETURNING id`, [title.trim()]
    );

    const errors: string[] = [];
    let stored = 0;
    for (let i = 0; i < chunks.length; i++) {
      try {
        const embedding = await embed(chunks[i], ep.baseUrl, ep.apiKey, ep.model, actor, ep.isLocal);
        await pool.query(
          `INSERT INTO sc_rag_chunks (doc_id, chunk_index, content, embedding) VALUES ($1,$2,$3,$4)`,
          [doc.id, i, chunks[i], JSON.stringify(embedding)]
        );
        stored++;
      } catch (e) {
        errors.push(`chunk ${i}: ${(e as Error).message}`);
      }
    }

    res.json({ id: doc.id, title, chunks: chunks.length, stored, errors });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// GET /api/spiderclaw/rag/docs
router.get("/rag/docs", async (_req, res) => {
  try {
    await ready();
    const { rows } = await pool.query(`
      SELECT d.id, d.title, d.created_at, COUNT(c.id)::int AS chunk_count
      FROM sc_rag_docs d
      LEFT JOIN sc_rag_chunks c ON c.doc_id = d.id
      GROUP BY d.id ORDER BY d.created_at DESC
    `);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// DELETE /api/spiderclaw/rag/docs/:id
router.delete("/rag/docs/:id", async (req, res) => {
  try {
    await ready();
    await pool.query(`DELETE FROM sc_rag_docs WHERE id = $1`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// POST /api/spiderclaw/rag/query
router.post("/rag/query", async (req, res) => {
  const started = Date.now();
  const actor = spiderclawInferenceActor(req);
  if (!actor) return void res.status(401).json({ error: "Verified API-session principal required" });
  let attempt: { model: string; body: string; authorization: string } | null = null;
  let completed = false;
  try {
    await ready();
    const { query, topK = 5 } = req.body as { query?: string; topK?: number };
    if (!query?.trim()) return void res.status(400).json({ error: "query required" });

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const queryEmb = await embed(query.trim(), ep.baseUrl, ep.apiKey, ep.model, actor, ep.isLocal);

    const { rows: chunks } = await pool.query<{
      id: number; doc_id: number; content: string; embedding: unknown; title: string;
    }>(`
      SELECT c.id, c.doc_id, c.content, c.embedding, d.title
      FROM sc_rag_chunks c JOIN sc_rag_docs d ON d.id = c.doc_id
    `);

    if (!chunks.length) return void res.json({ answer: "No documents ingested yet.", sources: [] });

    type ChunkRow = { id: number; doc_id: number; content: string; embedding: unknown; title: string };
    type Ranked = ChunkRow & { score: number };
    const ranked: Ranked[] = (chunks as ChunkRow[])
      .map((ch: ChunkRow): Ranked => ({ ...ch, score: cosine(queryEmb, ch.embedding as number[]) }))
      .sort((a: Ranked, b: Ranked) => b.score - a.score)
      .slice(0, topK);

    const context = ranked
      .map((ch, i) => `[${i + 1}] Source: "${ch.title}"\n${ch.content}`)
      .join("\n\n---\n\n");

    const modelRequest = {
        model: ep.model,
        messages: [
          {
            role: "system",
            content: `You are a precise research assistant. Answer using ONLY the provided context. Cite sources inline with [1], [2], etc. If the context does not contain the answer, say so clearly.\n\nContext:\n${context}`,
          },
          { role: "user", content: query },
        ],
        max_tokens: 800,
      };
    const requestBody = JSON.stringify(modelRequest);
    const authorizationRequestId = await authorizeSpiderclawInference({
      actor, route: "sc-rag/query", requestBody, provider: ep.isLocal ? "local" : "configured-hosted",
    });
    attempt = { model: ep.model, body: requestBody, authorization: authorizationRequestId };
    const chatRes = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: requestBody,
      signal: AbortSignal.timeout(60_000),
    });

    if (!chatRes.ok) throw new Error("Configured RAG model request failed");
    const chatData = await chatRes.json() as { choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
    const answer = chatData.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) throw new Error("Configured RAG model returned no answer");
    completed = true;
    const inferenceAudit = await logInference({
      userLabel: actor, model: ep.model, route: "sc-rag/query",
      prompt: requestBody, response: answer, sourceKind: "model", authorizationRequestId,
      durationMs: Date.now() - started, tokenCount: chatData.usage?.total_tokens ?? 0,
    });
    if (inferenceAudit.status !== "RECORDED") return void res.status(503).json({
      error: "The model answered but its audit could not be retained. No governed answer is released.", inferenceAudit,
    });

    res.json({
      answer,
      inferenceAudit,
      sources: ranked.map(ch => ({
        docId: ch.doc_id,
        title: ch.title,
        excerpt: ch.content.slice(0, 220) + (ch.content.length > 220 ? "…" : ""),
        score: Math.round(ch.score * 1000) / 1000,
      })),
    });
  } catch (e) {
    if (attempt && !completed) await logInference({
      userLabel: actor, model: attempt.model, route: "sc-rag/query",
      prompt: attempt.body, response: "MODEL_REQUEST_FAILED", sourceKind: "model", outcome: "failed",
      authorizationRequestId: attempt.authorization, durationMs: Date.now() - started,
    });
    res.status(e instanceof InferencePolicyError ? e.status : 500).json({ error: (e as Error).message });
  }
});

export default router;
