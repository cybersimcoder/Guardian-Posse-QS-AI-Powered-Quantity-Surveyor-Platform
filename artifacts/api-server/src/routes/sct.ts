import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SCT — Supply Chain & Third-Party Risk  (GP-#2935–#2944, GP-NP-200)
 * SCTA Vendor Risk Registry · SCTB Supplier Questionnaire Engine · SCTC Contract Compliance Gate
 * SCTD Vendor Security Scorecard · SCTE Fourth-Party Risk Tracker · SCTF Vendor Incident Chain
 * SCTG Supply Chain Mapping · SCTH Vendor Access Monitor · SCTI Audit Trail · SCTJ Executive Brief
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const sctRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload) + Date.now()).digest("hex");
}

export const sctReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sct_vendors (
      id             SERIAL PRIMARY KEY,
      vendor_id      TEXT NOT NULL UNIQUE DEFAULT 'VND-'||substr(md5(random()::TEXT),1,8),
      name           TEXT NOT NULL,
      category       TEXT NOT NULL,
      tier           INT NOT NULL DEFAULT 2 CHECK (tier BETWEEN 1 AND 4),
      criticality    TEXT NOT NULL DEFAULT 'medium' CHECK (criticality IN ('critical','high','medium','low')),
      risk_score     INT NOT NULL DEFAULT 50 CHECK (risk_score BETWEEN 0 AND 100),
      security_score INT NOT NULL DEFAULT 70 CHECK (security_score BETWEEN 0 AND 100),
      country        TEXT NOT NULL DEFAULT 'US',
      data_shared    JSONB DEFAULT '[]',
      soc2_certified BOOLEAN NOT NULL DEFAULT FALSE,
      iso27001       BOOLEAN NOT NULL DEFAULT FALSE,
      fedramp        BOOLEAN NOT NULL DEFAULT FALSE,
      contract_end   DATE,
      status         TEXT NOT NULL DEFAULT 'active',
      crta_tag       TEXT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS sct_vendor_tier ON sct_vendors(tier)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS sct_vendor_crit ON sct_vendors(criticality)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sct_questionnaires (
      id             SERIAL PRIMARY KEY,
      questionnaire_id TEXT NOT NULL UNIQUE DEFAULT 'QST-'||substr(md5(random()::TEXT),1,8),
      vendor_id      TEXT NOT NULL,
      template       TEXT NOT NULL DEFAULT 'standard',
      sent_at        TIMESTAMPTZ,
      due_date       DATE,
      completed_at   TIMESTAMPTZ,
      completion_pct INT NOT NULL DEFAULT 0,
      score          INT,
      findings       JSONB DEFAULT '[]',
      status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','in_progress','complete','overdue')),
      crta_tag       TEXT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sct_vendor_incidents (
      id             SERIAL PRIMARY KEY,
      incident_id    TEXT NOT NULL UNIQUE DEFAULT 'VINC-'||substr(md5(random()::TEXT),1,8),
      vendor_id      TEXT NOT NULL,
      title          TEXT NOT NULL,
      severity       TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('critical','high','medium','low')),
      category       TEXT NOT NULL DEFAULT 'breach',
      detected_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at    TIMESTAMPTZ,
      impact         TEXT,
      remediation    TEXT,
      status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','resolved','closed')),
      crta_tag       TEXT NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sct_fourth_party_risks (
      id             SERIAL PRIMARY KEY,
      vendor_id      TEXT NOT NULL,
      subcontractor  TEXT NOT NULL,
      service        TEXT NOT NULL,
      risk_level     TEXT NOT NULL DEFAULT 'medium',
      identified_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      mitigation     TEXT,
      crta_tag       TEXT NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sct_vendor_access (
      id             SERIAL PRIMARY KEY,
      vendor_id      TEXT NOT NULL,
      system         TEXT NOT NULL,
      access_type    TEXT NOT NULL DEFAULT 'read',
      granted_by     TEXT NOT NULL,
      granted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at     TIMESTAMPTZ,
      justification  TEXT,
      status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','revoked')),
      crta_tag       TEXT NOT NULL
    )
  `);

  // Seed vendors
  const vendors = [
    { name: "CloudEdge Inc.", cat: "cloud_infrastructure", tier: 1, crit: "critical", risk: 25, sec: 88, soc2: true, iso: true },
    { name: "DataVault Systems", cat: "data_analytics", tier: 1, crit: "critical", risk: 35, sec: 82, soc2: true, iso: false },
    { name: "Nexus Networks", cat: "network_services", tier: 2, crit: "high", risk: 42, sec: 75, soc2: true, iso: false },
    { name: "SecureForm Ltd.", cat: "saas_productivity", tier: 2, crit: "medium", risk: 30, sec: 80, soc2: false, iso: false },
    { name: "PhysGuard LLC", cat: "physical_security", tier: 3, crit: "medium", risk: 55, sec: 65, soc2: false, iso: false },
    { name: "RegTech Partners", cat: "compliance_tooling", tier: 2, crit: "high", risk: 20, sec: 90, soc2: true, iso: true },
  ];
  for (const v of vendors) {
    await pool.query(
      `INSERT INTO sct_vendors (name, category, tier, criticality, risk_score, security_score, soc2_certified, iso27001, crta_tag)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
      [v.name, v.cat, v.tier, v.crit, v.risk, v.sec, v.soc2, v.iso, crta({ vendor: v.name })]
    );
  }
})();

