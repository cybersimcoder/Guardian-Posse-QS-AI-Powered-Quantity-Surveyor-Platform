// ─── Radiation Protection knowledge corpus — read-only API ──────────────────
//
// Public endpoints (no auth) onto the rp_docs / rp_sections / rp_glossary
// tables. P121 and the DOE/NRC docs that will follow are all publicly
// published, so gating these would just add friction for the field RCTs
// and HPs who actually use them. Mutations (ingestion) happen out-of-band
// via scripts/ingest-rp-doc.ts and never via HTTP.
//
// Endpoints:
//   GET /rp/docs                         — list ingested docs
//   GET /rp/docs/:slug                   — doc metadata + section/glossary counts
//   GET /rp/docs/:slug/sections          — TOC (section id + title + heading path)
//   GET /rp/docs/:slug/sections/:secId   — full body of one section
//   GET /rp/glossary?q=&doc=&kind=&limit — glossary lookup (term/definition)
//   GET /rp/search?q=&doc=&limit         — full-text search across sections
//
// Aggregated rate limits applied via the generalLimiter in app.ts (200/min
// per IP). These are read-only Postgres lookups, no LLM cost, so the AI
// limiter is intentionally NOT applied.

import { Router } from "express";
import { db } from "@workspace/db";
import { rpDocsTable, rpSectionsTable, rpGlossaryTable } from "@workspace/db/schema";
import { and, eq, sql, desc, asc } from "drizzle-orm";

const router = Router();

// Safe limit parser — query strings are strings, so clamp + default here
// instead of trusting the client. Hard ceiling of 200 keeps any one
// request bounded regardless of what's in the URL.
function parseLimit(raw: unknown, fallback: number, ceiling = 200): number {
  const n = typeof raw === "string" ? parseInt(raw, 10) : NaN;
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, ceiling);
}

