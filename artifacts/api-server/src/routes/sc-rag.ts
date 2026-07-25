/**
 * SpiderClaw RAG — Invention #10
 * Offline Retrieval-Augmented Generation against a local document store.
 * Chunks → embeds via Ollama /v1/embeddings → stores in PG → cosine-ranks on query.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

const router = Router();

let tablesReady = false;
async function ready() {
  if (tablesReady) return;
  await pool.query(`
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
  tablesReady = true;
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

async function embed(text: string, baseUrl: string, apiKey: string, model: string): Promise<number[]> {
  const res = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, input: text }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Embedding API ${res.status}: ${await res.text()}`);
  const data = await res.json() as { data?: { embedding: number[] }[] };
  const emb = data.data?.[0]?.embedding;
  if (!emb?.length) throw new Error("Empty embedding returned");
  return emb;
}

// POST /api/spiderclaw/rag/ingest
router.post("/rag/ingest", async (req, res) => {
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
        const embedding = await embed(chunks[i], ep.baseUrl, ep.apiKey, ep.model);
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
  try {
    await ready();
    const { query, topK = 5 } = req.body as { query?: string; topK?: number };
    if (!query?.trim()) return void res.status(400).json({ error: "query required" });

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const queryEmb = await embed(query.trim(), ep.baseUrl, ep.apiKey, ep.model);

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

    const chatRes = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: JSON.stringify({
        model: ep.model,
        messages: [
          {
            role: "system",
            content: `You are a precise research assistant. Answer using ONLY the provided context. Cite sources inline with [1], [2], etc. If the context does not contain the answer, say so clearly.\n\nContext:\n${context}`,
          },
          { role: "user", content: query },
        ],
        max_tokens: 800,
      }),
      signal: AbortSignal.timeout(60_000),
    });

    const chatData = await chatRes.json() as { choices?: { message?: { content?: string } }[] };
    const answer = chatData.choices?.[0]?.message?.content ?? "No answer generated.";

    res.json({
      answer,
      sources: ranked.map(ch => ({
        docId: ch.doc_id,
        title: ch.title,
        excerpt: ch.content.slice(0, 220) + (ch.content.length > 220 ? "…" : ""),
        score: Math.round(ch.score * 1000) / 1000,
      })),
    });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
