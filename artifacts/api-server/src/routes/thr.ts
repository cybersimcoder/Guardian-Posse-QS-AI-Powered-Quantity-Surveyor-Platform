import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-THR — Threat Hunting Platform  (GP-#2865–#2874, GP-NP-193)
 * THRA Hunt Mission Builder · THRB Hypothesis Framework · THRC IOC Scanner
 * THRD ATT&CK Navigator · THRE Behavioral Baseline · THRF Hunt Findings Log
 * THRG Artifact Vault · THRH Hunt Scorecard · THRI Automated Hunt Trigger
 * THRJ Hunt Report Generator
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const thrRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload) + Date.now()).digest("hex");
}

export const thrReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS thr_missions (
      id            SERIAL PRIMARY KEY,
      mission_id    TEXT NOT NULL UNIQUE DEFAULT 'THR-M-'||substr(md5(random()::TEXT),1,8),
      name          TEXT NOT NULL,
      hypothesis    TEXT NOT NULL,
      hunt_type     TEXT NOT NULL DEFAULT 'structured',
      scope         TEXT NOT NULL,
      mitre_tids    JSONB DEFAULT '[]',
      status        TEXT NOT NULL DEFAULT 'planned',
      analyst       TEXT,
      start_date    TIMESTAMPTZ,
      end_date      TIMESTAMPTZ,
      findings_count INT NOT NULL DEFAULT 0,
      crta_tag      TEXT NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS thr_mission_status ON thr_missions(status)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS thr_findings (
      id            SERIAL PRIMARY KEY,
      mission_id    TEXT NOT NULL REFERENCES thr_missions(mission_id),
      title         TEXT NOT NULL,
      description   TEXT NOT NULL,
      severity      TEXT NOT NULL DEFAULT 'medium',
      ioc_type      TEXT,
      ioc_value     TEXT,
      mitre_tid     TEXT,
      evidence      JSONB DEFAULT '[]',
      disposition   TEXT NOT NULL DEFAULT 'open',
      crta_tag      TEXT NOT NULL,
      found_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS thr_findings_mission ON thr_findings(mission_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS thr_ioc_library (
      id          SERIAL PRIMARY KEY,
      ioc_type    TEXT NOT NULL,
      ioc_value   TEXT NOT NULL,
      threat_actor TEXT,
      confidence  INT NOT NULL DEFAULT 50 CHECK (confidence BETWEEN 0 AND 100),
      ttl_hours   INT NOT NULL DEFAULT 168,
      source      TEXT,
      active      BOOLEAN NOT NULL DEFAULT TRUE,
      crta_tag    TEXT NOT NULL,
      added_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at  TIMESTAMPTZ
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS thr_ioc_type ON thr_ioc_library(ioc_type)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS thr_ioc_active ON thr_ioc_library(active)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS thr_baselines (
      id           SERIAL PRIMARY KEY,
      asset_id     TEXT NOT NULL,
      asset_type   TEXT NOT NULL,
      metric       TEXT NOT NULL,
      baseline_val NUMERIC(12,4) NOT NULL,
      std_dev      NUMERIC(12,4),
      sample_count INT NOT NULL DEFAULT 30,
      deviation_pct NUMERIC(8,2),
      anomalous    BOOLEAN NOT NULL DEFAULT FALSE,
      crta_tag     TEXT NOT NULL,
      measured_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (asset_id, metric)
    )
  `);

  // Seed missions
  await pool.query(`
    INSERT INTO thr_missions (mission_id,name,hypothesis,hunt_type,scope,mitre_tids,status,analyst,crta_tag)
    SELECT s.mid,s.nm,s.hyp,s.htype,s.scope,s.mtids::JSONB,s.sts,s.analyst,md5(s.mid||'thr')
    FROM (VALUES
      ('THR-M-ALPHA','Active Directory Kerberoasting Hunt',
       'Threat actor may be extracting service ticket hashes for offline cracking',
       'structured','Domain Controllers + Service Accounts','["T1558.003"]','active','Jordan Chen'),
      ('THR-M-BETA','Living-off-the-Land Binary Abuse',
       'Attackers may be using trusted system binaries (LOLBins) to evade detection',
       'structured','Endpoints','["T1218","T1059"]','active','Alex Washington'),
      ('THR-M-GAMMA','Dormant Account Reactivation',
       'Compromised credentials for inactive accounts may be in use',
       'hypothesis','AD + Auth Logs','["T1078"]','completed','Sam Mercer')
    ) AS s(mid,nm,hyp,htype,scope,mtids,sts,analyst)
    WHERE NOT EXISTS (SELECT 1 FROM thr_missions LIMIT 1)
    ON CONFLICT (mission_id) DO NOTHING
  `);

  // Seed IOCs
  await pool.query(`
    INSERT INTO thr_ioc_library (ioc_type,ioc_value,threat_actor,confidence,ttl_hours,source,active,crta_tag,expires_at)
    SELECT s.itype,s.ival,s.actor,s.conf::INT,s.ttl::INT,s.src,s.act::BOOLEAN,md5(s.ival||'thr-ioc'),
      NOW()+INTERVAL '1 hour'*s.ttl::INT
    FROM (VALUES
      ('ip','185.220.101.47','APT29','90','168','CISA','true'),
      ('domain','update-service-cdn.net','Lazarus','85','720','ISAC','true'),
      ('hash','a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f601','REvil','95','8760','VirusTotal','true'),
      ('url','http://evil-c2.xyz/beacon','UNC2452','80','336','ThreatConnect','true'),
      ('email','phish@malicious-sender.org','TA453','70','168','PhishTank','true')
    ) AS s(itype,ival,actor,conf,ttl,src,act)
    WHERE NOT EXISTS (SELECT 1 FROM thr_ioc_library LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  // Seed baselines
  await pool.query(`
    INSERT INTO thr_baselines (asset_id,asset_type,metric,baseline_val,std_dev,sample_count,deviation_pct,anomalous,crta_tag)
    SELECT s.aid,s.atype,s.metric,s.bval::NUMERIC,s.sdev::NUMERIC,s.cnt::INT,s.devpct::NUMERIC,s.anom::BOOLEAN,md5(s.aid||s.metric||'thr-base')
    FROM (VALUES
      ('DC-01','domain_controller','auth_requests_per_hour','2400','120','30','0','false'),
      ('DC-01','domain_controller','kerberos_tickets_per_hour','180','15','30','450','true'),
      ('WS-042','workstation','process_spawn_per_hour','45','8','30','0','false'),
      ('SRV-DB-01','server','outbound_bytes_per_hour','52000000','5000000','30','0','false'),
      ('WS-017','workstation','powershell_exec_per_hour','2','1','30','1400','true')
    ) AS s(aid,atype,metric,bval,sdev,cnt,devpct,anom)
    WHERE NOT EXISTS (SELECT 1 FROM thr_baselines LIMIT 1)
    ON CONFLICT (asset_id,metric) DO NOTHING
  `);

  console.log("[THR] tables ready");
})().catch(e => console.error("[THR] bootstrap error:", e));

// GET /thr/missions
thrRouter.get("/thr/missions", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM thr_missions ORDER BY created_at DESC`);
    res.json({ missions: r.rows, active: r.rows.filter(m => m.status === "active").length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /thr/missions
thrRouter.post("/thr/missions", async (req, res) => {
  const { name, hypothesis, hunt_type = "structured", scope, mitre_tids = [], analyst } = req.body;
  if (!name || !hypothesis || !scope) return res.status(400).json({ error: "name, hypothesis, scope required" });
  const tag = crta({ name, hypothesis });
  try {
    const r = await pool.query(`
      INSERT INTO thr_missions (name,hypothesis,hunt_type,scope,mitre_tids,status,analyst,crta_tag)
      VALUES ($1,$2,$3,$4,$5,'active',$6,$7) RETURNING *
    `, [name, hypothesis, hunt_type, scope, JSON.stringify(mitre_tids), analyst, tag]);
    res.status(201).json({ mission: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /thr/missions/:id/findings
thrRouter.get("/thr/missions/:id/findings", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM thr_findings WHERE mission_id=$1 ORDER BY found_at DESC`, [req.params.id]);
    res.json({ findings: r.rows });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /thr/missions/:id/findings
thrRouter.post("/thr/missions/:id/findings", async (req, res) => {
  const { title, description, severity = "medium", ioc_type, ioc_value, mitre_tid } = req.body;
  if (!title || !description) return res.status(400).json({ error: "title and description required" });
  const tag = crta({ mission_id: req.params.id, title });
  try {
    const f = await pool.query(`
      INSERT INTO thr_findings (mission_id,title,description,severity,ioc_type,ioc_value,mitre_tid,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [req.params.id, title, description, severity, ioc_type, ioc_value, mitre_tid, tag]);
    await pool.query(`UPDATE thr_missions SET findings_count=findings_count+1 WHERE mission_id=$1`, [req.params.id]);
    res.status(201).json({ finding: f.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /thr/iocs
thrRouter.get("/thr/iocs", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM thr_ioc_library WHERE active=TRUE ORDER BY confidence DESC, added_at DESC`);
    res.json({ iocs: r.rows, count: r.rowCount });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /thr/iocs
thrRouter.post("/thr/iocs", async (req, res) => {
  const { ioc_type, ioc_value, threat_actor, confidence = 50, ttl_hours = 168, source } = req.body;
  if (!ioc_type || !ioc_value) return res.status(400).json({ error: "ioc_type and ioc_value required" });
  const expires = new Date(Date.now() + ttl_hours * 3600000);
  const tag = crta({ ioc_type, ioc_value });
  try {
    const r = await pool.query(`
      INSERT INTO thr_ioc_library (ioc_type,ioc_value,threat_actor,confidence,ttl_hours,source,crta_tag,expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [ioc_type, ioc_value, threat_actor, confidence, ttl_hours, source, tag, expires]);
    res.status(201).json({ ioc: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /thr/baselines
thrRouter.get("/thr/baselines", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM thr_baselines ORDER BY anomalous DESC, deviation_pct DESC`);
    res.json({ baselines: r.rows, anomalous_count: r.rows.filter(b => b.anomalous).length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /thr/scorecard
thrRouter.get("/thr/scorecard", async (req, res) => {
  try {
    const missions = await pool.query(`SELECT status, COUNT(*) AS cnt FROM thr_missions GROUP BY status`);
    const findings = await pool.query(`SELECT severity, COUNT(*) AS cnt FROM thr_findings GROUP BY severity`);
    const iocs = await pool.query(`SELECT COUNT(*) AS cnt FROM thr_ioc_library WHERE active=TRUE`);
    const anomalous = await pool.query(`SELECT COUNT(*) AS cnt FROM thr_baselines WHERE anomalous=TRUE`);
    const tag = crta({ scorecard: "thr" });
    res.json({
      missions_by_status: missions.rows,
      findings_by_severity: findings.rows,
      active_iocs: Number(iocs.rows[0]?.cnt),
      anomalous_baselines: Number(anomalous.rows[0]?.cnt),
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /thr/report/:mission_id — THRJ report generator
thrRouter.get("/thr/report/:mission_id", async (req, res) => {
  try {
    const mission = await pool.query(`SELECT * FROM thr_missions WHERE mission_id=$1`, [req.params.mission_id]);
    if (!mission.rowCount) return res.status(404).json({ error: "Mission not found" });
    const findings = await pool.query(`SELECT * FROM thr_findings WHERE mission_id=$1 ORDER BY found_at DESC`, [req.params.mission_id]);
    const tag = crta({ report: req.params.mission_id });
    res.json({
      report: {
        mission: mission.rows[0],
        summary: { total_findings: findings.rowCount, severity_breakdown: {} },
        findings: findings.rows,
        recommendation: findings.rowCount > 0 ? "Escalate to Incident Response" : "No actionable findings — continue monitoring",
        generated_at: new Date(),
        crta_tag: tag
      }
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
