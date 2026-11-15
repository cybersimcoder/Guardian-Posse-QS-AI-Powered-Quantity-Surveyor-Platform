import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-AVM — Asset & Vulnerability Manager  GP-#2555–#2564 · GP-NP-162
 * ─────────────────────────────────────────────────────────────────────────────
 * Unified CMDB-style asset register with full vulnerability lifecycle: asset
 * discovery and classification, vulnerability-to-asset mapping, patch SLA
 * tracking (CISA KEV integration), risk-weighted remediation queue, asset risk
 * score engine, software bill of materials (SBOM) asset linker, asset owner
 * accountability chain, patch compliance reporter, executive asset risk brief,
 * CRTA-sealed asset+vuln evidence bundle.
 *
 * Inventions:
 *   AVMA (GP-#2555) Asset Register (CMDB)           — catalog assets with risk classification
 *   AVMB (GP-#2556) Vulnerability-to-Asset Mapper   — link CVEs to affected assets
 *   AVMC (GP-#2557) Patch SLA Tracker               — CISA KEV 15-day + severity SLAs
 *   AVMD (GP-#2558) Risk-Weighted Remediation Queue — prioritized vuln queue (CVSS×asset)
 *   AVME (GP-#2559) Asset Risk Score Engine         — 0–100 score per asset
 *   AVMF (GP-#2560) SBOM Asset Linker               — map SBOM components to assets
 *   AVMG (GP-#2561) Asset Owner Accountability Chain — owner+deputy + CRTA evidence
 *   AVMH (GP-#2562) Patch Compliance Reporter       — % patched within SLA per asset class
 *   AVMI (GP-#2563) Executive Asset Risk Brief      — CRTA-sealed board-ready asset brief
 *   AVMJ (GP-#2564) Asset+Vuln Evidence Bundle      — CRTA-sealed full asset audit pack
 *   AVMQ-CR         CRTA-sealed asset+vuln receipt
 *
 * Regulatory: NIST SP 800-53 CM-8/RA-3/RA-5/SI-2, CMMC L2 CM.2.061/RA.3.077/RA.3.078,
 *   CISA KEV catalog (15-day SLA), PCI DSS 6.3/11.3, NIST SP 800-40r3 (patch mgmt),
 *   CIS Controls 1 (Inventory) + 2 (Software) + 7 (Vuln Mgmt).
 *
 * Patent: GP-NP-162 (preparing). TOTAL_INVENTIONS = 1,269+ (adding 10).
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
  return `AVM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── Patch SLA targets (days) by severity ─────────────────────────────────────
const PATCH_SLA: Record<string, number> = {
  critical: 15,   // CISA KEV
  high:     30,
  medium:   90,
  low:      180,
};

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const avmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS avm_assets (
        id              SERIAL PRIMARY KEY,
        asset_id        TEXT NOT NULL UNIQUE,
        name            TEXT NOT NULL,
        asset_type      TEXT NOT NULL DEFAULT 'server',  -- server|workstation|network|cloud|iot|mobile|application|database|container
        os              TEXT,
        ip_address      TEXT,
        hostname        TEXT,
        environment     TEXT NOT NULL DEFAULT 'prod',   -- prod|staging|dev|test|dmz
        criticality     TEXT NOT NULL DEFAULT 'medium', -- low|medium|high|critical
        owner           TEXT,
        deputy_owner    TEXT,
        location        TEXT,
        tags            TEXT[] DEFAULT '{}',
        is_active       BOOLEAN NOT NULL DEFAULT TRUE,
        risk_score      INTEGER NOT NULL DEFAULT 0,
        patch_compliance_pct INTEGER NOT NULL DEFAULT 100,
        last_scanned    TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS avm_vulns (
        id              SERIAL PRIMARY KEY,
        vuln_id         TEXT NOT NULL UNIQUE,
        asset_id        TEXT NOT NULL,
        cve_id          TEXT NOT NULL,
        cvss_score      NUMERIC(4,1) NOT NULL DEFAULT 0,
        severity        TEXT NOT NULL DEFAULT 'medium', -- low|medium|high|critical
        is_kev          BOOLEAN NOT NULL DEFAULT FALSE,  -- CISA Known Exploited Vuln
        title           TEXT,
        description     TEXT,
        affected_component TEXT,
        status          TEXT NOT NULL DEFAULT 'open',   -- open|in_remediation|patched|accepted|false_positive
        patch_sla_days  INTEGER,
        discovered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        sla_due_at      TIMESTAMPTZ,
        patched_at      TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS avm_sbom_links (
        id              SERIAL PRIMARY KEY,
        link_id         TEXT NOT NULL UNIQUE,
        asset_id        TEXT NOT NULL,
        component_name  TEXT NOT NULL,
        version         TEXT,
        purl            TEXT,
        license         TEXT,
        has_known_vuln  BOOLEAN NOT NULL DEFAULT FALSE,
        cve_refs        TEXT[] DEFAULT '{}',
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS avm_assets_criticality_idx ON avm_assets (criticality);
      CREATE INDEX IF NOT EXISTS avm_assets_env_idx         ON avm_assets (environment);
      CREATE INDEX IF NOT EXISTS avm_assets_owner_idx       ON avm_assets (owner);
      CREATE INDEX IF NOT EXISTS avm_vulns_asset_idx        ON avm_vulns (asset_id);
      CREATE INDEX IF NOT EXISTS avm_vulns_severity_idx     ON avm_vulns (severity);
      CREATE INDEX IF NOT EXISTS avm_vulns_status_idx       ON avm_vulns (status);
      CREATE INDEX IF NOT EXISTS avm_vulns_kev_idx          ON avm_vulns (is_kev);
      CREATE INDEX IF NOT EXISTS avm_sbom_asset_idx         ON avm_sbom_links (asset_id);
    `);
    console.log("[AVM] tables ready");
  } catch (err) {
    console.error("[AVM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/avm/spec", (_req, res) => {
  res.json({
    family: "FAM-AVM", name: "Asset & Vulnerability Manager", patent: "GP-NP-162 (preparing)",
    inventions: [
      { id: "AVMA", gp: "GP-#2555", name: "Asset Register (CMDB)",          route: "GET/POST /avm/assets" },
      { id: "AVMB", gp: "GP-#2556", name: "Vulnerability-to-Asset Mapper",  route: "GET/POST /avm/vulns" },
      { id: "AVMC", gp: "GP-#2557", name: "Patch SLA Tracker",              route: "GET /avm/sla" },
      { id: "AVMD", gp: "GP-#2558", name: "Risk-Weighted Remediation Queue",route: "GET /avm/remediation-queue" },
      { id: "AVME", gp: "GP-#2559", name: "Asset Risk Score Engine",         route: "POST /avm/assets/:id/score" },
      { id: "AVMF", gp: "GP-#2560", name: "SBOM Asset Linker",              route: "GET/POST /avm/sbom/:assetId" },
      { id: "AVMG", gp: "GP-#2561", name: "Asset Owner Accountability",     route: "PATCH /avm/assets/:id/owner" },
      { id: "AVMH", gp: "GP-#2562", name: "Patch Compliance Reporter",      route: "GET /avm/patch-compliance" },
      { id: "AVMI", gp: "GP-#2563", name: "Executive Asset Risk Brief",     route: "GET /avm/brief" },
      { id: "AVMJ", gp: "GP-#2564", name: "Asset+Vuln Evidence Bundle",     route: "GET /avm/evidence/:assetId" },
    ],
    patch_sla_days: PATCH_SLA,
    regulatory: ["NIST SP 800-53 CM-8/RA-5/SI-2","CMMC RA.3.077/RA.3.078","CISA KEV 15-day","PCI DSS 6.3/11.3","CIS Controls 1+2+7"],
  });
});

// AVMA: asset register
router.post("/avm/assets", async (req: Request, res: Response) => {
  await avmTableReady;
  const {
    name, asset_type = "server", os, ip_address, hostname, environment = "prod",
    criticality = "medium", owner, deputy_owner, location, tags = [],
  } = req.body as {
    name?: string; asset_type?: string; os?: string; ip_address?: string;
    hostname?: string; environment?: string; criticality?: string; owner?: string;
    deputy_owner?: string; location?: string; tags?: string[];
  };
  if (!name) return void res.status(400).json({ error: "name required" });

  const assetId = `AST-${sha256(name + (ip_address ?? "") + (hostname ?? "")).slice(0,10).toUpperCase()}`;
  const crta = buildCrta({ assetId, name, asset_type, criticality });

  try {
    await pool.query(`
      INSERT INTO avm_assets (asset_id, name, asset_type, os, ip_address, hostname, environment, criticality, owner, deputy_owner, location, tags, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      ON CONFLICT (asset_id) DO UPDATE SET name=EXCLUDED.name, os=EXCLUDED.os, updated_at=NOW()`,
      [assetId, name, asset_type, os ?? null, ip_address ?? null, hostname ?? null,
       environment, criticality, owner ?? null, deputy_owner ?? null, location ?? null, tags, crta]
    );
    res.json({ asset_id: assetId, name, asset_type, criticality, environment, receipt_crta: crta });
  } catch { res.status(500).json({ error: "asset creation failed" }); }
});

router.get("/avm/assets", async (req: Request, res: Response) => {
  await avmTableReady;
  const environment  = req.query.environment as string | undefined;
  const criticality  = req.query.criticality as string | undefined;
  const asset_type   = req.query.type as string | undefined;
  const limit        = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where = ["is_active=TRUE"];
    const vals: unknown[] = [];
    if (environment) { vals.push(environment); where.push(`environment=$${vals.length}`); }
    if (criticality) { vals.push(criticality); where.push(`criticality=$${vals.length}`); }
    if (asset_type)  { vals.push(asset_type);  where.push(`asset_type=$${vals.length}`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM avm_assets WHERE ${where.join(" AND ")} ORDER BY criticality DESC, risk_score DESC LIMIT $${vals.length}`, vals
    );
    res.json({ assets: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// AVMB: vuln-to-asset mapping
router.post("/avm/vulns", async (req: Request, res: Response) => {
  await avmTableReady;
  const {
    asset_id, cve_id, cvss_score = 5.0, title, description, affected_component, is_kev = false,
  } = req.body as {
    asset_id?: string; cve_id?: string; cvss_score?: number; title?: string;
    description?: string; affected_component?: string; is_kev?: boolean;
  };
  if (!asset_id || !cve_id) return void res.status(400).json({ error: "asset_id and cve_id required" });

  const severity = cvss_score >= 9 ? "critical" : cvss_score >= 7 ? "high" : cvss_score >= 4 ? "medium" : "low";
  const slaDays  = is_kev ? 15 : PATCH_SLA[severity] ?? 90;
  const slaDate  = new Date(Date.now() + slaDays * 86_400_000).toISOString();
  const vulnId   = `VLN-${sha256(asset_id + cve_id).slice(0,10).toUpperCase()}`;
  const crta     = buildCrta({ vulnId, assetId: asset_id, cveId: cve_id, severity });

  try {
    await pool.query(`
      INSERT INTO avm_vulns (vuln_id, asset_id, cve_id, cvss_score, severity, is_kev, title, description, affected_component, patch_sla_days, sla_due_at, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT (vuln_id) DO UPDATE SET cvss_score=EXCLUDED.cvss_score, status='open'`,
      [vulnId, asset_id, cve_id, cvss_score, severity, is_kev, title ?? null, description ?? null,
       affected_component ?? null, slaDays, slaDate, crta]
    );
    // Recalculate asset risk score
    void recalcAssetRisk(asset_id);
    res.json({ vuln_id: vulnId, asset_id, cve_id, severity, is_kev, sla_days: slaDays, sla_due: slaDate, receipt_crta: crta });
  } catch { res.status(500).json({ error: "vuln mapping failed" }); }
});

async function recalcAssetRisk(assetId: string) {
  try {
    const r = await pool.query<{ cnt: string; avg_cvss: string; kev_cnt: string; overdue: string }>(
      `SELECT COUNT(*) AS cnt, AVG(cvss_score) AS avg_cvss,
         SUM(CASE WHEN is_kev THEN 1 ELSE 0 END) AS kev_cnt,
         SUM(CASE WHEN sla_due_at < NOW() AND status='open' THEN 1 ELSE 0 END) AS overdue
       FROM avm_vulns WHERE asset_id=$1 AND status='open'`, [assetId]
    );
    const s = r.rows[0];
    const score = Math.min(100, Number(s.cnt) * 5 + Number(s.avg_cvss ?? 0) * 5 + Number(s.kev_cnt) * 20 + Number(s.overdue) * 15);
    await pool.query(`UPDATE avm_assets SET risk_score=$1, updated_at=NOW() WHERE asset_id=$2`, [Math.round(score), assetId]);
  } catch { /* non-fatal */ }
}

router.get("/avm/vulns", async (req: Request, res: Response) => {
  await avmTableReady;
  const asset_id = req.query.asset_id as string | undefined;
  const severity = req.query.severity as string | undefined;
  const status   = req.query.status as string | undefined;
  const kev_only = req.query.kev === "true";
  const limit    = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where: string[] = [];
    const vals: unknown[] = [];
    if (asset_id)  { vals.push(asset_id);  where.push(`v.asset_id=$${vals.length}`); }
    if (severity)  { vals.push(severity);  where.push(`v.severity=$${vals.length}`); }
    if (status)    { vals.push(status);    where.push(`v.status=$${vals.length}`); }
    if (kev_only)  { where.push("v.is_kev=TRUE"); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT v.*, a.name AS asset_name, a.criticality AS asset_criticality FROM avm_vulns v
       LEFT JOIN avm_assets a ON a.asset_id=v.asset_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY v.is_kev DESC, v.cvss_score DESC LIMIT $${vals.length}`, vals
    );
    res.json({ vulns: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/avm/vulns/:id", async (req: Request, res: Response) => {
  await avmTableReady;
  const { status } = req.body as { status?: string };
  const valid = ["open","in_remediation","patched","accepted","false_positive"];
  if (!status || !valid.includes(status)) return void res.status(400).json({ error: `status must be: ${valid.join("|")}` });
  try {
    const r = await pool.query<{ asset_id: string }>(
      `UPDATE avm_vulns SET status=$1 ${status === "patched" ? ", patched_at=NOW()" : ""} WHERE vuln_id=$2 RETURNING asset_id`,
      [status, req.params.id]
    );
    if (r.rows.length) void recalcAssetRisk(r.rows[0].asset_id);
    res.json({ ok: true, vuln_id: req.params.id, status });
  } catch { res.status(500).json({ error: "vuln update failed" }); }
});

// AVMC: patch SLA tracker
router.get("/avm/sla", async (_req: Request, res: Response) => {
  await avmTableReady;
  try {
    const r = await pool.query(
      `SELECT v.*, a.name AS asset_name, a.owner AS asset_owner, a.criticality AS asset_criticality,
         (sla_due_at - NOW()) AS time_remaining FROM avm_vulns v
       LEFT JOIN avm_assets a ON a.asset_id=v.asset_id
       WHERE v.status='open' ORDER BY v.is_kev DESC, v.cvss_score DESC LIMIT 30`
    );
    const overdue    = r.rows.filter(v => v.sla_due_at && new Date(v.sla_due_at) < new Date());
    const kev_open   = r.rows.filter(v => v.is_kev);
    const due_7d     = r.rows.filter(v => v.sla_due_at && (new Date(v.sla_due_at).getTime() - Date.now()) < 7 * 86_400_000);
    res.json({
      open_vulns: r.rows, overdue_count: overdue.length,
      kev_open_count: kev_open.length, due_within_7d: due_7d.length,
      sla_targets: PATCH_SLA,
      nist_ref: "SP 800-40r3 Enterprise Patch Management",
      cisa_ref: "CISA KEV Catalog — 15-day remediation requirement",
    });
  } catch { res.status(500).json({ error: "SLA query failed" }); }
});

// AVMD: risk-weighted remediation queue
router.get("/avm/remediation-queue", async (_req: Request, res: Response) => {
  await avmTableReady;
  try {
    const r = await pool.query(
      `SELECT v.vuln_id, v.cve_id, v.cvss_score, v.severity, v.is_kev, v.sla_due_at, v.affected_component,
         a.asset_id, a.name AS asset_name, a.criticality AS asset_criticality, a.environment,
         ROUND(v.cvss_score * CASE a.criticality WHEN 'critical' THEN 2.0 WHEN 'high' THEN 1.5 WHEN 'medium' THEN 1.0 ELSE 0.5 END
           + CASE WHEN v.is_kev THEN 20 ELSE 0 END
           + CASE WHEN v.sla_due_at < NOW() THEN 15 ELSE 0 END, 1) AS priority_score
       FROM avm_vulns v LEFT JOIN avm_assets a ON a.asset_id=v.asset_id
       WHERE v.status='open' ORDER BY priority_score DESC LIMIT 25`
    );
    res.json({ queue: r.rows, algorithm: "CVSS×asset_criticality_weight + KEV_bonus + overdue_penalty", nist_ref: "SP 800-53 RA-3/RA-5" });
  } catch { res.status(500).json({ error: "queue failed" }); }
});

// AVME: asset risk score
router.post("/avm/assets/:id/score", async (req: Request, res: Response) => {
  await avmTableReady;
  await recalcAssetRisk(req.params.id as string);
  try {
    const r = await pool.query<{ risk_score: number; criticality: string; name: string }>(
      `SELECT risk_score, criticality, name FROM avm_assets WHERE asset_id=$1`, [req.params.id]
    );
    if (!r.rows.length) return void res.status(404).json({ error: "asset not found" });
    const score = r.rows[0].risk_score;
    const level = score >= 70 ? "critical" : score >= 40 ? "high" : score >= 20 ? "medium" : "low";
    res.json({ asset_id: req.params.id, name: r.rows[0].name, risk_score: score, risk_level: level, nist_ref: "SP 800-53 RA-3" });
  } catch { res.status(500).json({ error: "score failed" }); }
});

// AVMF: SBOM asset linker
router.post("/avm/sbom/:assetId", async (req: Request, res: Response) => {
  await avmTableReady;
  const { component_name, version, purl, license, cve_refs = [] } = req.body as {
    component_name?: string; version?: string; purl?: string; license?: string; cve_refs?: string[];
  };
  if (!component_name) return void res.status(400).json({ error: "component_name required" });
  const linkId = `SBOM-${sha256(req.params.assetId + component_name + (version ?? "")).slice(0,10).toUpperCase()}`;
  const hasVuln = cve_refs.length > 0;
  try {
    await pool.query(`
      INSERT INTO avm_sbom_links (link_id, asset_id, component_name, version, purl, license, has_known_vuln, cve_refs)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (link_id) DO UPDATE SET has_known_vuln=EXCLUDED.has_known_vuln, cve_refs=EXCLUDED.cve_refs`,
      [linkId, req.params.assetId, component_name, version ?? null, purl ?? null, license ?? null, hasVuln, cve_refs]
    );
    res.json({ link_id: linkId, asset_id: req.params.assetId, component_name, version, has_known_vuln: hasVuln });
  } catch { res.status(500).json({ error: "SBOM link failed" }); }
});

router.get("/avm/sbom/:assetId", async (req: Request, res: Response) => {
  await avmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM avm_sbom_links WHERE asset_id=$1 ORDER BY has_known_vuln DESC, component_name`, [req.params.assetId]);
    const vulnCount = r.rows.filter((c: { has_known_vuln: boolean }) => c.has_known_vuln).length;
    res.json({ asset_id: req.params.assetId, components: r.rows, total: r.rowCount, vulnerable_components: vulnCount });
  } catch { res.status(500).json({ error: "SBOM query failed" }); }
});

// AVMG: asset owner accountability
router.patch("/avm/assets/:id/owner", async (req: Request, res: Response) => {
  await avmTableReady;
  const { owner, deputy_owner } = req.body as { owner?: string; deputy_owner?: string };
  if (!owner) return void res.status(400).json({ error: "owner required" });
  const crta = buildCrta({ assetId: req.params.id, owner, deputy: deputy_owner });
  try {
    await pool.query(`UPDATE avm_assets SET owner=$1, deputy_owner=$2, receipt_crta=$3, updated_at=NOW() WHERE asset_id=$4`,
      [owner, deputy_owner ?? null, crta, req.params.id]);
    res.json({ ok: true, asset_id: req.params.id, owner, deputy_owner, receipt_crta: crta });
  } catch { res.status(500).json({ error: "owner update failed" }); }
});

// AVMH: patch compliance reporter
router.get("/avm/patch-compliance", async (_req: Request, res: Response) => {
  await avmTableReady;
  try {
    const r = await pool.query<{ criticality: string; total: string; patched: string; overdue: string }>(
      `SELECT a.criticality, COUNT(v.vuln_id) AS total,
         SUM(CASE WHEN v.status='patched' THEN 1 ELSE 0 END) AS patched,
         SUM(CASE WHEN v.sla_due_at < NOW() AND v.status='open' THEN 1 ELSE 0 END) AS overdue
       FROM avm_vulns v LEFT JOIN avm_assets a ON a.asset_id=v.asset_id GROUP BY a.criticality`
    );
    const overall = await pool.query<{ total: string; patched: string }>(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status='patched' THEN 1 ELSE 0 END) AS patched FROM avm_vulns`
    );
    const o = overall.rows[0];
    const pct = Number(o?.total ?? 0) > 0 ? Math.round(Number(o?.patched ?? 0) / Number(o?.total ?? 1) * 100) : 100;
    res.json({
      overall_patch_compliance_pct: pct,
      by_criticality: r.rows.map(row => ({
        criticality: row.criticality, total: Number(row.total),
        patched: Number(row.patched), overdue: Number(row.overdue),
        compliance_pct: Number(row.total) > 0 ? Math.round(Number(row.patched) / Number(row.total) * 100) : 100,
      })),
      nist_ref: "SP 800-40r3 — Patch Management",
      cmmc_refs: ["RA.3.077","RA.3.078"],
    });
  } catch { res.status(500).json({ error: "compliance report failed" }); }
});

// AVMI: exec brief
router.get("/avm/brief", async (_req: Request, res: Response) => {
  await avmTableReady;
  try {
    const [assets, vulns, kev, overdue, topRisk] = await Promise.all([
      pool.query<{ total: string; avg_risk: string }>(
        `SELECT COUNT(*) AS total, ROUND(AVG(risk_score),1) AS avg_risk FROM avm_assets WHERE is_active=TRUE`
      ),
      pool.query<{ total: string; open: string; critical: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open,
           SUM(CASE WHEN severity='critical' AND status='open' THEN 1 ELSE 0 END) AS critical FROM avm_vulns`
      ),
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM avm_vulns WHERE is_kev=TRUE AND status='open'`),
      pool.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM avm_vulns WHERE sla_due_at<NOW() AND status='open'`),
      pool.query(
        `SELECT asset_id, name, criticality, risk_score FROM avm_assets WHERE is_active=TRUE ORDER BY risk_score DESC LIMIT 5`
      ),
    ]);
    const crta = buildCrta({ type: "AVMI" });
    res.json({
      total_assets: Number(assets.rows[0]?.total ?? 0),
      avg_risk_score: Number(assets.rows[0]?.avg_risk ?? 0),
      total_vulns: Number(vulns.rows[0]?.total ?? 0),
      open_vulns: Number(vulns.rows[0]?.open ?? 0),
      critical_open_vulns: Number(vulns.rows[0]?.critical ?? 0),
      kev_open: Number(kev.rows[0]?.cnt ?? 0),
      overdue_vulns: Number(overdue.rows[0]?.cnt ?? 0),
      top_risk_assets: topRisk.rows,
      regulatory_refs: ["NIST SP 800-53 CM-8/RA-5/SI-2","CMMC RA.3.077/RA.3.078","CISA KEV 15-day SLA"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// AVMJ: evidence bundle
router.get("/avm/evidence/:assetId", async (req: Request, res: Response) => {
  await avmTableReady;
  try {
    const [asset, vulns, sbom] = await Promise.all([
      pool.query(`SELECT * FROM avm_assets WHERE asset_id=$1`, [req.params.assetId]),
      pool.query(`SELECT * FROM avm_vulns WHERE asset_id=$1 ORDER BY cvss_score DESC`, [req.params.assetId]),
      pool.query(`SELECT * FROM avm_sbom_links WHERE asset_id=$1 ORDER BY has_known_vuln DESC`, [req.params.assetId]),
    ]);
    if (!asset.rows.length) return void res.status(404).json({ error: "asset not found" });
    const crta = buildCrta({ type: "AVMJ", assetId: req.params.assetId });
    res.json({
      bundle_id: `EVID-AVM-${req.params.assetId}`,
      asset: asset.rows[0], vulns: vulns.rows, sbom_components: sbom.rows,
      nist_refs: ["SP 800-53 CM-8 (Asset Inventory)","SP 800-53 RA-5 (Vuln Monitoring)","SP 800-53 SI-2 (Flaw Remediation)"],
      cmmc_practices: ["CM.2.061","RA.3.077","RA.3.078"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/avm/stats", async (_req: Request, res: Response) => {
  await avmTableReady;
  try {
    const [a, v] = await Promise.all([
      pool.query<{ total: string; avg_risk: string }>(
        `SELECT COUNT(*) AS total, ROUND(AVG(risk_score),1) AS avg_risk FROM avm_assets WHERE is_active=TRUE`
      ),
      pool.query<{ open: string; kev: string; overdue: string }>(
        `SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open,
           SUM(CASE WHEN is_kev AND status='open' THEN 1 ELSE 0 END) AS kev,
           SUM(CASE WHEN sla_due_at<NOW() AND status='open' THEN 1 ELSE 0 END) AS overdue
         FROM avm_vulns`
      ),
    ]);
    res.json({
      total_assets: Number(a.rows[0]?.total ?? 0),
      avg_risk_score: Number(a.rows[0]?.avg_risk ?? 0),
      open_vulns: Number(v.rows[0]?.open ?? 0),
      kev_open: Number(v.rows[0]?.kev ?? 0),
      overdue_vulns: Number(v.rows[0]?.overdue ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