// SCTA — Vendor Registry
sctRouter.get("/sct/vendors", async (req, res) => {
  await sctReady;
  const { tier, criticality, status } = req.query as Record<string, string>;
  const where: string[] = [];
  const params: unknown[] = [];
  if (tier)        { where.push(`tier=$${params.length + 1}`); params.push(Number(tier)); }
  if (criticality) { where.push(`criticality=$${params.length + 1}`); params.push(criticality); }
  if (status)      { where.push(`status=$${params.length + 1}`); params.push(status); }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const r = await pool.query(`SELECT * FROM sct_vendors ${clause} ORDER BY tier, risk_score DESC`, params);
  const avg_risk = r.rows.length ? Math.round(r.rows.reduce((s: number, v: any) => s + v.risk_score, 0) / r.rows.length) : 0;
  res.json({ vendors: r.rows, total: r.rows.length, avg_risk_score: avg_risk, crta_tag: crta({ count: r.rowCount }) });
});

sctRouter.post("/sct/vendors", async (req, res) => {
  await sctReady;
  const { name, category, tier, criticality, risk_score, security_score, country, data_shared, soc2_certified, iso27001, fedramp, contract_end } = req.body;
  if (!name || !category) return res.status(400).json({ error: "name, category required" });
  const tag = crta({ vendor: name, category, tier });
  const r = await pool.query(
    `INSERT INTO sct_vendors (name, category, tier, criticality, risk_score, security_score, country, data_shared, soc2_certified, iso27001, fedramp, contract_end, crta_tag)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [name, category, tier ?? 2, criticality ?? "medium", risk_score ?? 50, security_score ?? 70,
     country ?? "US", JSON.stringify(data_shared ?? []), soc2_certified ?? false, iso27001 ?? false, fedramp ?? false, contract_end ?? null, tag]
  );
  res.json({ vendor: r.rows[0], crta_tag: tag });
});

// SCTB — Questionnaires
sctRouter.get("/sct/questionnaires", async (req, res) => {
  await sctReady;
  const { vendor_id } = req.query as Record<string, string>;
  const clause = vendor_id ? `WHERE vendor_id=$1` : "";
  const params = vendor_id ? [vendor_id] : [];
  const r = await pool.query(`SELECT * FROM sct_questionnaires ${clause} ORDER BY created_at DESC LIMIT 50`, params);
  res.json({ questionnaires: r.rows, crta_tag: crta({ count: r.rowCount }) });
});

sctRouter.post("/sct/questionnaires", async (req, res) => {
  await sctReady;
  const { vendor_id, template, due_date } = req.body;
  if (!vendor_id) return res.status(400).json({ error: "vendor_id required" });
  const tag = crta({ vendor_id, template, due_date });
  const r = await pool.query(
    `INSERT INTO sct_questionnaires (vendor_id, template, sent_at, due_date, status, crta_tag)
     VALUES ($1,$2,NOW(),$3,'sent',$4) RETURNING *`,
    [vendor_id, template ?? "standard", due_date ?? null, tag]
  );
  res.json({ questionnaire: r.rows[0], crta_tag: tag });
});

// SCTD — Vendor Security Scorecard
sctRouter.get("/sct/scorecard/:vendor_id", async (req, res) => {
  await sctReady;
  const { vendor_id } = req.params;
  const v = await pool.query(`SELECT * FROM sct_vendors WHERE vendor_id=$1`, [vendor_id]);
  if (!v.rows.length) return res.status(404).json({ error: "Vendor not found" });
  const vendor = v.rows[0];
  const incidents = await pool.query(`SELECT COUNT(*) as cnt, severity FROM sct_vendor_incidents WHERE vendor_id=$1 GROUP BY severity`, [vendor_id]);
  const incMap: Record<string, number> = {};
  for (const i of incidents.rows) incMap[i.severity] = Number(i.cnt);
  const deductions = (incMap["critical"] ?? 0) * 20 + (incMap["high"] ?? 0) * 10 + (incMap["medium"] ?? 0) * 5;
  const composite = Math.max(0, vendor.security_score - deductions);
  const tag = crta({ vendor_id, scorecard_composite: composite });
  res.json({
    vendor: vendor.name,
    vendor_id,
    security_score: vendor.security_score,
    risk_score: vendor.risk_score,
    certifications: { soc2: vendor.soc2_certified, iso27001: vendor.iso27001, fedramp: vendor.fedramp },
    incident_impact: incMap,
    composite_score: composite,
    rating: composite >= 80 ? "Approved" : composite >= 60 ? "Conditional" : "High Risk",
    crta_tag: tag,
  });
});

// SCTE — Fourth-Party Risks
sctRouter.get("/sct/fourth-party", async (_req, res) => {
  await sctReady;
  const r = await pool.query(`SELECT * FROM sct_fourth_party_risks ORDER BY identified_at DESC`);
  res.json({ risks: r.rows, crta_tag: crta({ count: r.rowCount }) });
});

sctRouter.post("/sct/fourth-party", async (req, res) => {
  await sctReady;
  const { vendor_id, subcontractor, service, risk_level, mitigation } = req.body;
  if (!vendor_id || !subcontractor || !service) return res.status(400).json({ error: "vendor_id, subcontractor, service required" });
  const tag = crta({ vendor_id, subcontractor, service });
  const r = await pool.query(
    `INSERT INTO sct_fourth_party_risks (vendor_id, subcontractor, service, risk_level, mitigation, crta_tag)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [vendor_id, subcontractor, service, risk_level ?? "medium", mitigation ?? null, tag]
  );
  res.json({ risk: r.rows[0], crta_tag: tag });
});

