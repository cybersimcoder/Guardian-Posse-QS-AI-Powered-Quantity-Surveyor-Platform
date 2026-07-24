/**
 * Candidate Presentation Packs
 *
 * A "pack" is a curated set of candidates assembled by a recruiter to present
 * to a specific client company for a specific role. Each pack can be exported
 * as a polished HTML/PDF deliverable.
 *
 * Routes:
 *   GET    /api/recruiting/candidate-packs              → list packs for user
 *   POST   /api/recruiting/candidate-packs              → create pack
 *   GET    /api/recruiting/candidate-packs/:id          → get pack + members
 *   PUT    /api/recruiting/candidate-packs/:id          → update pack meta
 *   DELETE /api/recruiting/candidate-packs/:id          → delete pack
 *   POST   /api/recruiting/candidate-packs/:id/members  → add candidate
 *   PUT    /api/recruiting/candidate-packs/:id/members/:mid → update member (bio/notes/order)
 *   DELETE /api/recruiting/candidate-packs/:id/members/:mid → remove candidate
 *   POST   /api/recruiting/candidate-packs/:id/members/:mid/bio → generate AI bio
 *   POST   /api/recruiting/candidate-packs/:id/members/reorder  → batch reorder
 */

import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import OpenAI from "openai";

const router = Router();

const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey:  process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder",
});

// ── Bootstrap ──────────────────────────────────────────────────────────────────

let tablesReady = false;
async function ensureTables() {
  if (tablesReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS candidate_packs (
      id           SERIAL PRIMARY KEY,
      user_id      TEXT    NOT NULL DEFAULT 'default',
      name         TEXT    NOT NULL,
      role_title   TEXT,
      client_company TEXT,
      description  TEXT,
      status       TEXT    NOT NULL DEFAULT 'draft',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS candidate_pack_members (
      id               SERIAL PRIMARY KEY,
      pack_id          INTEGER NOT NULL REFERENCES candidate_packs(id) ON DELETE CASCADE,
      contact_id       INTEGER,
      pipeline_row_id  INTEGER,
      contact_name     TEXT,
      contact_title    TEXT,
      contact_company  TEXT,
      contact_email    TEXT,
      contact_linkedin TEXT,
      stage            TEXT,
      bem_score        INTEGER,
      bio              TEXT,
      bio_generated_at TIMESTAMPTZ,
      notes            TEXT,
      is_featured      BOOLEAN NOT NULL DEFAULT FALSE,
      sort_order       INTEGER NOT NULL DEFAULT 0,
      added_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  tablesReady = true;
}

// ── Auth helper ────────────────────────────────────────────────────────────────

function userId(req: any): string {
  return (req.auth?.userId as string | undefined) ?? "default";
}

// ── Ownership guard ────────────────────────────────────────────────────────────

async function ownedPack(id: number, uid: string) {
  const rows = await db.execute<{ id: number }>(
    sql`SELECT id FROM candidate_packs WHERE id = ${id} AND user_id = ${uid} LIMIT 1`,
  );
  return (rows as any).rows?.[0] ?? null;
}

// ── AI bio generation ──────────────────────────────────────────────────────────

async function generateBio(member: any, pack: any): Promise<string> {
  const prompt = `You are an expert technical recruiter writing a professional candidate bio for a client presentation package.

Role being hired: ${pack.role_title || "the specified role"}
Client company: ${pack.client_company || "the client"}

Candidate details:
- Name: ${member.contact_name || "Candidate"}
- Current/Most Recent Title: ${member.contact_title || "Not specified"}
- Current/Most Recent Employer: ${member.contact_company || "Not specified"}
- Pipeline Stage: ${member.stage || "qualified"}
- BEM Fit Score: ${member.bem_score != null ? `${member.bem_score}/100` : "Not scored"}
${member.notes ? `- Recruiter Notes: ${member.notes}` : ""}

Write a polished, professional 2–3 sentence candidate bio for inclusion in a client-facing presentation package. 
The bio should:
1. Open with a strong statement about the candidate's expertise and background
2. Highlight why they are a strong fit for this specific role at this client
3. Use confident, business-appropriate language — no superlatives, no fluff
4. Be written in third person
5. Be 60–100 words

Return ONLY the bio text, nothing else.`;

  const response = await openai.chat.completions.create({
    model: "gpt-5.6-terra",
    max_completion_tokens: 200,
    messages: [
      { role: "system", content: "You write concise, professional candidate bios for recruiter presentation packages. Third-person only. No fluff. Return only the bio text." },
      { role: "user", content: prompt },
    ],
  });

  return (response.choices[0]?.message?.content ?? "").trim();
}

// ── Routes ─────────────────────────────────────────────────────────────────────

// List packs
router.get("/recruiting/candidate-packs", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  try {
    const result = await db.execute<any>(sql`
      SELECT
        p.*,
        COUNT(m.id)::int AS member_count
      FROM candidate_packs p
      LEFT JOIN candidate_pack_members m ON m.pack_id = p.id
      WHERE p.user_id = ${uid}
      GROUP BY p.id
      ORDER BY p.updated_at DESC
    `);
    res.json((result as any).rows ?? []);
  } catch (e) {
    console.error("[CandidatePacks] list error:", e);
    res.status(500).json({ error: "Failed to load packs" });
  }
});

// Create pack
router.post("/recruiting/candidate-packs", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const { name, role_title, client_company, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "name is required" });
  try {
    const result = await db.execute<any>(sql`
      INSERT INTO candidate_packs (user_id, name, role_title, client_company, description)
      VALUES (${uid}, ${name.trim()}, ${role_title?.trim() || null}, ${client_company?.trim() || null}, ${description?.trim() || null})
      RETURNING *
    `);
    res.json((result as any).rows?.[0]);
  } catch (e) {
    console.error("[CandidatePacks] create error:", e);
    res.status(500).json({ error: "Failed to create pack" });
  }
});

