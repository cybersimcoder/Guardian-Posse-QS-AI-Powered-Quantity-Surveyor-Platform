import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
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
import { recoverableReadiness } from "../lib/recoverableReadiness.js";

// Public router — GET list + GET single (mounted BEFORE protectedRouter wall)
export const wlrPublicRouter = Router();
// Protected router — POST/PATCH/DELETE (mounted INSIDE protectedRouter section)
export const wlrProtectedRouter = Router();
// Retain admin-only registry access without rejecting unrelated later routers.
wlrProtectedRouter.use(["/white-label-registry", "/white-label-registry-admin"], requireAdmin);

// ── Bootstrap table ──────────────────────────────────────────────────────────
export const whiteLabelRegistryReady = recoverableReadiness(async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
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
    ADD COLUMN IF NOT EXISTS desktop_nodes JSONB NOT NULL DEFAULT '[]'::jsonb;
  CREATE TABLE IF NOT EXISTS white_label_customer_audit (
    id BIGSERIAL PRIMARY KEY,
    partner_slug TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  -- Both customer management and telemetry await this shared promise. Create
  -- their common membership store before either starts its own schema work:
  -- concurrent CREATE TABLE IF NOT EXISTS can still race in PostgreSQL's
  -- type catalogue when the table does not exist yet.
  CREATE TABLE IF NOT EXISTS white_label_workspace_members (
    id SERIAL PRIMARY KEY,
    partner_slug TEXT NOT NULL,
    clerk_user_id TEXT,
    email TEXT,
    role TEXT NOT NULL DEFAULT 'viewer',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (clerk_user_id IS NOT NULL OR email IS NOT NULL)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS uq_wl_workspace_member_user
    ON white_label_workspace_members (partner_slug, clerk_user_id)
    WHERE clerk_user_id IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS uq_wl_workspace_member_email
    ON white_label_workspace_members (partner_slug, LOWER(email))
    WHERE email IS NOT NULL;
`);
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
});

// ── GET /api/white-label-registry  (public) ──────────────────────────────────
wlrPublicRouter.get("/white-label-registry", async (req, res) => {
  await whiteLabelRegistryReady;
  const status = req.query.status as string | undefined;
  try {
    const { rows } = await pool.query(
      `SELECT id, slug, name, abbrev, tagline, description, website,
              primary_color, secondary_color, bg_color,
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
              primary_color, secondary_color, bg_color,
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
  // New workspaces must be provisioned through the customer control plane,
  // which creates the initial pending superuser membership atomically.
  res.status(410).json({
    error: "Legacy registry creation is disabled",
    redirect: "/api/white-label-customers",
  });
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
    const actor = String((req as any).verifiedEmail ?? "platform-admin").toLowerCase();
    await pool.query(
      `INSERT INTO white_label_customer_audit (partner_slug,actor_email,action,details)
       VALUES ($1,$2,'branding_updated',$3::jsonb)`,
      [req.params.slug, actor, JSON.stringify({ fields: allowed.filter(key => key in req.body) })],
    );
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
    const actor = String((req as any).verifiedEmail ?? "platform-admin").toLowerCase();
    await pool.query(
      `INSERT INTO white_label_customer_audit (partner_slug,actor_email,action)
       VALUES ($1,$2,'customer_archived')`,
      [req.params.slug, actor],
    );
    res.json({ archived: true });
  } catch {
    res.status(500).json({ error: "Failed to archive partner" });
  }
});
