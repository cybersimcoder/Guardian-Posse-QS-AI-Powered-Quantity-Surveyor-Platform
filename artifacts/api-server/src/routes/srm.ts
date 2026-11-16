import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-SRM — Security Risk Metrics  (GP-#2825–#2834, GP-NP-189)
 * SRMA KRI Engine · SRMB MTTD/MTTR · SRMC Risk Velocity · SRMD Heatmap
 * SRME Board Scorecard · SRMF Benchmark · SRMG Compliance-Risk Bridge
 * SRMH Risk Appetite · SRMI Op-Risk Registry · SRMJ Predictive Scorer
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const srmRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256")
    .update(JSON.stringify(payload) + Date.now())
    .digest("hex");
}

export const srmReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS srm_kris (
      id          SERIAL PRIMARY KEY,
      kri_code    TEXT NOT NULL UNIQUE,
      name        TEXT NOT NULL,
      category    TEXT NOT NULL,
      value       NUMERIC(10,4) NOT NULL,
      threshold_g NUMERIC(10,4) NOT NULL,
      threshold_a NUMERIC(10,4) NOT NULL,
      threshold_r NUMERIC(10,4) NOT NULL,
      unit        TEXT NOT NULL DEFAULT '%',
      status      TEXT NOT NULL DEFAULT 'GREEN',
      crta_tag    TEXT NOT NULL,
      measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS srm_kri_cat ON srm_kris(category)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS srm_kri_sts ON srm_kris(status)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS srm_mttd (
      id            SERIAL PRIMARY KEY,
      incident_type TEXT NOT NULL,
      mttd_hours    NUMERIC(8,2) NOT NULL,
      mttr_hours    NUMERIC(8,2) NOT NULL,
      sample_count  INT NOT NULL DEFAULT 1,
      period_start  TIMESTAMPTZ NOT NULL,
      period_end    TIMESTAMPTZ NOT NULL,
      crta_tag      TEXT NOT NULL,
      recorded_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS srm_mttd_type ON srm_mttd(incident_type)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS srm_velocity (
      id          SERIAL PRIMARY KEY,
      kri_code    TEXT NOT NULL REFERENCES srm_kris(kri_code),
      prev_value  NUMERIC(10,4) NOT NULL,
      curr_value  NUMERIC(10,4) NOT NULL,
      delta       NUMERIC(10,4) NOT NULL,
      velocity    NUMERIC(10,4) NOT NULL,
      trend       TEXT NOT NULL DEFAULT 'stable',
      crta_tag    TEXT NOT NULL,
      snapped_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS srm_vel_kri ON srm_velocity(kri_code)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS srm_benchmarks (
      id           SERIAL PRIMARY KEY,
      kri_code     TEXT NOT NULL,
      peer_group   TEXT NOT NULL,
      peer_p25     NUMERIC(10,4),
      peer_median  NUMERIC(10,4),
      peer_p75     NUMERIC(10,4),
      org_value    NUMERIC(10,4),
      percentile   NUMERIC(5,2),
      crta_tag     TEXT NOT NULL,
      sourced_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS srm_bench_kri ON srm_benchmarks(kri_code)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS srm_appetite (
      id           SERIAL PRIMARY KEY,
      category     TEXT NOT NULL UNIQUE,
      tolerance    TEXT NOT NULL,
      min_score    NUMERIC(5,2) NOT NULL DEFAULT 0,
      max_score    NUMERIC(5,2) NOT NULL DEFAULT 100,
      rationale    TEXT,
      approved_by  TEXT,
      crta_tag     TEXT NOT NULL,
      approved_at  TIMESTAMPTZ
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS srm_op_events (
      id           SERIAL PRIMARY KEY,
      event_type   TEXT NOT NULL,
      title        TEXT NOT NULL,
      description  TEXT NOT NULL,
      likelihood   INT NOT NULL CHECK (likelihood BETWEEN 1 AND 5),
      impact       INT NOT NULL CHECK (impact BETWEEN 1 AND 5),
      root_cause   TEXT,
      status       TEXT NOT NULL DEFAULT 'open',
      crta_tag     TEXT NOT NULL,
      occurred_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS srm_op_evt_type ON srm_op_events(event_type)`);

  // Seed KRIs
  await pool.query(`
    INSERT INTO srm_kris (kri_code,name,category,value,threshold_g,threshold_a,threshold_r,unit,status,crta_tag)
    SELECT s.kc,s.nm,s.cat,s.val::NUMERIC,s.tg::NUMERIC,s.ta::NUMERIC,s.tr::NUMERIC,s.un,
      CASE WHEN s.val::NUMERIC <= s.tg::NUMERIC THEN 'GREEN'
           WHEN s.val::NUMERIC <= s.ta::NUMERIC THEN 'AMBER'
           ELSE 'RED' END,
      md5(s.kc||'srm')
    FROM (VALUES
      ('KRI-001','Patch Compliance Rate','vulnerability','87','95','85','75','%'),
      ('KRI-002','MFA Adoption Rate','identity','92','90','80','70','%'),
      ('KRI-003','Mean Time to Patch Critical','vulnerability','9','7','14','21','days'),
      ('KRI-004','Phishing Click Rate','human-threat','4.2','2','5','10','%'),
      ('KRI-005','Privileged Account Count','access','48','40','60','80','count'),
      ('KRI-006','Unencrypted Data Stores','data','3','0','5','10','count'),
      ('KRI-007','Failed Auth Attempts (24h)','identity','234','200','500','1000','count'),
      ('KRI-008','Security Training Completion','human-threat','88','95','85','75','%'),
      ('KRI-009','Vulnerability Backlog Age','vulnerability','18','14','30','60','days'),
      ('KRI-010','Incident Response Drill Frequency','operational','2','4','2','1','per_quarter')
    ) AS s(kc,nm,cat,val,tg,ta,tr,un)
    WHERE NOT EXISTS (SELECT 1 FROM srm_kris LIMIT 1)
    ON CONFLICT (kri_code) DO NOTHING
  `);

  // Seed MTTD/MTTR
  await pool.query(`
    INSERT INTO srm_mttd (incident_type,mttd_hours,mttr_hours,sample_count,period_start,period_end,crta_tag)
    SELECT s.itype,s.mttd::NUMERIC,s.mttr::NUMERIC,s.cnt::INT,
      NOW()-INTERVAL '90 days',NOW(),md5(s.itype||'mttd')
    FROM (VALUES
      ('malware',4.2,18.5,12),
      ('phishing',1.8,3.2,28),
      ('data_leak',6.0,48.0,4),
      ('ddos',0.5,2.1,7),
      ('privilege_escalation',8.5,24.0,3)
    ) AS s(itype,mttd,mttr,cnt)
    WHERE NOT EXISTS (SELECT 1 FROM srm_mttd LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  // Seed appetite
  await pool.query(`
    INSERT INTO srm_appetite (category,tolerance,min_score,max_score,rationale,approved_by,crta_tag,approved_at)
    SELECT s.cat,s.tol,s.mn::NUMERIC,s.mx::NUMERIC,s.rat,s.appr,md5(s.cat||'appetite'),NOW()-INTERVAL '30 days'
    FROM (VALUES
      ('vulnerability','low',0,25,'Zero-tolerance for critical CVEs unpatched >15 days','CISO'),
      ('identity','low',0,30,'MFA mandatory; standing privileges strictly limited','CISO'),
      ('data','medium',0,40,'PII exposure triggers immediate escalation','Privacy Officer'),
      ('human-threat','medium',0,45,'Phishing simulation required quarterly','Security Awareness Lead'),
      ('operational','medium',0,50,'BCP/DR exercise required semi-annually','COO')
    ) AS s(cat,tol,mn,mx,rat,appr)
    WHERE NOT EXISTS (SELECT 1 FROM srm_appetite LIMIT 1)
    ON CONFLICT (category) DO NOTHING
  `);

  // Seed op events
  await pool.query(`
    INSERT INTO srm_op_events (event_type,title,description,likelihood,impact,root_cause,status,crta_tag)
    SELECT s.etype,s.ttl,s.dsc,s.lk::INT,s.imp::INT,s.rc,s.sts,md5(s.ttl||'srm-op')
    FROM (VALUES
      ('process_failure','VPN patch window missed','Quarterly VPN patch skipped due to change freeze',3,4,'Change management conflict','remediated'),
      ('human_error','Admin account left active post-offboarding','Former contractor retained AD account for 18 days',2,5,'Offboarding checklist gap','closed'),
      ('technology_failure','SIEM log ingestion gap','4-hour log gap due to collector OOM restart',2,3,'Memory misconfiguration','remediated')
    ) AS s(etype,ttl,dsc,lk,imp,rc,sts)
    WHERE NOT EXISTS (SELECT 1 FROM srm_op_events LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  console.log("[SRM] tables ready");
})().catch(e => console.error("[SRM] bootstrap error:", e));

// GET /srm/kris
srmRouter.get("/srm/kris", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM srm_kris ORDER BY status DESC, kri_code`);
    res.json({ kris: r.rows, count: r.rowCount });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/kris/:code
srmRouter.get("/srm/kris/:code", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM srm_kris WHERE kri_code=$1`, [req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "KRI not found" });
    const vel = await pool.query(`SELECT * FROM srm_velocity WHERE kri_code=$1 ORDER BY snapped_at DESC LIMIT 10`, [req.params.code]);
    const bench = await pool.query(`SELECT * FROM srm_benchmarks WHERE kri_code=$1 ORDER BY sourced_at DESC LIMIT 5`, [req.params.code]);
    res.json({ kri: r.rows[0], velocity: vel.rows, benchmarks: bench.rows });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /srm/kris/:code/measure — update KRI value
srmRouter.post("/srm/kris/:code/measure", async (req, res) => {
  const { value } = req.body;
  if (value === undefined) return res.status(400).json({ error: "value required" });
  try {
    const prev = await pool.query(`SELECT * FROM srm_kris WHERE kri_code=$1`, [req.params.code]);
    if (!prev.rowCount) return res.status(404).json({ error: "KRI not found" });
    const kri = prev.rows[0];
    const prevVal = Number(kri.value);
    const currVal = Number(value);
    const delta = currVal - prevVal;
    const velocity = prevVal !== 0 ? (delta / prevVal) * 100 : 0;
    const trend = delta > 0 ? "worsening" : delta < 0 ? "improving" : "stable";
    const status = currVal <= Number(kri.threshold_g) ? "GREEN"
      : currVal <= Number(kri.threshold_a) ? "AMBER" : "RED";
    const tag = crta({ code: req.params.code, value });
    await pool.query(`UPDATE srm_kris SET value=$1, status=$2, crta_tag=$3, measured_at=NOW() WHERE kri_code=$4`,
      [currVal, status, tag, req.params.code]);
    await pool.query(`INSERT INTO srm_velocity (kri_code,prev_value,curr_value,delta,velocity,trend,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [req.params.code, prevVal, currVal, delta, velocity, trend, tag]);
    res.json({ kri_code: req.params.code, prev: prevVal, curr: currVal, delta, velocity, trend, status, crta_tag: tag });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/mttd
srmRouter.get("/srm/mttd", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM srm_mttd ORDER BY incident_type`);
    res.json({ metrics: r.rows });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/heatmap
srmRouter.get("/srm/heatmap", async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT likelihood, impact, COUNT(*) AS events,
             array_agg(title) AS event_titles
      FROM srm_op_events GROUP BY likelihood, impact ORDER BY impact DESC, likelihood DESC
    `);
    const tag = crta({ heatmap: true });
    res.json({ cells: r.rows, crta_tag: tag });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/scorecard — board-ready summary
srmRouter.get("/srm/scorecard", async (req, res) => {
  try {
    const kris = await pool.query(`SELECT status, COUNT(*) AS cnt FROM srm_kris GROUP BY status`);
    const mttd = await pool.query(`SELECT AVG(mttd_hours) AS avg_mttd, AVG(mttr_hours) AS avg_mttr FROM srm_mttd`);
    const appetite = await pool.query(`SELECT * FROM srm_appetite ORDER BY category`);
    const openEvents = await pool.query(`SELECT COUNT(*) AS cnt FROM srm_op_events WHERE status='open'`);
    const tag = crta({ scorecard: true });
    res.json({
      kri_summary: kris.rows,
      avg_mttd_hours: mttd.rows[0]?.avg_mttd,
      avg_mttr_hours: mttd.rows[0]?.avg_mttr,
      appetite_bands: appetite.rows,
      open_op_events: openEvents.rows[0]?.cnt,
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/benchmarks
srmRouter.get("/srm/benchmarks", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM srm_benchmarks ORDER BY sourced_at DESC`);
    res.json({ benchmarks: r.rows });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /srm/benchmarks — add benchmark data
srmRouter.post("/srm/benchmarks", async (req, res) => {
  const { kri_code, peer_group, peer_p25, peer_median, peer_p75, org_value } = req.body;
  if (!kri_code || !peer_group || !peer_median) return res.status(400).json({ error: "kri_code, peer_group, peer_median required" });
  const percentile = org_value && peer_p25 && peer_p75
    ? Math.round(((org_value - peer_p25) / (peer_p75 - peer_p25)) * 50 + 25)
    : null;
  const tag = crta({ kri_code, peer_group, org_value });
  try {
    const r = await pool.query(`
      INSERT INTO srm_benchmarks (kri_code,peer_group,peer_p25,peer_median,peer_p75,org_value,percentile,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [kri_code, peer_group, peer_p25, peer_median, peer_p75, org_value, percentile, tag]);
    res.status(201).json({ benchmark: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/appetite
srmRouter.get("/srm/appetite", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM srm_appetite ORDER BY category`);
    res.json({ appetite: r.rows });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/op-events
srmRouter.get("/srm/op-events", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM srm_op_events ORDER BY occurred_at DESC`);
    res.json({ events: r.rows });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /srm/op-events
srmRouter.post("/srm/op-events", async (req, res) => {
  const { event_type, title, description, likelihood, impact, root_cause } = req.body;
  if (!event_type || !title || !likelihood || !impact) return res.status(400).json({ error: "event_type, title, likelihood, impact required" });
  const tag = crta({ event_type, title });
  try {
    const r = await pool.query(`
      INSERT INTO srm_op_events (event_type,title,description,likelihood,impact,root_cause,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *
    `, [event_type, title, description, likelihood, impact, root_cause, tag]);
    res.status(201).json({ event: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /srm/predictive — SRMJ weighted forecast
srmRouter.get("/srm/predictive", async (req, res) => {
  try {
    const kris = await pool.query(`SELECT kri_code, name, category, value, status FROM srm_kris ORDER BY kri_code`);
    const vel = await pool.query(`
      SELECT DISTINCT ON (kri_code) kri_code, velocity, trend, snapped_at
      FROM srm_velocity ORDER BY kri_code, snapped_at DESC
    `);
    const velMap: Record<string, any> = {};
    for (const v of vel.rows) velMap[v.kri_code] = v;
    const forecasts = kris.rows.map(k => {
      const v = velMap[k.kri_code];
      const velocityWeight = v ? Number(v.velocity) : 0;
      const riskScore = k.status === "RED" ? 80 : k.status === "AMBER" ? 50 : 20;
      const forecast30d = Math.min(100, Math.max(0, riskScore + velocityWeight * 0.3));
      return { kri_code: k.kri_code, name: k.name, current_status: k.status, risk_score: riskScore, forecast_30d: Math.round(forecast30d), trend: v?.trend ?? "stable" };
    });
    const tag = crta({ predictive: true });
    res.json({ forecasts, generated_at: new Date(), crta_tag: tag });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