// SCTF — Vendor Incidents
sctRouter.get("/sct/incidents", async (req, res) => {
  await sctReady;
  const { vendor_id, severity } = req.query as Record<string, string>;
  const where: string[] = [];
  const params: unknown[] = [];
  if (vendor_id) { where.push(`vendor_id=$${params.length + 1}`); params.push(vendor_id); }
  if (severity)  { where.push(`severity=$${params.length + 1}`); params.push(severity); }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const r = await pool.query(`SELECT * FROM sct_vendor_incidents ${clause} ORDER BY detected_at DESC LIMIT 50`, params);
  res.json({ incidents: r.rows, crta_tag: crta({ count: r.rowCount }) });
});

sctRouter.post("/sct/incidents", async (req, res) => {
  await sctReady;
  const { vendor_id, title, severity, category, impact } = req.body;
  if (!vendor_id || !title) return res.status(400).json({ error: "vendor_id, title required" });
  const tag = crta({ vendor_id, title, severity });
  const r = await pool.query(
    `INSERT INTO sct_vendor_incidents (vendor_id, title, severity, category, impact, crta_tag)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [vendor_id, title, severity ?? "medium", category ?? "breach", impact ?? null, tag]
  );
  res.json({ incident: r.rows[0], crta_tag: tag });
});

// SCTH — Vendor Access Monitor
sctRouter.get("/sct/access", async (req, res) => {
  await sctReady;
  const { vendor_id } = req.query as Record<string, string>;
  const clause = vendor_id ? `WHERE vendor_id=$1` : "";
  const params = vendor_id ? [vendor_id] : [];
  const r = await pool.query(`SELECT * FROM sct_vendor_access ${clause} ORDER BY granted_at DESC`, params);
  const expired = r.rows.filter((a: any) => a.status === "active" && a.expires_at && new Date(a.expires_at) < new Date());
  res.json({ access_grants: r.rows, expired_count: expired.length, crta_tag: crta({ count: r.rowCount }) });
});

sctRouter.post("/sct/access", async (req, res) => {
  await sctReady;
  const { vendor_id, system, access_type, granted_by, expires_at, justification } = req.body;
  if (!vendor_id || !system || !granted_by) return res.status(400).json({ error: "vendor_id, system, granted_by required" });
  const tag = crta({ vendor_id, system, access_type, granted_by });
  const r = await pool.query(
    `INSERT INTO sct_vendor_access (vendor_id, system, access_type, granted_by, expires_at, justification, crta_tag)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [vendor_id, system, access_type ?? "read", granted_by, expires_at ?? null, justification ?? null, tag]
  );
  res.json({ access: r.rows[0], crta_tag: tag });
});