// Get single pack with members
router.get("/recruiting/candidate-packs/:id", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "invalid id" });
  try {
    const packResult = await db.execute<any>(sql`
      SELECT * FROM candidate_packs WHERE id = ${id} AND user_id = ${uid} LIMIT 1
    `);
    const pack = (packResult as any).rows?.[0];
    if (!pack) return res.status(404).json({ error: "Pack not found" });

    const membersResult = await db.execute<any>(sql`
      SELECT * FROM candidate_pack_members WHERE pack_id = ${id} ORDER BY sort_order ASC, added_at ASC
    `);
    pack.members = (membersResult as any).rows ?? [];
    res.json(pack);
  } catch (e) {
    console.error("[CandidatePacks] get error:", e);
    res.status(500).json({ error: "Failed to load pack" });
  }
});

// Update pack meta
router.put("/recruiting/candidate-packs/:id", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const id = Number(req.params.id);
  if (!await ownedPack(id, uid)) return res.status(404).json({ error: "Not found" });
  const { name, role_title, client_company, description, status } = req.body;
  try {
    const result = await db.execute<any>(sql`
      UPDATE candidate_packs SET
        name           = COALESCE(${name?.trim() || null}, name),
        role_title     = COALESCE(${role_title?.trim() || null}, role_title),
        client_company = COALESCE(${client_company?.trim() || null}, client_company),
        description    = COALESCE(${description?.trim() || null}, description),
        status         = COALESCE(${status || null}, status),
        updated_at     = NOW()
      WHERE id = ${id}
      RETURNING *
    `);
    res.json((result as any).rows?.[0]);
  } catch (e) {
    console.error("[CandidatePacks] update error:", e);
    res.status(500).json({ error: "Failed to update pack" });
  }
});

