/**
 * White Label Registry — /api/white-label-registry
 *
 * Public GETs (no auth) so the QS Hub GlobalNav can load active partners
 * without requiring the user to be signed in.
 * Mutation endpoints (POST/PATCH/DELETE) require requireAuth — applied at
 * mount time in routes/index.ts via wlrProtectedRouter.
 */

import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAdmin } from "../middleware/security.js";

// Public router — GET list + GET single (mounted BEFORE protectedRouter wall)
export const wlrPublicRouter = Router();
// Protected router — POST/PATCH/DELETE (mounted INSIDE protectedRouter section)
export const wlrProtectedRouter = Router();
wlrProtectedRouter.use(requireAdmin);

// ── Bootstrap table ──────────────────────────────────────────────────────────
export const whiteLabelRegistryReady = pool.query(`
  CREATE TABLE IF NOT EXISTS white_label_partners (
    id                  SERIAL PRIMARY KEY,
    slug                TEXT UNIQUE NOT NULL,
    name                TEXT NOT NULL,
    abbrev              TEXT NOT NULL DEFAULT '',
    tagline             TEXT NOT NULL DEFAULT '',
    description         TEXT NOT NULL DEFAULT '',
    website             TEXT NOT NULL DEFAULT '',
    logo_svg            TEXT,
    primary_color       TEXT NOT NULL DEFAULT '#1A6FD6',
    secondary_color     TEXT NOT NULL DEFAULT '#C0CEDD',
    bg_color            TEXT NOT NULL DEFAULT '#050D1A',
    licensed_modules    JSONB NOT NULL DEFAULT '[]'::jsonb,
    compliance_frameworks JSONB NOT NULL DEFAULT '[]'::jsonb,
    pi_nodes            JSONB NOT NULL DEFAULT '[]'::jsonb,
    desktop_nodes       JSONB NOT NULL DEFAULT '[]'::jsonb,
    contact_name        TEXT,
    contact_email       TEXT,
    status              TEXT NOT NULL DEFAULT 'onboarding',
    artifact_path       TEXT,
    crm_company_id      INTEGER,
    notes               TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE white_label_partners
    ADD COLUMN IF NOT EXISTS desktop_nodes JSONB NOT NULL DEFAULT '[]'::jsonb
`).then(async () => {
  // Retain the BFS partner record without claiming a standalone deployed artifact.
  await pool.query(`
    INSERT INTO white_label_partners
      (slug, name, abbrev, tagline, description, website,
       primary_color, secondary_color, bg_color,
       licensed_modules, compliance_frameworks, pi_nodes,
       status, artifact_path)
    VALUES
      ('brown-federal-services',
       'Brown Federal Services',
       'BF',
       'Federal Intelligence, Proven at Every Step',
       'Brown Federal Services delivers federal compliance and regulatory intelligence powered by Guardian Posse — where every finding carries a provable audit trail.',
       'https://brownfederalservices.com',
       '#1A6FD6', '#C0CEDD', '#050D1A',
       '["CMMC L2 Evidence","Verified Legal AI","Forward Plan Engine","Spend Forensics","Sovereign Desktop Agent","AI Governance Evidence","Talent Scout"]'::jsonb,
       '["CMMC L2","NIST 800-171","NRC / DOE Regulatory","DCAA Audit","OT / ICS / SCADA","AI Governance"]'::jsonb,
       '["FPE-HARVEST-Pi","CMMC-Pi","GP-HUB-Pi Pro"]'::jsonb,
       'active',
        NULL)
    ON CONFLICT (slug) DO NOTHING
  `);
  await pool.query(`
    UPDATE white_label_partners
    SET artifact_path = NULL, updated_at = NOW()
    WHERE slug = 'brown-federal-services'
  `);
  console.log("[white-label-registry] table ready");
}).catch((e: unknown) => console.error("[white-label-registry] table error:", e));

// ── GET /api/white-label-registry  (public) ──────────────────────────────────
wlrPublicRouter.get("/white-label-registry", async (req, res) => {
  await whiteLabelRegistryReady;
  const status = req.query.status as string | undefined;
  try {
    const { rows } = await pool.query(
      `SELECT id, slug, name, abbrev, tagline, description, website,
              primary_color, secondary_color, bg_color, logo_svg,
               licensed_modules, compliance_frameworks, status, artifact_path,
               created_at, updated_at
       FROM white_label_partners
       ${status ? "WHERE status = $1" : "WHERE status != 'archived'"}
       ORDER BY created_at ASC`,
      status ? [status] : [],
    );
    res.json({ partners: rows });
  } catch {
    res.status(500).json({ error: "Failed to fetch partners" });
  }
});