// SCTJ — Executive Brief
sctRouter.get("/sct/exec-brief", async (_req, res) => {
  await sctReady;
  const [vendors, incidents, access, fourth] = await Promise.all([
    pool.query(`SELECT criticality, COUNT(*) as cnt, AVG(risk_score) as avg_risk FROM sct_vendors GROUP BY criticality`),
    pool.query(`SELECT severity, COUNT(*) as cnt FROM sct_vendor_incidents WHERE status IN ('open','investigating') GROUP BY severity`),
    pool.query(`SELECT COUNT(*) as cnt FROM sct_vendor_access WHERE status='active' AND (expires_at IS NULL OR expires_at > NOW())`),
    pool.query(`SELECT COUNT(*) as cnt FROM sct_fourth_party_risks WHERE risk_level IN ('high','critical')`),
  ]);
  const vendorMap = Object.fromEntries(vendors.rows.map((r: any) => [r.criticality, { count: Number(r.cnt), avg_risk: Math.round(Number(r.avg_risk)) }]));
  const incMap = Object.fromEntries(incidents.rows.map((r: any) => [r.severity, Number(r.cnt)]));
  const tag = crta({ brief: "sct-exec", ts: new Date().toISOString() });
  res.json({
    brief: {
      vendor_distribution: vendorMap,
      open_incidents: incMap,
      active_access_grants: Number(access.rows[0]?.cnt ?? 0),
      high_risk_fourth_party: Number(fourth.rows[0]?.cnt ?? 0),
      posture: (incMap["critical"] ?? 0) > 0 ? "Elevated" : (incMap["high"] ?? 0) > 2 ? "Moderate" : "Controlled",
      recommendations: [
        "Conduct immediate review of all Tier 1 vendor security postures",
        "Revoke or renew all access grants expiring within 30 days",
        "Request updated SOC 2 reports from critical vendors without current certification",
      ],
      crta_tag: tag,
    },
  });
});