// ── GET /rp/docs ────────────────────────────────────────────────────────────
router.get("/rp/docs", async (_req, res) => {
  try {
    const rows = await db.select({
      id:             rpDocsTable.id,
      slug:           rpDocsTable.slug,
      title:          rpDocsTable.title,
      docNumber:      rpDocsTable.docNumber,
      revision:       rpDocsTable.revision,
      effectiveDate:  rpDocsTable.effectiveDate,
      sourceOrg:      rpDocsTable.sourceOrg,
      sourceUrl:      rpDocsTable.sourceUrl,
      pageCount:      rpDocsTable.pageCount,
      ingestedAt:     rpDocsTable.ingestedAt,
    }).from(rpDocsTable).orderBy(desc(rpDocsTable.ingestedAt));
    res.json({ docs: rows });
  } catch (err: any) {
    console.error("[rp/docs] list failed:", err?.message ?? err);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── GET /rp/docs/:slug ──────────────────────────────────────────────────────
router.get("/rp/docs/:slug", async (req, res) => {
  try {
    const [doc] = await db.select().from(rpDocsTable).where(eq(rpDocsTable.slug, req.params.slug)).limit(1);
    if (!doc) return res.status(404).json({ error: "doc_not_found" });

    const [{ count: sectionCount }] = await db.execute<{ count: number }>(
      sql`SELECT COUNT(*)::int AS count FROM rp_sections WHERE doc_id = ${doc.id}`,
    ).then((r: any) => r.rows);
    const [{ count: glossaryCount }] = await db.execute<{ count: number }>(
      sql`SELECT COUNT(*)::int AS count FROM rp_glossary WHERE doc_id = ${doc.id}`,
    ).then((r: any) => r.rows);

    // Strip `full_text` from the response — it's the safety-net blob, can
    // be megabytes, and clients should hit /sections for body content.
    const { fullText: _omit, ...meta } = doc as any;
    res.json({ doc: meta, sectionCount, glossaryCount });
  } catch (err: any) {
    console.error("[rp/docs/:slug] failed:", err?.message ?? err);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── GET /rp/docs/:slug/sections ─────────────────────────────────────────────
// TOC view — returns id/title/headingPath/orderIdx but not the body so the
// payload stays small even for a 200-section regulation.
router.get("/rp/docs/:slug/sections", async (req, res) => {
  try {
    const [doc] = await db.select({ id: rpDocsTable.id }).from(rpDocsTable).where(eq(rpDocsTable.slug, req.params.slug)).limit(1);
    if (!doc) return res.status(404).json({ error: "doc_not_found" });
    const rows = await db.select({
      sectionId:   rpSectionsTable.sectionId,
      title:       rpSectionsTable.title,
      headingPath: rpSectionsTable.headingPath,
      orderIdx:    rpSectionsTable.orderIdx,
    }).from(rpSectionsTable).where(eq(rpSectionsTable.docId, doc.id)).orderBy(asc(rpSectionsTable.orderIdx));
    res.json({ sections: rows });
  } catch (err: any) {
    console.error("[rp/sections] failed:", err?.message ?? err);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── GET /rp/docs/:slug/sections/:secId ──────────────────────────────────────
router.get("/rp/docs/:slug/sections/:secId", async (req, res) => {
  try {
    const [doc] = await db.select({ id: rpDocsTable.id }).from(rpDocsTable).where(eq(rpDocsTable.slug, req.params.slug)).limit(1);
    if (!doc) return res.status(404).json({ error: "doc_not_found" });
    const [section] = await db.select().from(rpSectionsTable)
      .where(and(eq(rpSectionsTable.docId, doc.id), eq(rpSectionsTable.sectionId, req.params.secId)))
      .limit(1);
    if (!section) return res.status(404).json({ error: "section_not_found" });
    res.json({ section });
  } catch (err: any) {
    console.error("[rp/section] failed:", err?.message ?? err);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── GET /rp/glossary ────────────────────────────────────────────────────────
// Query params:
//   q     — substring match against term OR definition (case-insensitive)
//   doc   — restrict to a doc slug
//   kind  — "definition" | "acronym"
//   limit — default 50, max 200
router.get("/rp/glossary", async (req, res) => {
  try {
    const q     = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const slug  = typeof req.query.doc === "string" ? req.query.doc.trim() : "";
    const kind  = typeof req.query.kind === "string" ? req.query.kind.trim() : "";
    const limit = parseLimit(req.query.limit, 50);

    let docId: number | null = null;
    if (slug) {
      const [doc] = await db.select({ id: rpDocsTable.id }).from(rpDocsTable).where(eq(rpDocsTable.slug, slug)).limit(1);
      if (!doc) return res.status(404).json({ error: "doc_not_found" });
      docId = doc.id;
    }

    // ILIKE on term_normalized (indexed) for the common case where the
    // user types the term. Also OR onto the definition body so a search
    // for "skin" surfaces "Shallow Dose Equivalent" etc.
    const needle = `%${q.toLowerCase()}%`;
    const conditions = [] as any[];
    if (q)     conditions.push(sql`(${rpGlossaryTable.termNormalized} ILIKE ${needle} OR ${rpGlossaryTable.definition} ILIKE ${needle})`);
    if (docId) conditions.push(eq(rpGlossaryTable.docId, docId));
    if (kind === "definition" || kind === "acronym") conditions.push(eq(rpGlossaryTable.kind, kind));

    const rows = await db.select({
      id:             rpGlossaryTable.id,
      docId:          rpGlossaryTable.docId,
      term:           rpGlossaryTable.term,
      definition:     rpGlossaryTable.definition,
      kind:           rpGlossaryTable.kind,
      sourceSection:  rpGlossaryTable.sourceSection,
    }).from(rpGlossaryTable)
      .where(conditions.length ? and(...conditions) : sql`TRUE`)
      .orderBy(asc(rpGlossaryTable.termNormalized))
      .limit(limit);

    res.json({ results: rows, count: rows.length });
  } catch (err: any) {
    console.error("[rp/glossary] failed:", err?.message ?? err);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── GET /rp/search ──────────────────────────────────────────────────────────
// Full-text section search using Postgres to_tsvector / plainto_tsquery.
// Returns title + a snippet (ts_headline) + heading_path so the UI can
// show context and link straight to the section. Empty q returns 400 to
// keep accidental "give me everything" requests from blowing out the wire.
router.get("/rp/search", async (req, res) => {
  try {
    const q     = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const slug  = typeof req.query.doc === "string" ? req.query.doc.trim() : "";
    const limit = parseLimit(req.query.limit, 25);
    if (!q) return res.status(400).json({ error: "query_required" });

    let docId: number | null = null;
    if (slug) {
      const [doc] = await db.select({ id: rpDocsTable.id }).from(rpDocsTable).where(eq(rpDocsTable.slug, slug)).limit(1);
      if (!doc) return res.status(404).json({ error: "doc_not_found" });
      docId = doc.id;
    }

    // Parameterized — sql template escapes both q (twice) and limit.
    // ts_rank prefers closer/denser matches.
    //
    // SAFETY: ts_headline returns its input text verbatim with only the
    // StartSel/StopSel markers inserted. We deliberately use NON-HTML
    // sentinels (⟦HL⟧ / ⟦/HL⟧) so that even if the ingested PDF text
    // contained literal `<script>` or `<mark>` strings, the snippet can
    // never be rendered as HTML by accident — the client must explicitly
    // tokenise and React-escape the surrounding text before drawing
    // <mark> highlights. This is our XSS firewall for a public endpoint.
    const HL_OPTS = "StartSel=⟦HL⟧,StopSel=⟦/HL⟧,MaxFragments=2,MinWords=8,MaxWords=24";
    const result: any = docId
      ? await db.execute(sql`
          SELECT s.section_id, s.title, s.heading_path, d.slug AS doc_slug, d.doc_number,
                 ts_rank(to_tsvector('english', s.body), plainto_tsquery('english', ${q})) AS rank,
                 ts_headline('english', s.body, plainto_tsquery('english', ${q}), ${HL_OPTS}) AS snippet
          FROM rp_sections s
          JOIN rp_docs d ON d.id = s.doc_id
          WHERE s.doc_id = ${docId}
            AND to_tsvector('english', s.body) @@ plainto_tsquery('english', ${q})
          ORDER BY rank DESC
          LIMIT ${limit}
        `)
      : await db.execute(sql`
          SELECT s.section_id, s.title, s.heading_path, d.slug AS doc_slug, d.doc_number,
                 ts_rank(to_tsvector('english', s.body), plainto_tsquery('english', ${q})) AS rank,
                 ts_headline('english', s.body, plainto_tsquery('english', ${q}), ${HL_OPTS}) AS snippet
          FROM rp_sections s
          JOIN rp_docs d ON d.id = s.doc_id
          WHERE to_tsvector('english', s.body) @@ plainto_tsquery('english', ${q})
          ORDER BY rank DESC
          LIMIT ${limit}
        `);

    res.json({ results: result.rows, count: result.rows.length });
  } catch (err: any) {
    console.error("[rp/search] failed:", err?.message ?? err);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