// Delete pack
router.delete("/recruiting/candidate-packs/:id", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const id = Number(req.params.id);
  if (!await ownedPack(id, uid)) return res.status(404).json({ error: "Not found" });
  try {
    await db.execute(sql`DELETE FROM candidate_packs WHERE id = ${id}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "Failed to delete pack" });
  }
});

// Add candidate to pack
router.post("/recruiting/candidate-packs/:id/members", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const packId = Number(req.params.id);
  const pack = await ownedPack(packId, uid);
  if (!pack) return res.status(404).json({ error: "Pack not found" });

  const {
    contact_id, pipeline_row_id, contact_name, contact_title, contact_company,
    contact_email, contact_linkedin, stage, bem_score, notes, is_featured,
  } = req.body;

  // Prevent duplicates by contact_id
  if (contact_id) {
    const existing = await db.execute<any>(sql`
      SELECT id FROM candidate_pack_members WHERE pack_id = ${packId} AND contact_id = ${contact_id} LIMIT 1
    `);
    if ((existing as any).rows?.length) {
      return res.status(409).json({ error: "Candidate already in pack" });
    }
  }

  const countResult = await db.execute<any>(sql`
    SELECT COUNT(*)::int AS n FROM candidate_pack_members WHERE pack_id = ${packId}
  `);
  const sortOrder = (countResult as any).rows?.[0]?.n ?? 0;

  try {
    const result = await db.execute<any>(sql`
      INSERT INTO candidate_pack_members
        (pack_id, contact_id, pipeline_row_id, contact_name, contact_title, contact_company,
         contact_email, contact_linkedin, stage, bem_score, notes, is_featured, sort_order)
      VALUES
        (${packId}, ${contact_id ?? null}, ${pipeline_row_id ?? null},
         ${contact_name ?? null}, ${contact_title ?? null}, ${contact_company ?? null},
         ${contact_email ?? null}, ${contact_linkedin ?? null},
         ${stage ?? null}, ${bem_score ?? null}, ${notes ?? null},
         ${is_featured ?? false}, ${sortOrder})
      RETURNING *
    `);
    // Touch pack updated_at
    await db.execute(sql`UPDATE candidate_packs SET updated_at = NOW() WHERE id = ${packId}`);
    res.json((result as any).rows?.[0]);
  } catch (e) {
    console.error("[CandidatePacks] add member error:", e);
    res.status(500).json({ error: "Failed to add candidate" });
  }
});

// Update member (bio, notes, featured, sort_order)
router.put("/recruiting/candidate-packs/:id/members/:mid", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const packId = Number(req.params.id);
  const mid = Number(req.params.mid);
  if (!await ownedPack(packId, uid)) return res.status(404).json({ error: "Not found" });
  const { bio, notes, is_featured, sort_order } = req.body;
  try {
    const result = await db.execute<any>(sql`
      UPDATE candidate_pack_members SET
        bio        = COALESCE(${bio ?? null}, bio),
        notes      = COALESCE(${notes ?? null}, notes),
        is_featured = COALESCE(${is_featured ?? null}, is_featured),
        sort_order = COALESCE(${sort_order ?? null}, sort_order)
      WHERE id = ${mid} AND pack_id = ${packId}
      RETURNING *
    `);
    res.json((result as any).rows?.[0]);
  } catch (e) {
    res.status(500).json({ error: "Failed to update member" });
  }
});

// Remove candidate from pack
router.delete("/recruiting/candidate-packs/:id/members/:mid", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const packId = Number(req.params.id);
  const mid = Number(req.params.mid);
  if (!await ownedPack(packId, uid)) return res.status(404).json({ error: "Not found" });
  try {
    await db.execute(sql`DELETE FROM candidate_pack_members WHERE id = ${mid} AND pack_id = ${packId}`);
    await db.execute(sql`UPDATE candidate_packs SET updated_at = NOW() WHERE id = ${packId}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "Failed to remove candidate" });
  }
});

// Generate AI bio for a member
router.post("/recruiting/candidate-packs/:id/members/:mid/bio", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const packId = Number(req.params.id);
  const mid = Number(req.params.mid);

  const packResult = await db.execute<any>(sql`
    SELECT * FROM candidate_packs WHERE id = ${packId} AND user_id = ${uid} LIMIT 1
  `);
  const pack = (packResult as any).rows?.[0];
  if (!pack) return res.status(404).json({ error: "Pack not found" });

  const memberResult = await db.execute<any>(sql`
    SELECT * FROM candidate_pack_members WHERE id = ${mid} AND pack_id = ${packId} LIMIT 1
  `);
  const member = (memberResult as any).rows?.[0];
  if (!member) return res.status(404).json({ error: "Member not found" });

  try {
    const bio = await generateBio(member, pack);
    const result = await db.execute<any>(sql`
      UPDATE candidate_pack_members
      SET bio = ${bio}, bio_generated_at = NOW()
      WHERE id = ${mid}
      RETURNING *
    `);
    res.json((result as any).rows?.[0]);
  } catch (e) {
    console.error("[CandidatePacks] bio error:", e);
    res.status(500).json({ error: "Bio generation failed", detail: String(e) });
  }
});

// Batch reorder
router.post("/recruiting/candidate-packs/:id/members/reorder", async (req, res) => {
  await ensureTables();
  const uid = userId(req);
  const packId = Number(req.params.id);
  if (!await ownedPack(packId, uid)) return res.status(404).json({ error: "Not found" });
  const { order }: { order: number[] } = req.body; // array of member IDs in new order
  try {
    for (let i = 0; i < order.length; i++) {
      await db.execute(sql`
        UPDATE candidate_pack_members SET sort_order = ${i} WHERE id = ${order[i]} AND pack_id = ${packId}
      `);
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "Reorder failed" });
  }
});

export default router;