// ── GET /api/white-label-registry/:slug  (public) ────────────────────────────
wlrPublicRouter.get("/white-label-registry/:slug", async (req, res) => {
  await whiteLabelRegistryReady;
  try {
    const { rows } = await pool.query(
      `SELECT id, slug, name, abbrev, tagline, description, website,
              primary_color, secondary_color, bg_color, logo_svg,
              licensed_modules, compliance_frameworks, status, artifact_path,
              created_at, updated_at
       FROM white_label_partners
       WHERE slug = $1`,
      [req.params.slug],
    );
    if (!rows.length) return res.status(404).json({ error: "Partner not found" });
    res.json({ partner: rows[0] });
  } catch {
    res.status(500).json({ error: "Failed to fetch partner" });
  }
});

// ── GET /api/white-label-registry-admin  (admin) ──────────────────────────────
wlrProtectedRouter.get("/white-label-registry-admin", async (_req, res) => {
  await whiteLabelRegistryReady;
  try {
    const { rows } = await pool.query(
      `SELECT *
       FROM white_label_partners
       ORDER BY created_at ASC`,
    );
    res.json({ partners: rows });
  } catch {
    res.status(500).json({ error: "Failed to fetch partners" });
  }
});

// ── POST /api/white-label-registry  (protected) ──────────────────────────────
wlrProtectedRouter.post("/white-label-registry", async (req, res) => {
  await whiteLabelRegistryReady;
  const {
    slug, name, abbrev = "", tagline = "", description = "", website = "",
    logo_svg, primary_color = "#1A6FD6", secondary_color = "#C0CEDD",
    bg_color = "#050D1A", licensed_modules = [], compliance_frameworks = [],
    pi_nodes = [], desktop_nodes = [], contact_name, contact_email, status = "onboarding",
    artifact_path, crm_company_id, notes,
  } = req.body as Record<string, unknown>;

  if (!slug || !name) return res.status(400).json({ error: "slug and name are required" });

  try {
    const { rows } = await pool.query(
      `INSERT INTO white_label_partners
        (slug, name, abbrev, tagline, description, website, logo_svg,
         primary_color, secondary_color, bg_color,
         licensed_modules, compliance_frameworks, pi_nodes, desktop_nodes,
         contact_name, contact_email, status, artifact_path, crm_company_id, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       RETURNING *`,
      [slug, name, abbrev, tagline, description, website, logo_svg ?? null,
       primary_color, secondary_color, bg_color,
       JSON.stringify(licensed_modules), JSON.stringify(compliance_frameworks),
       JSON.stringify(pi_nodes), JSON.stringify(desktop_nodes),
       contact_name ?? null, contact_email ?? null, status, artifact_path ?? null,
       crm_company_id ?? null, notes ?? null],
    );
    res.status(201).json({ partner: rows[0] });
  } catch (e: unknown) {
    const pg = e as { code?: string };
    if (pg?.code === "23505") return res.status(409).json({ error: "Slug already exists" });
    res.status(500).json({ error: "Failed to create partner" });
  }
});

// ── PATCH /api/white-label-registry/:slug  (protected) ───────────────────────
wlrProtectedRouter.patch("/white-label-registry/:slug", async (req, res) => {
  await whiteLabelRegistryReady;
  const allowed = [
    "name","abbrev","tagline","description","website","logo_svg",
    "primary_color","secondary_color","bg_color","licensed_modules",
    "compliance_frameworks","pi_nodes","desktop_nodes","contact_name","contact_email",
    "status","artifact_path","crm_company_id","notes",
  ];
  const fields: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  for (const key of allowed) {
    if (key in req.body) {
      fields.push(`${key} = $${i++}`);
      const v = (req.body as Record<string, unknown>)[key];
      values.push(typeof v === "object" && v !== null ? JSON.stringify(v) : v);
    }
  }
  if (!fields.length) return res.status(400).json({ error: "No updatable fields" });
  fields.push(`updated_at = NOW()`);
  values.push(req.params.slug);
  try {
    const { rows } = await pool.query(
      `UPDATE white_label_partners SET ${fields.join(", ")} WHERE slug = $${i} RETURNING *`,
      values,
    );
    if (!rows.length) return res.status(404).json({ error: "Partner not found" });
    res.json({ partner: rows[0] });
  } catch {
    res.status(500).json({ error: "Failed to update partner" });
  }
});

// ── DELETE /api/white-label-registry/:slug  (protected — archives, not hard delete) ──
wlrProtectedRouter.delete("/white-label-registry/:slug", async (req, res) => {
  await whiteLabelRegistryReady;
  try {
    const { rows } = await pool.query(
      `UPDATE white_label_partners SET status = 'archived', updated_at = NOW()
       WHERE slug = $1 RETURNING id`,
      [req.params.slug],
    );
    if (!rows.length) return res.status(404).json({ error: "Partner not found" });
    res.json({ archived: true });
  } catch {
    res.status(500).json({ error: "Failed to archive partner" });
  }
});
