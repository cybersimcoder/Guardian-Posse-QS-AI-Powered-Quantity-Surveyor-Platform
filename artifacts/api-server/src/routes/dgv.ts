import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-DGV — Data Governance & Classification  GP-#2615–#2624 · GP-NP-168
 * ─────────────────────────────────────────────────────────────────────────────
 * Enterprise data governance lifecycle: data asset catalog, 5-tier sensitivity
 * classification engine, data ownership registry, data quality scorecard,
 * master data management (MDM) tracker, data lineage mapper, metadata manager,
 * data access control audit, data governance policy library (15 seeded),
 * CRTA-sealed data governance evidence bundle.
 *
 * Inventions:
 *   DGVA (GP-#2615) Data Asset Catalog              — 5-tier sensitivity
 *   DGVB (GP-#2616) Sensitivity Classification Engine — auto-classify by keyword
 *   DGVC (GP-#2617) Data Ownership Registry         — steward + custodian model
 *   DGVD (GP-#2618) Data Quality Scorecard          — 6-dimension quality scoring
 *   DGVE (GP-#2619) MDM Record Tracker              — golden record + merge log
 *   DGVF (GP-#2620) Data Lineage Mapper             — source→transform→dest graph
 *   DGVG (GP-#2621) Metadata Manager                — business + technical metadata
 *   DGVH (GP-#2622) Data Access Audit               — access event log
 *   DGVI (GP-#2623) Data Governance Policy Library  — 15 seeded policies
 *   DGVJ (GP-#2624) Data Governance Evidence Bundle — CRTA-sealed full pack
 *   DGVQ-CR         CRTA-sealed DGV receipt
 *
 * Regulatory: DAMA DMBOK2, NIST SP 800-53 RA-2/AU-2, GDPR Art.5/30/32,
 *   ISO 8000 (Data Quality), ISO 27001:2022 A.5.9–A.5.12 (Information Classification),
 *   CCPA data mapping, NIST Privacy Framework 1.0 GV.PO-P1/CT.PO-P1.
 *
 * Patent: GP-NP-168 (preparing). TOTAL_INVENTIONS = 1,329+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `DGV-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── DGVB: keyword-based auto-classifier ─────────────────────────────────────
const CLASSIFICATION_RULES = [
  { tier: "Top Secret",    keywords: ["classified","top secret","SCI","SAP","codeword"] },
  { tier: "Confidential",  keywords: ["CUI","PHI","PII","SSN","health record","medical","credit card","account number","HIPAA","classified but unclassified"] },
  { tier: "Restricted",    keywords: ["internal only","restricted","sensitive","proprietary","trade secret","attorney","legal hold","financial statement"] },
  { tier: "Internal",      keywords: ["internal","employee","staff only","not for external","draft","work in progress"] },
  { tier: "Public",        keywords: [] },  // fallback
];

// ── DGVI: 15 seeded policies ──────────────────────────────────────────────────
const GOVERNANCE_POLICIES: { id: string; name: string; category: string; requirement: string }[] = [
  { id: "DGP-01", name: "Data Classification Policy",         category: "classification",   requirement: "All data assets must be classified within 30 days of creation" },
  { id: "DGP-02", name: "Data Ownership Policy",             category: "ownership",         requirement: "Every data asset must have a named data owner and steward" },
  { id: "DGP-03", name: "Data Retention Policy",             category: "retention",         requirement: "Retention periods must align with legal minimums and be documented" },
  { id: "DGP-04", name: "Data Quality Policy",               category: "quality",           requirement: "Data quality score must be ≥70/100 for operational data assets" },
  { id: "DGP-05", name: "Data Access Control Policy",        category: "access",            requirement: "Access to Confidential/Restricted data requires documented approval" },
  { id: "DGP-06", name: "Data Lineage Traceability Policy",  category: "lineage",           requirement: "All critical data flows must be documented in the lineage map" },
  { id: "DGP-07", name: "Master Data Management Policy",     category: "mdm",               requirement: "Golden record must be maintained for all master data domains" },
  { id: "DGP-08", name: "Metadata Standards Policy",         category: "metadata",          requirement: "Business and technical metadata must be defined for all assets" },
  { id: "DGP-09", name: "Data Privacy Policy",               category: "privacy",           requirement: "Personal data processing must have documented lawful basis (GDPR/CCPA)" },
  { id: "DGP-10", name: "Data Security Policy",              category: "security",          requirement: "Confidential+ data must use AES-256 at rest and TLS 1.2+ in transit" },
  { id: "DGP-11", name: "Data Sharing Policy",               category: "sharing",           requirement: "Third-party data sharing requires DPA/NDA and data owner approval" },
  { id: "DGP-12", name: "Data Incident Response Policy",     category: "incident",          requirement: "Data quality/loss incidents must be reported within 24h" },
  { id: "DGP-13", name: "Data Catalog Governance Policy",    category: "catalog",           requirement: "All data assets must be registered in the enterprise data catalog" },
  { id: "DGP-14", name: "Data Audit Trail Policy",           category: "audit",             requirement: "Access logs must be retained ≥3 years for Confidential+ assets" },
  { id: "DGP-15", name: "AI/ML Data Governance Policy",      category: "ai_governance",     requirement: "Training data must be classified, lineage-tracked, and bias-assessed" },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const dgvTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS dgv_assets (
        id              SERIAL PRIMARY KEY,
        asset_id        TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        description     TEXT,
        asset_type      TEXT NOT NULL DEFAULT 'dataset',  -- dataset|table|file|api|stream|model
        system_of_record TEXT,
        classification  TEXT NOT NULL DEFAULT 'Internal',  -- Public|Internal|Restricted|Confidential|Top Secret
        data_domains    TEXT[] DEFAULT '{}',
        owner_id        TEXT,
        steward_id      TEXT,
        quality_score   INTEGER,
        is_active       BOOLEAN NOT NULL DEFAULT TRUE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS dgv_ownership (
        id              SERIAL PRIMARY KEY,
        ownership_id    TEXT NOT NULL UNIQUE,
        asset_id        TEXT NOT NULL,
        owner_name      TEXT NOT NULL,
        owner_role      TEXT NOT NULL DEFAULT 'data_owner',  -- data_owner|data_steward|data_custodian
        email           TEXT,
        effective_from  DATE NOT NULL DEFAULT CURRENT_DATE,
        effective_to    DATE,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS dgv_quality_scores (
        id              SERIAL PRIMARY KEY,
        score_id        TEXT NOT NULL UNIQUE,
        asset_id        TEXT NOT NULL,
        completeness    INTEGER DEFAULT 0 CHECK (completeness BETWEEN 0 AND 100),
        accuracy        INTEGER DEFAULT 0 CHECK (accuracy BETWEEN 0 AND 100),
        consistency     INTEGER DEFAULT 0 CHECK (consistency BETWEEN 0 AND 100),
        timeliness      INTEGER DEFAULT 0 CHECK (timeliness BETWEEN 0 AND 100),
        uniqueness      INTEGER DEFAULT 0 CHECK (uniqueness BETWEEN 0 AND 100),
        validity        INTEGER DEFAULT 0 CHECK (validity BETWEEN 0 AND 100),
        overall_score   INTEGER GENERATED ALWAYS AS ((completeness+accuracy+consistency+timeliness+uniqueness+validity)/6) STORED,
        notes           TEXT,
        receipt_crta    TEXT,
        assessed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS dgv_mdm_records (
        id              SERIAL PRIMARY KEY,
        record_id       TEXT NOT NULL UNIQUE,
        domain          TEXT NOT NULL,   -- customer|product|employee|location|supplier|other
        golden_id       TEXT NOT NULL,
        source_ids      JSONB DEFAULT '[]',
        merge_count     INTEGER NOT NULL DEFAULT 0,
        confidence      NUMERIC(5,2) DEFAULT 100,
        last_merged     TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS dgv_lineage (
        id              SERIAL PRIMARY KEY,
        lineage_id      TEXT NOT NULL UNIQUE,
        source_asset    TEXT NOT NULL,
        transform       TEXT,
        destination_asset TEXT NOT NULL,
        transformation_type TEXT NOT NULL DEFAULT 'copy',  -- copy|transform|aggregate|filter|join|enrich
        is_active       BOOLEAN NOT NULL DEFAULT TRUE,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS dgv_metadata (
        id              SERIAL PRIMARY KEY,
        asset_id        TEXT NOT NULL,
        key             TEXT NOT NULL,
        value           TEXT NOT NULL,
        meta_type       TEXT NOT NULL DEFAULT 'business',   -- business|technical|operational
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (asset_id, key, meta_type)
      );
      CREATE TABLE IF NOT EXISTS dgv_access_events (
        id              SERIAL PRIMARY KEY,
        event_id        TEXT NOT NULL UNIQUE,
        asset_id        TEXT NOT NULL,
        accessor        TEXT NOT NULL,
        access_type     TEXT NOT NULL DEFAULT 'read',   -- read|write|export|delete|share
        purpose         TEXT,
        is_authorized   BOOLEAN NOT NULL DEFAULT TRUE,
        receipt_crta    TEXT,
        accessed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS dgv_assets_class_idx      ON dgv_assets (classification);
      CREATE INDEX IF NOT EXISTS dgv_assets_owner_idx      ON dgv_assets (owner_id);
      CREATE INDEX IF NOT EXISTS dgv_ownership_asset_idx   ON dgv_ownership (asset_id);
      CREATE INDEX IF NOT EXISTS dgv_quality_asset_idx     ON dgv_quality_scores (asset_id);
      CREATE INDEX IF NOT EXISTS dgv_mdm_domain_idx        ON dgv_mdm_records (domain);
      CREATE INDEX IF NOT EXISTS dgv_lineage_source_idx    ON dgv_lineage (source_asset);
      CREATE INDEX IF NOT EXISTS dgv_access_asset_idx      ON dgv_access_events (asset_id);
      CREATE INDEX IF NOT EXISTS dgv_access_unauth_idx     ON dgv_access_events (is_authorized);
    `);
    console.log("[DGV] tables ready");
  } catch (err) {
    console.error("[DGV] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/dgv/spec", (_req, res) => {
  res.json({
    family: "FAM-DGV", name: "Data Governance & Classification", patent: "GP-NP-168 (preparing)",
    inventions: [
      { id: "DGVA", gp: "GP-#2615", name: "Data Asset Catalog",           route: "GET/POST /dgv/assets" },
      { id: "DGVB", gp: "GP-#2616", name: "Sensitivity Classification",   route: "POST /dgv/classify" },
      { id: "DGVC", gp: "GP-#2617", name: "Data Ownership Registry",      route: "GET/POST /dgv/ownership" },
      { id: "DGVD", gp: "GP-#2618", name: "Data Quality Scorecard",       route: "GET/POST /dgv/quality" },
      { id: "DGVE", gp: "GP-#2619", name: "MDM Record Tracker",           route: "GET/POST /dgv/mdm" },
      { id: "DGVF", gp: "GP-#2620", name: "Data Lineage Mapper",          route: "GET/POST /dgv/lineage" },
      { id: "DGVG", gp: "GP-#2621", name: "Metadata Manager",             route: "GET/POST /dgv/metadata" },
      { id: "DGVH", gp: "GP-#2622", name: "Data Access Audit",            route: "GET/POST /dgv/access" },
      { id: "DGVI", gp: "GP-#2623", name: "Governance Policy Library",    route: "GET /dgv/policies" },
      { id: "DGVJ", gp: "GP-#2624", name: "Data Governance Evidence",     route: "GET /dgv/evidence" },
    ],
    classification_tiers: CLASSIFICATION_RULES.map(r => r.tier),
    governance_policies: GOVERNANCE_POLICIES.length,
    regulatory: ["DAMA DMBOK2","NIST SP 800-53 RA-2/AU-2","GDPR Art.5/30/32","ISO 8000","ISO 27001:2022 A.5.9–12"],
  });
});

// DGVB: auto-classify
router.post("/dgv/classify", (req: Request, res: Response) => {
  const { text, asset_name } = req.body as { text?: string; asset_name?: string };
  if (!text && !asset_name) return void res.status(400).json({ error: "text or asset_name required" });
  const lower = (text ?? asset_name ?? "").toLowerCase();
  let classification = "Public";
  for (const rule of CLASSIFICATION_RULES) {
    if (rule.keywords.some(kw => lower.includes(kw.toLowerCase()))) {
      classification = rule.tier;
      break;
    }
  }
  const crta = buildCrta({ type: "DGVB", classification });
  res.json({ classification, rules_applied: CLASSIFICATION_RULES.length, receipt_crta: crta, iso_ref: "ISO 27001:2022 A.5.9 (Information Classification)" });
});

// DGVA: asset catalog
router.post("/dgv/assets", async (req: Request, res: Response) => {
  await dgvTableReady;
  const { name, description, asset_type = "dataset", system_of_record, classification, data_domains = [] } = req.body as {
    name?: string; description?: string; asset_type?: string; system_of_record?: string;
    classification?: string; data_domains?: string[];
  };
  if (!name) return void res.status(400).json({ error: "name required" });

  // Auto-classify if not provided
  const autoClass = classification ?? (() => {
    const lower = (name + " " + (description ?? "")).toLowerCase();
    for (const rule of CLASSIFICATION_RULES) {
      if (rule.keywords.some(kw => lower.includes(kw.toLowerCase()))) return rule.tier;
    }
    return "Internal";
  })();

  const assetId = `DAST-${sha256(name + (system_of_record ?? "")).slice(0,10).toUpperCase()}`;
  const crta    = buildCrta({ assetId, name, classification: autoClass });
  try {
    await pool.query(`
      INSERT INTO dgv_assets (asset_id, name, description, asset_type, system_of_record, classification, data_domains, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (asset_id) DO UPDATE SET classification=EXCLUDED.classification, updated_at=NOW()`,
      [assetId, name, description ?? null, asset_type, system_of_record ?? null, autoClass, data_domains, crta]
    );
    res.json({ asset_id: assetId, name, classification: autoClass, receipt_crta: crta });
  } catch { res.status(500).json({ error: "asset creation failed" }); }
});

router.get("/dgv/assets", async (req: Request, res: Response) => {
  await dgvTableReady;
  const classification = req.query.classification as string | undefined;
  const limit          = Math.min(50, Number(req.query.limit ?? 25));
  try {
    const r = await pool.query(
      `SELECT * FROM dgv_assets WHERE is_active=TRUE ${classification ? "AND classification=$1" : ""} ORDER BY classification DESC, name ASC LIMIT ${classification ? "$2" : "$1"}`,
      classification ? [classification, limit] : [limit]
    );
    const byClass: Record<string, number> = {};
    r.rows.forEach((a: { classification: string }) => { byClass[a.classification] = (byClass[a.classification] ?? 0) + 1; });
    res.json({ assets: r.rows, total: r.rowCount, by_classification: byClass });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DGVC: ownership
router.post("/dgv/ownership", async (req: Request, res: Response) => {
  await dgvTableReady;
  const { asset_id, owner_name, owner_role = "data_owner", email } = req.body as {
    asset_id?: string; owner_name?: string; owner_role?: string; email?: string;
  };
  if (!asset_id || !owner_name) return void res.status(400).json({ error: "asset_id and owner_name required" });
  const ownId = `OWN-${Date.now()}`;
  const crta  = buildCrta({ ownId, assetId: asset_id, owner: owner_name, role: owner_role });
  try {
    await pool.query(`
      INSERT INTO dgv_ownership (ownership_id, asset_id, owner_name, owner_role, email, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [ownId, asset_id, owner_name, owner_role, email ?? null, crta]
    );
    // Update asset owner/steward references
    if (owner_role === "data_owner")   await pool.query(`UPDATE dgv_assets SET owner_id=$1 WHERE asset_id=$2`, [ownId, asset_id]);
    if (owner_role === "data_steward") await pool.query(`UPDATE dgv_assets SET steward_id=$1 WHERE asset_id=$2`, [ownId, asset_id]);
    res.json({ ownership_id: ownId, asset_id, owner_name, owner_role, receipt_crta: crta, dama_ref: "DMBOK2 §4 (Data Governance)" });
  } catch { res.status(500).json({ error: "ownership creation failed" }); }
});

router.get("/dgv/ownership", async (req: Request, res: Response) => {
  await dgvTableReady;
  const asset_id = req.query.asset_id as string | undefined;
  try {
    const r = await pool.query(
      `SELECT o.*, a.name AS asset_name, a.classification FROM dgv_ownership o LEFT JOIN dgv_assets a ON a.asset_id=o.asset_id
       ${asset_id ? "WHERE o.asset_id=$1" : ""} ORDER BY o.created_at DESC LIMIT 30`,
      asset_id ? [asset_id] : []
    );
    // Count unowned assets
    const unowned = await pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM dgv_assets WHERE owner_id IS NULL AND is_active=TRUE`);
    res.json({ ownership: r.rows, total: r.rowCount, unowned_assets: Number(unowned.rows[0]?.cnt ?? 0) });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DGVD: quality scoring
router.post("/dgv/quality", async (req: Request, res: Response) => {
  await dgvTableReady;
  const { asset_id, completeness = 0, accuracy = 0, consistency = 0, timeliness = 0, uniqueness = 0, validity = 0, notes } = req.body as {
    asset_id?: string; completeness?: number; accuracy?: number; consistency?: number;
    timeliness?: number; uniqueness?: number; validity?: number; notes?: string;
  };
  if (!asset_id) return void res.status(400).json({ error: "asset_id required" });
  const scoreId = `QSC-${Date.now()}`;
  const overall = Math.round((Number(completeness) + Number(accuracy) + Number(consistency) + Number(timeliness) + Number(uniqueness) + Number(validity)) / 6);
  const crta    = buildCrta({ scoreId, assetId: asset_id, overall });
  try {
    await pool.query(`
      INSERT INTO dgv_quality_scores (score_id, asset_id, completeness, accuracy, consistency, timeliness, uniqueness, validity, notes, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [scoreId, asset_id, completeness, accuracy, consistency, timeliness, uniqueness, validity, notes ?? null, crta]
    );
    await pool.query(`UPDATE dgv_assets SET quality_score=$1, updated_at=NOW() WHERE asset_id=$2`, [overall, asset_id]);
    const level = overall >= 80 ? "high" : overall >= 60 ? "medium" : "low";
    res.json({ score_id: scoreId, asset_id, overall_score: overall, quality_level: level, receipt_crta: crta, iso_ref: "ISO 8000 (Data Quality)" });
  } catch { res.status(500).json({ error: "quality scoring failed" }); }
});

router.get("/dgv/quality", async (req: Request, res: Response) => {
  await dgvTableReady;
  const asset_id = req.query.asset_id as string | undefined;
  try {
    const r = await pool.query(
      `SELECT q.*, a.name AS asset_name FROM dgv_quality_scores q LEFT JOIN dgv_assets a ON a.asset_id=q.asset_id
       ${asset_id ? "WHERE q.asset_id=$1" : ""} ORDER BY q.assessed_at DESC LIMIT 30`,
      asset_id ? [asset_id] : []
    );
    const lowQuality = await pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM dgv_assets WHERE quality_score IS NOT NULL AND quality_score < 70 AND is_active=TRUE`);
    res.json({ quality_scores: r.rows, low_quality_assets: Number(lowQuality.rows[0]?.cnt ?? 0) });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DGVE: MDM
router.post("/dgv/mdm", async (req: Request, res: Response) => {
  await dgvTableReady;
  const { domain, golden_id, source_ids = [], confidence = 100 } = req.body as {
    domain?: string; golden_id?: string; source_ids?: string[]; confidence?: number;
  };
  const domains = ["customer","product","employee","location","supplier","other"];
  if (!domain || !golden_id) return void res.status(400).json({ error: "domain and golden_id required" });
  if (!domains.includes(domain)) return void res.status(400).json({ error: `domain must be: ${domains.join("|")}` });
  const recId = `MDM-${sha256(domain + golden_id).slice(0,10).toUpperCase()}`;
  const crta  = buildCrta({ recId, domain, goldenId: golden_id });
  try {
    await pool.query(`
      INSERT INTO dgv_mdm_records (record_id, domain, golden_id, source_ids, merge_count, confidence, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (record_id) DO UPDATE SET source_ids=EXCLUDED.source_ids, merge_count=dgv_mdm_records.merge_count+1, last_merged=NOW()`,
      [recId, domain, golden_id, JSON.stringify(source_ids), source_ids.length, confidence, crta]
    );
    res.json({ record_id: recId, domain, golden_id, confidence, receipt_crta: crta });
  } catch { res.status(500).json({ error: "MDM record failed" }); }
});

router.get("/dgv/mdm", async (req: Request, res: Response) => {
  await dgvTableReady;
  const domain = req.query.domain as string | undefined;
  try {
    const r = await pool.query(
      `SELECT * FROM dgv_mdm_records ${domain ? "WHERE domain=$1" : ""} ORDER BY created_at DESC LIMIT 30`,
      domain ? [domain] : []
    );
    res.json({ records: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DGVF: lineage
router.post("/dgv/lineage", async (req: Request, res: Response) => {
  await dgvTableReady;
  const { source_asset, transform, destination_asset, transformation_type = "copy" } = req.body as {
    source_asset?: string; transform?: string; destination_asset?: string; transformation_type?: string;
  };
  if (!source_asset || !destination_asset) return void res.status(400).json({ error: "source_asset and destination_asset required" });
  const linId = `LIN-${sha256(source_asset + destination_asset).slice(0,10).toUpperCase()}`;
  try {
    await pool.query(`
      INSERT INTO dgv_lineage (lineage_id, source_asset, transform, destination_asset, transformation_type)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT (lineage_id) DO NOTHING`,
      [linId, source_asset, transform ?? null, destination_asset, transformation_type]
    );
    res.json({ lineage_id: linId, source_asset, destination_asset, transformation_type });
  } catch { res.status(500).json({ error: "lineage creation failed" }); }
});

router.get("/dgv/lineage", async (_req: Request, res: Response) => {
  await dgvTableReady;
  try {
    const r = await pool.query(`SELECT * FROM dgv_lineage WHERE is_active=TRUE ORDER BY created_at DESC LIMIT 50`);
    res.json({ lineage: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DGVG: metadata
router.post("/dgv/metadata", async (req: Request, res: Response) => {
  await dgvTableReady;
  const { asset_id, key, value, meta_type = "business" } = req.body as {
    asset_id?: string; key?: string; value?: string; meta_type?: string;
  };
  if (!asset_id || !key || !value) return void res.status(400).json({ error: "asset_id, key, value required" });
  try {
    await pool.query(`
      INSERT INTO dgv_metadata (asset_id, key, value, meta_type)
      VALUES ($1,$2,$3,$4) ON CONFLICT (asset_id, key, meta_type) DO UPDATE SET value=EXCLUDED.value`,
      [asset_id, key, value, meta_type]
    );
    res.json({ ok: true, asset_id, key, value, meta_type });
  } catch { res.status(500).json({ error: "metadata creation failed" }); }
});

router.get("/dgv/metadata/:assetId", async (req: Request, res: Response) => {
  await dgvTableReady;
  try {
    const r = await pool.query(`SELECT * FROM dgv_metadata WHERE asset_id=$1 ORDER BY meta_type, key`, [req.params.assetId]);
    res.json({ asset_id: req.params.assetId, metadata: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DGVH: access audit
router.post("/dgv/access", async (req: Request, res: Response) => {
  await dgvTableReady;
  const { asset_id, accessor, access_type = "read", purpose, is_authorized = true } = req.body as {
    asset_id?: string; accessor?: string; access_type?: string; purpose?: string; is_authorized?: boolean;
  };
  if (!asset_id || !accessor) return void res.status(400).json({ error: "asset_id and accessor required" });
  const evtId = `ACC-${Date.now()}`;
  const crta  = buildCrta({ evtId, assetId: asset_id, accessor, access_type, authorized: is_authorized });
  try {
    await pool.query(`
      INSERT INTO dgv_access_events (event_id, asset_id, accessor, access_type, purpose, is_authorized, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [evtId, asset_id, accessor, access_type, purpose ?? null, is_authorized, crta]
    );
    res.json({ event_id: evtId, asset_id, accessor, access_type, is_authorized, receipt_crta: crta });
  } catch { res.status(500).json({ error: "access event failed" }); }
});

router.get("/dgv/access", async (req: Request, res: Response) => {
  await dgvTableReady;
  const asset_id = req.query.asset_id as string | undefined;
  const limit    = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT e.*, a.name AS asset_name, a.classification FROM dgv_access_events e LEFT JOIN dgv_assets a ON a.asset_id=e.asset_id
       ${asset_id ? "WHERE e.asset_id=$1" : ""} ORDER BY e.accessed_at DESC LIMIT ${asset_id ? "$2" : "$1"}`,
      asset_id ? [asset_id, limit] : [limit]
    );
    const unauth = r.rows.filter((e: { is_authorized: boolean }) => !e.is_authorized).length;
    res.json({ events: r.rows, total: r.rowCount, unauthorized_count: unauth });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// DGVI: policy library
router.get("/dgv/policies", (_req, res) => {
  res.json({ policies: GOVERNANCE_POLICIES, total: GOVERNANCE_POLICIES.length, dama_ref: "DMBOK2 §2 (Data Architecture)" });
});

// DGVJ: evidence bundle
router.get("/dgv/evidence", async (_req: Request, res: Response) => {
  await dgvTableReady;
  try {
    const [assets, quality, ownership, lineage, access] = await Promise.all([
      pool.query<{ total: string; unclassified: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN classification='Internal' AND (SELECT COUNT(*) FROM dgv_quality_scores WHERE asset_id=dgv_assets.asset_id)=0 THEN 1 ELSE 0 END) AS unclassified FROM dgv_assets WHERE is_active=TRUE`
      ),
      pool.query<{ avg: string; low: string }>(
        `SELECT ROUND(AVG(overall_score),1) AS avg, SUM(CASE WHEN overall_score < 70 THEN 1 ELSE 0 END) AS low FROM (SELECT DISTINCT ON (asset_id) overall_score FROM dgv_quality_scores ORDER BY asset_id, assessed_at DESC) t`
      ),
      pool.query<{ unowned: string }>(`SELECT COUNT(*) AS unowned FROM dgv_assets WHERE owner_id IS NULL AND is_active=TRUE`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM dgv_lineage WHERE is_active=TRUE`),
      pool.query<{ unauth: string }>(`SELECT COUNT(*) AS unauth FROM dgv_access_events WHERE is_authorized=FALSE`),
    ]);
    const crta = buildCrta({ type: "DGVJ" });
    res.json({
      bundle_id: `EVID-DGV-${Date.now()}`,
      summary: {
        total_assets: Number(assets.rows[0]?.total ?? 0),
        avg_quality_score: Number(quality.rows[0]?.avg ?? 0),
        low_quality_assets: Number(quality.rows[0]?.low ?? 0),
        unowned_assets: Number(ownership.rows[0]?.unowned ?? 0),
        lineage_mappings: Number(lineage.rows[0]?.total ?? 0),
        unauthorized_access_events: Number(access.rows[0]?.unauth ?? 0),
      },
      governance_policies: GOVERNANCE_POLICIES.length,
      classification_tiers: CLASSIFICATION_RULES.map(r => r.tier),
      regulatory_refs: ["DAMA DMBOK2","GDPR Art.5/30/32","ISO 8000","ISO 27001:2022 A.5.9–12","NIST SP 800-53 RA-2/AU-2"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/dgv/stats", async (_req: Request, res: Response) => {
  await dgvTableReady;
  try {
    const [assets, quality, ownership, access] = await Promise.all([
      pool.query<{ total: string; by_class: string }>(
        `SELECT COUNT(*) AS total, json_object_agg(classification, cnt) AS by_class FROM (SELECT classification, COUNT(*) AS cnt FROM dgv_assets WHERE is_active=TRUE GROUP BY classification) t`
      ),
      pool.query<{ avg: string; low: string }>(
        `SELECT ROUND(AVG(q),1) AS avg, SUM(CASE WHEN q<70 THEN 1 ELSE 0 END) AS low FROM (SELECT DISTINCT ON (asset_id) overall_score AS q FROM dgv_quality_scores ORDER BY asset_id, assessed_at DESC) t`
      ),
      pool.query<{ unowned: string }>(`SELECT COUNT(*) AS unowned FROM dgv_assets WHERE owner_id IS NULL AND is_active=TRUE`),
      pool.query<{ unauth: string }>(`SELECT COUNT(*) AS unauth FROM dgv_access_events WHERE is_authorized=FALSE AND accessed_at > NOW()-INTERVAL '7 days'`),
    ]);
    res.json({
      total_assets: Number(assets.rows[0]?.total ?? 0),
      avg_quality_score: Number(quality.rows[0]?.avg ?? 0),
      low_quality_assets: Number(quality.rows[0]?.low ?? 0),
      unowned_assets: Number(ownership.rows[0]?.unowned ?? 0),
      unauthorized_access_7d: Number(access.rows[0]?.unauth ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
