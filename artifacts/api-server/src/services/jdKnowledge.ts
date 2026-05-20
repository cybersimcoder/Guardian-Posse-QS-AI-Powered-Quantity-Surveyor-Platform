// ─────────────────────────────────────────────────────────────────────────────
//  jdKnowledge.ts — lightweight RAG over the recruiter Job Description corpus.
//
//  The xlsx ingestion script (scripts/ingest-jd-knowledge.ts) loads ~550
//  DOE-decommissioning JD entries into the shared knowledge_bank table with
//  document_category = "Recruiter JDs". At draft-composition time we want to
//  surface 1-3 of these entries that overlap the scout's tags, so the LLM
//  can pick up domain-specific phrasing (e.g. "Glovebox D&D", "RCT escort",
//  "EVMS Surveillance Specialist") without us having to hand-curate a
//  vocabulary list.
//
//  Why not embeddings: the corpus is small (~550 rows), titles are 2-6 words,
//  and our tags are already keyword tokens. Token-overlap retrieval is fast,
//  deterministic, fully auditable, and avoids spinning up a vector store +
//  embedding bill for what is effectively a lookup.
//
//  Honesty: this raises draft quality marginally on edge titles ("Plutonium
//  Operator", "Glovebox Technician") and is a no-op for scouts whose top
//  tags don't match any JD entry. It is not a magic upgrade.
// ─────────────────────────────────────────────────────────────────────────────
import { db, knowledgeBankTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const CATEGORY = "Recruiter JDs";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface JdEntry {
  id: string;
  title: string;
  text: string;
  tokens: Set<string>;
}

let cache: { loadedAt: number; entries: JdEntry[] } | null = null;

function tokenize(s: string): Set<string> {
  return new Set(
    s.toLowerCase()
      .split(/[^a-z0-9+#-]+/)
      .filter((t) => t.length >= 3),
  );
}

async function loadEntries(): Promise<JdEntry[]> {
  const rows = await db
    .select({
      id: knowledgeBankTable.id,
      filename: knowledgeBankTable.filename,
      summary: knowledgeBankTable.summary,
      extractedText: knowledgeBankTable.extractedText,
    })
    .from(knowledgeBankTable)
    .where(eq(knowledgeBankTable.documentCategory, CATEGORY));
  return rows.map((r) => ({
    id: r.id,
    title: r.summary ?? r.filename,
    text: r.extractedText ?? "",
    tokens: tokenize(`${r.summary ?? ""} ${r.extractedText ?? ""}`),
  }));
}

async function getEntries(): Promise<JdEntry[]> {
  const now = Date.now();
  if (cache && now - cache.loadedAt < CACHE_TTL_MS) return cache.entries;
  const entries = await loadEntries();
  cache = { loadedAt: now, entries };
  return entries;
}

export interface JdSnippet {
  title: string;
  excerpt: string;
  overlapCount: number;
}

/**
 * Returns up to `limit` JD entries whose tokens overlap the input tags by
 * at least `minOverlap`. Sorted by overlap count desc. Returns an empty
 * array (never throws) on any error so draft composition is never blocked
 * by RAG failure.
 */
export async function pickRelevantJdSnippets(
  tags: string[],
  opts: { limit?: number; minOverlap?: number; maxExcerptChars?: number } = {},
): Promise<JdSnippet[]> {
  const limit = opts.limit ?? 3;
  const minOverlap = opts.minOverlap ?? 2;
  const maxExcerptChars = opts.maxExcerptChars ?? 400;
  if (tags.length === 0) return [];
  try {
    const entries = await getEntries();
    if (entries.length === 0) return [];
    const tagSet = new Set(tags.map((t) => t.toLowerCase()));
    const scored: Array<{ entry: JdEntry; overlap: number }> = [];
    for (const e of entries) {
      let overlap = 0;
      for (const t of tagSet) if (e.tokens.has(t)) overlap++;
      if (overlap >= minOverlap) scored.push({ entry: e, overlap });
    }
    scored.sort((a, b) => b.overlap - a.overlap);
    return scored.slice(0, limit).map(({ entry, overlap }) => ({
      title: entry.title,
      excerpt: entry.text.length > maxExcerptChars
        ? entry.text.slice(0, maxExcerptChars) + "…"
        : entry.text,
      overlapCount: overlap,
    }));
  } catch (err) {
    // Never block draft composition on RAG failure — log and return empty.
    console.warn("[jdKnowledge] retrieval failed (returning no snippets):", err instanceof Error ? err.message : err);
    return [];
  }
}

/** For tests / cache invalidation after re-ingest. */
export function _clearJdCache() {
  cache = null;
}
