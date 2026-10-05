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
import { clerkClient } from "@clerk/express";
import { optionalAuth } from "../middleware/security.js";

const router = Router();
// Mounted at the API root; the ownership wall must apply only to pack paths.
// An unscoped router.use would also block public job listings and other apps.
router.use("/recruiting/candidate-packs", optionalAuth, requirePackOwner);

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
      resume_id        INTEGER REFERENCES recruiting_resumes(id) ON DELETE SET NULL,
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
  // Existing installations have the original snapshot membership table; add
  // this nullable link without rewriting any existing member rows.
  await db.execute(sql`
    ALTER TABLE candidate_pack_members
    ADD COLUMN IF NOT EXISTS resume_id INTEGER REFERENCES recruiting_resumes(id) ON DELETE SET NULL
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS candidate_pack_members_pack_resume_unique
    ON candidate_pack_members (pack_id, resume_id)
    WHERE resume_id IS NOT NULL
  `);
  tablesReady = true;
}

// ── Auth helper ────────────────────────────────────────────────────────────────

type PackOwner = { id: string; ids: string[]; email: string };

function verifiedOwner(req: any): string {
  const email = req.verifiedEmail as string | undefined;
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function verifiedClerkEmails(user: any): string[] {
  const primary =
    user.emailAddresses?.find((address: any) => address.id === user.primaryEmailAddressId) ??
    user.emailAddresses?.[0];
  const verified = (user.emailAddresses ?? [])
    .filter((address: any) => address.verification?.status === "verified" && typeof address.emailAddress === "string")
    .map((address: any) => address.emailAddress.trim().toLowerCase());
  const primaryEmail = primary?.emailAddress?.trim().toLowerCase();
  return primaryEmail && verified.includes(primaryEmail)
    ? [primaryEmail, ...verified.filter((address: string) => address !== primaryEmail)]
    : verified;
}

async function requirePackOwner(req: any, res: any, next: any): Promise<void> {
  let email = verifiedOwner(req);
  let clerkId = typeof req.auth?.userId === "string" ? req.auth.userId : "";

  if (clerkId) {
    try {
      const clerkEmails = verifiedClerkEmails(await clerkClient.users.getUser(clerkId));
      if (!clerkEmails.length || (email && !clerkEmails.includes(email))) {
        res.status(401).json({ error: "auth_required" });
        return;
      }
      email = email || clerkEmails[0];
    } catch {
      res.status(401).json({ error: "auth_required" });
      return;
    }
  } else if (email) {
    // The Talent Scout exchanges its verified Clerk session for a legacy
    // Bearer JWT containing the verified email. Resolve the Clerk subject so
    // packs created by the older req.auth.userId implementation remain owned
    // by the same account.
    try {
      const users = await clerkClient.users.getUserList({ emailAddress: [email], limit: 10 });
      const linked = users.data.find((user: any) =>
        user.emailAddresses?.some((address: any) =>
          address.emailAddress.trim().toLowerCase() === email &&
          address.verification?.status === "verified"
        )
      );
      if (linked) clerkId = linked.id;
    } catch {
      // A verified email is still a valid owner identity if Clerk lookup is
      // temporarily unavailable; only legacy Clerk-ID packs need the alias.
    }
  }

  if (!email) {
    res.status(401).json({ error: "auth_required" });
    return;
  }

  const ids = [...new Set([clerkId, email].filter(Boolean))];
  req.packOwner = { id: clerkId || email, ids, email } satisfies PackOwner;
  next();
}

function packOwner(req: any): PackOwner {
  return req.packOwner as PackOwner;
}

function ownerSql(owner: PackOwner) {
  return sql.join(owner.ids.map(id => sql`${id}`), sql`, `);
}

// ── Ownership guard ────────────────────────────────────────────────────────────

async function ownedPack(id: number, owner: PackOwner) {
  const rows = await db.execute<{ id: number }>(
    sql`SELECT id FROM candidate_packs WHERE id = ${id} AND user_id IN (${ownerSql(owner)}) LIMIT 1`,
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
  const owner = packOwner(req);
  try {
    const result = await db.execute<any>(sql`
      SELECT
        p.*,
        COUNT(m.id)::int AS member_count
      FROM candidate_packs p
      LEFT JOIN candidate_pack_members m ON m.pack_id = p.id
      WHERE p.user_id IN (${ownerSql(owner)})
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
  const owner = packOwner(req);
  const { name, role_title, client_company, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "name is required" });
  try {
    const result = await db.execute<any>(sql`
      INSERT INTO candidate_packs (user_id, name, role_title, client_company, description)
      VALUES (${owner.id}, ${name.trim()}, ${role_title?.trim() || null}, ${client_company?.trim() || null}, ${description?.trim() || null})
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
  const owner = packOwner(req);
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "invalid id" });
  try {
    const packResult = await db.execute<any>(sql`
      SELECT * FROM candidate_packs WHERE id = ${id} AND user_id IN (${ownerSql(owner)}) LIMIT 1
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

// List recruiter-uploaded candidate resumes from the Resume Vault. Keep this
// response deliberately metadata-only: never select extractedText, file bytes,
// or the full parsed resume object.
router.get("/recruiting/candidate-packs/:id/resume-vault", async (req, res) => {
  await ensureTables();
  const owner = packOwner(req);
  const packId = Number(req.params.id);
  if (!Number.isSafeInteger(packId) || packId < 1) return res.status(400).json({ error: "invalid id" });
  if (!await ownedPack(packId, owner)) return res.status(404).json({ error: "Pack not found" });

  try {
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(String(req.query.pageSize ?? "50"), 10) || 50));
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const searchPattern = `%${search}%`;
    const searchFilter = search
      ? sql`AND (
          r.filename ILIKE ${searchPattern}
          OR r.parsed->>'fullName' ILIKE ${searchPattern}
          OR r.parsed->>'currentTitle' ILIKE ${searchPattern}
          OR r.parsed->>'currentCompany' ILIKE ${searchPattern}
          OR r.parsed->>'email' ILIKE ${searchPattern}
          OR c.full_name ILIKE ${searchPattern}
          OR c.title ILIKE ${searchPattern}
          OR c.company_name ILIKE ${searchPattern}
          OR c.email ILIKE ${searchPattern}
        )`
      : sql``;
    const ownerEmail = owner.email;
    const [result, countResult] = await Promise.all([
      db.execute<any>(sql`
      SELECT
        r.id AS resume_id,
        r.contact_id,
        r.filename,
        COALESCE(NULLIF(r.parsed->>'fullName', ''), c.full_name) AS candidate_name,
        COALESCE(NULLIF(r.parsed->>'currentTitle', ''), c.title) AS candidate_title,
        COALESCE(NULLIF(r.parsed->>'currentCompany', ''), c.company_name) AS candidate_company,
        COALESCE(NULLIF(r.parsed->>'email', ''), c.email) AS candidate_email,
        COALESCE(NULLIF(r.parsed->>'linkedinUrl', ''), c.linkedin_url) AS candidate_linkedin,
        r.created_at
      FROM recruiting_resumes r
      LEFT JOIN recruiting_contacts c
        ON c.id = r.contact_id AND c.owner_email = ${ownerEmail}
      WHERE r.owner_key = ${ownerEmail} AND r.is_self_apply = FALSE
      ${searchFilter}
      ORDER BY r.created_at DESC
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      `),
      db.execute<any>(sql`
        SELECT COUNT(*)::int AS total
        FROM recruiting_resumes r
        LEFT JOIN recruiting_contacts c
          ON c.id = r.contact_id AND c.owner_email = ${ownerEmail}
        WHERE r.owner_key = ${ownerEmail} AND r.is_self_apply = FALSE
        ${searchFilter}
      `),
    ]);
    const candidates = (result as any).rows ?? [];
    const total = Number((countResult as any).rows?.[0]?.total ?? 0);
    return res.json({ candidates, page, pageSize, total, hasMore: page * pageSize < total });
  } catch (e) {
    console.error("[CandidatePacks] Resume Vault list error:", e);
    return res.status(500).json({ error: "Failed to load candidate resumes" });
  }
});

// Add one selected Resume Vault record using the existing candidate_pack_members
// snapshot schema. The server resolves all member fields from the owner's
// resume/contact records; callers cannot supply candidate identity fields.
router.post("/recruiting/candidate-packs/:id/resume-vault/:resumeId", async (req, res) => {
  await ensureTables();
  const packOwnerData = packOwner(req);
  const owner = packOwnerData.email;
  const packId = Number(req.params.id);
  const resumeId = Number(req.params.resumeId);
  if (!Number.isSafeInteger(packId) || packId < 1 || !Number.isSafeInteger(resumeId) || resumeId < 1) {
    return res.status(400).json({ error: "invalid id" });
  }
  if (!await ownedPack(packId, packOwnerData)) return res.status(404).json({ error: "Pack not found" });

  try {
    const resumeResult = await db.execute<any>(sql`
      SELECT
        r.contact_id,
        COALESCE(NULLIF(r.parsed->>'fullName', ''), c.full_name) AS candidate_name,
        COALESCE(NULLIF(r.parsed->>'currentTitle', ''), c.title) AS candidate_title,
        COALESCE(NULLIF(r.parsed->>'currentCompany', ''), c.company_name) AS candidate_company,
        COALESCE(NULLIF(r.parsed->>'email', ''), c.email) AS candidate_email,
        COALESCE(NULLIF(r.parsed->>'linkedinUrl', ''), c.linkedin_url) AS candidate_linkedin
      FROM recruiting_resumes r
      LEFT JOIN recruiting_contacts c
        ON c.id = r.contact_id AND c.owner_email = ${owner}
      WHERE r.id = ${resumeId} AND r.owner_key = ${owner} AND r.is_self_apply = FALSE
      LIMIT 1
    `);
    const resume = (resumeResult as any).rows?.[0];
    if (!resume) return res.status(404).json({ error: "Candidate resume not found" });

    if (resume.contact_id != null) {
      const existing = await db.execute<any>(sql`
        SELECT id FROM candidate_pack_members
        WHERE pack_id = ${packId} AND contact_id = ${resume.contact_id}
        LIMIT 1
      `);
      if ((existing as any).rows?.length) {
        return res.status(409).json({ error: "Candidate already in pack" });
      }
    }

    const countResult = await db.execute<any>(sql`
      SELECT COUNT(*)::int AS n FROM candidate_pack_members WHERE pack_id = ${packId}
    `);
    const sortOrder = (countResult as any).rows?.[0]?.n ?? 0;
    const memberResult = await db.execute<any>(sql`
      INSERT INTO candidate_pack_members
        (pack_id, resume_id, contact_id, pipeline_row_id, contact_name, contact_title, contact_company,
         contact_email, contact_linkedin, stage, bem_score, sort_order)
      VALUES
        (${packId}, ${resumeId}, ${resume.contact_id ?? null}, NULL, ${resume.candidate_name ?? null},
         ${resume.candidate_title ?? null}, ${resume.candidate_company ?? null},
         ${resume.candidate_email ?? null}, ${resume.candidate_linkedin ?? null},
         NULL, NULL, ${sortOrder})
      RETURNING *
    `);
    await db.execute(sql`UPDATE candidate_packs SET updated_at = NOW() WHERE id = ${packId}`);
    return res.json((memberResult as any).rows?.[0]);
  } catch (e) {
    if ((e as any)?.code === "23505" && (e as any)?.constraint === "candidate_pack_members_pack_resume_unique") {
      return res.status(409).json({ error: "Candidate resume already in pack" });
    }
    console.error("[CandidatePacks] add Resume Vault candidate error:", e);
    return res.status(500).json({ error: "Failed to add candidate" });
  }
});

// Update pack meta
router.put("/recruiting/candidate-packs/:id", async (req, res) => {
  await ensureTables();
  const owner = packOwner(req);
  const id = Number(req.params.id);
  if (!await ownedPack(id, owner)) return res.status(404).json({ error: "Not found" });
  const { name, role_title, client_company, description, status } = req.body;
  const conditional = Object.prototype.hasOwnProperty.call(req.body, "expected_description");
  const expected = req.body.expected_description;
  if (conditional && expected !== null && typeof expected !== "string") {
    return res.status(400).json({ error: "Invalid expected description" });
  }
  try {
    const result = await db.execute<any>(sql`
      UPDATE candidate_packs SET
        name           = COALESCE(${name?.trim() || null}, name),
        role_title     = COALESCE(${role_title?.trim() || null}, role_title),
        client_company = COALESCE(${client_company?.trim() || null}, client_company),
        description    = COALESCE(${description?.trim() || null}, description),
        status         = COALESCE(${status || null}, status),
        updated_at     = NOW()
      WHERE id = ${id} AND user_id IN (${ownerSql(owner)})
      ${conditional ? sql`AND description IS NOT DISTINCT FROM ${expected}` : sql``}
      RETURNING *
    `);
    if (!(result as any).rows?.length) {
      return res.status(409).json({ error: "The pack changed. Retry the import to preserve the latest notes." });
    }
    res.json((result as any).rows?.[0]);
  } catch (e) {
    console.error("[CandidatePacks] update error:", e);
    res.status(500).json({ error: "Failed to update pack" });
  }
});

// Delete pack
router.delete("/recruiting/candidate-packs/:id", async (req, res) => {
  await ensureTables();
  const owner = packOwner(req);
  const id = Number(req.params.id);
  if (!await ownedPack(id, owner)) return res.status(404).json({ error: "Not found" });
  try {
    await db.execute(sql`DELETE FROM candidate_packs WHERE id = ${id} AND user_id IN (${ownerSql(owner)})`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "Failed to delete pack" });
  }
});

// Add candidate to pack
router.post("/recruiting/candidate-packs/:id/members", async (req, res) => {
  await ensureTables();
  const owner = packOwner(req);
  const packId = Number(req.params.id);
  const pack = await ownedPack(packId, owner);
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
  const owner = packOwner(req);
  const packId = Number(req.params.id);
  const mid = Number(req.params.mid);
  if (!await ownedPack(packId, owner)) return res.status(404).json({ error: "Not found" });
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
  const owner = packOwner(req);
  const packId = Number(req.params.id);
  const mid = Number(req.params.mid);
  if (!await ownedPack(packId, owner)) return res.status(404).json({ error: "Not found" });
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
  const owner = packOwner(req);
  const packId = Number(req.params.id);
  const mid = Number(req.params.mid);

  const packResult = await db.execute<any>(sql`
    SELECT * FROM candidate_packs WHERE id = ${packId} AND user_id IN (${ownerSql(owner)}) LIMIT 1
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
  const owner = packOwner(req);
  const packId = Number(req.params.id);
  if (!await ownedPack(packId, owner)) return res.status(404).json({ error: "Not found" });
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
