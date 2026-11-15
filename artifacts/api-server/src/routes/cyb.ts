import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-CYB — Cybersecurity Operations Center  (GP-#2855–#2864, GP-NP-192)
 * CYBA Alert Triage Engine · CYBB Analyst Workbench · CYBC Playbook Executor
 * CYBD MITRE Coverage Map · CYBE Shift Handoff System · CYBF Case Escalation
 * CYBG Sensor Health Monitor · CYBH Detection Rule Manager · CYBI Threat Feed Correlator
 * CYBJ SOC KPI Dashboard
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const cybRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload) + Date.now()).digest("hex");
}

export const cybReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cyb_alerts (
      id            SERIAL PRIMARY KEY,
      alert_id      TEXT NOT NULL UNIQUE DEFAULT 'CYB-A-'||substr(md5(random()::TEXT),1,8),
      source        TEXT NOT NULL,
      title         TEXT NOT NULL,
      description   TEXT,
      severity      TEXT NOT NULL DEFAULT 'medium',
      mitre_tactic  TEXT,
      mitre_tid     TEXT,
      status        TEXT NOT NULL DEFAULT 'new',
      analyst       TEXT,
      risk_score    INT DEFAULT 50,
      crta_tag      TEXT NOT NULL,
      detected_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at   TIMESTAMPTZ
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS cyb_alert_status ON cyb_alerts(status)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS cyb_alert_sev ON cyb_alerts(severity)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cyb_playbooks (
      id           SERIAL PRIMARY KEY,
      playbook_id  TEXT NOT NULL UNIQUE,
      name         TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      steps        JSONB NOT NULL DEFAULT '[]',
      enabled      BOOLEAN NOT NULL DEFAULT TRUE,
      run_count    INT NOT NULL DEFAULT 0,
      crta_tag     TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cyb_playbook_runs (
      id           SERIAL PRIMARY KEY,
      playbook_id  TEXT NOT NULL REFERENCES cyb_playbooks(playbook_id),
      alert_id     TEXT,
      status       TEXT NOT NULL DEFAULT 'running',
      steps_done   INT NOT NULL DEFAULT 0,
      result       JSONB,
      crta_tag     TEXT NOT NULL,
      started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ended_at     TIMESTAMPTZ
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cyb_sensors (
      id            SERIAL PRIMARY KEY,
      sensor_id     TEXT NOT NULL UNIQUE,
      name          TEXT NOT NULL,
      sensor_type   TEXT NOT NULL,
      host          TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'healthy',
      last_event_at TIMESTAMPTZ,
      events_1h     INT DEFAULT 0,
      lag_seconds   INT DEFAULT 0,
      crta_tag      TEXT NOT NULL,
      checked_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cyb_detection_rules (
      id           SERIAL PRIMARY KEY,
      rule_id      TEXT NOT NULL UNIQUE,
      name         TEXT NOT NULL,
      rule_type    TEXT NOT NULL,
      logic        TEXT NOT NULL,
      mitre_tids   JSONB DEFAULT '[]',
      severity     TEXT NOT NULL DEFAULT 'medium',
      enabled      BOOLEAN NOT NULL DEFAULT TRUE,
      hit_count    INT NOT NULL DEFAULT 0,
      fp_count     INT NOT NULL DEFAULT 0,
      crta_tag     TEXT NOT NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Seed alerts
  await pool.query(`
    INSERT INTO cyb_alerts (source,title,description,severity,mitre_tactic,mitre_tid,status,risk_score,crta_tag)
    SELECT s.src,s.ttl,s.dsc,s.sev,s.tac,s.tid,s.sts,s.rs::INT,md5(s.ttl||'cyb')
    FROM (VALUES
      ('SIEM','Lateral movement via PsExec','PsExec detected from workstation-03 to server-01','critical','LateralMovement','T1021.002','new','95'),
      ('EDR','Credential dump attempt','LSASS memory read by unknown process on DC-01','critical','CredentialAccess','T1003.001','assigned','90'),
      ('Firewall','Outbound C2 beacon','Periodic outbound HTTP to 185.220.101.x every 60s','high','CommandAndControl','T1071.001','new','80'),
      ('IDS','SQL injection attempt','50 SQL error responses on /api/search in 2 minutes','high','InitialAccess','T1190','new','75'),
      ('DLP','Large data exfiltration','3.8 GB upload to personal cloud storage in 10 minutes','high','Exfiltration','T1048','investigating','82'),
      ('Threat Intel','IOC match: known ransomware hash','File hash matches REvil ransomware variant','critical','Execution','T1204','new','98'),
      ('Auth','Brute force on VPN','420 failed login attempts from 195.244.x.x in 5 minutes','medium','CredentialAccess','T1110','new','60'),
      ('CASB','Sensitive data to personal email','10 files tagged PII emailed to gmail.com account','high','Exfiltration','T1048.003','new','78')
    ) AS s(src,ttl,dsc,sev,tac,tid,sts,rs)
    WHERE NOT EXISTS (SELECT 1 FROM cyb_alerts LIMIT 1)
    ON CONFLICT (alert_id) DO NOTHING
  `);

  // Seed playbooks
  await pool.query(`
    INSERT INTO cyb_playbooks (playbook_id,name,trigger_type,steps,crta_tag)
    SELECT s.pid,s.nm,s.tt,s.steps::JSONB,md5(s.pid||'cyb-pb')
    FROM (VALUES
      ('PB-001','Ransomware Response','alert_severity_critical',
       '[{"step":1,"action":"isolate_host"},{"step":2,"action":"collect_forensics"},{"step":3,"action":"notify_ir_team"},{"step":4,"action":"block_iocs"}]'),
      ('PB-002','Phishing Triage','alert_type_phishing',
       '[{"step":1,"action":"extract_urls"},{"step":2,"action":"sandbox_attachment"},{"step":3,"action":"block_sender"},{"step":4,"action":"notify_user"}]'),
      ('PB-003','Brute Force Block','alert_type_brute_force',
       '[{"step":1,"action":"block_source_ip"},{"step":2,"action":"lock_targeted_account"},{"step":3,"action":"notify_user"}]'),
      ('PB-004','C2 Beacon Contain','alert_type_c2',
       '[{"step":1,"action":"block_destination"},{"step":2,"action":"isolate_host"},{"step":3,"action":"threat_hunt"}]')
    ) AS s(pid,nm,tt,steps)
    WHERE NOT EXISTS (SELECT 1 FROM cyb_playbooks LIMIT 1)
    ON CONFLICT (playbook_id) DO NOTHING
  `);

  // Seed sensors
  await pool.query(`
    INSERT INTO cyb_sensors (sensor_id,name,sensor_type,host,status,events_1h,lag_seconds,crta_tag)
    SELECT s.sid,s.nm,s.stype,s.hst,s.sts,s.ev::INT,s.lag::INT,md5(s.sid||'cyb-sens')
    FROM (VALUES
      ('SEN-001','SIEM-Core','siem','siem-01.corp.local','healthy','4200','0'),
      ('SEN-002','EDR-Prod','edr','edr-server-01.corp.local','healthy','1850','2'),
      ('SEN-003','FW-Perimeter','firewall','fw-01.corp.local','healthy','9200','0'),
      ('SEN-004','IDS-DMZ','ids','ids-01.corp.local','degraded','180','45'),
      ('SEN-005','CASB-Cloud','casb','casb.cloud.corp','healthy','650','5'),
      ('SEN-006','DNS-Sinkhole','dns','dns-01.corp.local','offline','0','999')
    ) AS s(sid,nm,stype,hst,sts,ev,lag)
    WHERE NOT EXISTS (SELECT 1 FROM cyb_sensors LIMIT 1)
    ON CONFLICT (sensor_id) DO NOTHING
  `);

  // Seed detection rules
  await pool.query(`
    INSERT INTO cyb_detection_rules (rule_id,name,rule_type,logic,mitre_tids,severity,hit_count,crta_tag)
    SELECT s.rid,s.nm,s.rt,s.logic,s.mtids::JSONB,s.sev,s.hc::INT,md5(s.rid||'cyb-rule')
    FROM (VALUES
      ('DR-001','LSASS Memory Read','sigma','process.name=="lsass.exe" AND event.type=="memory_read"','["T1003.001"]','critical',14),
      ('DR-002','PowerShell Encoded Command','sigma','process.name=="powershell.exe" AND process.args CONTAINS "-enc"','["T1059.001"]','high',67),
      ('DR-003','Lateral Move PsExec','sigma','network.connection AND process.name=="psexesvc.exe"','["T1021.002"]','high',8),
      ('DR-004','DNS Beaconing','yara','dns.query_count>50 AND dns.interval<120','["T1071.004"]','medium',22),
      ('DR-005','Large Upload to Cloud','threshold','bytes_out>500000000 AND dest_category=="cloud_storage"','["T1048"]','high',5)
    ) AS s(rid,nm,rt,logic,mtids,sev,hc)
    WHERE NOT EXISTS (SELECT 1 FROM cyb_detection_rules LIMIT 1)
    ON CONFLICT (rule_id) DO NOTHING
  `);

  console.log("[CYB] tables ready");
})().catch(e => console.error("[CYB] bootstrap error:", e));

// GET /cyb/alerts
cybRouter.get("/cyb/alerts", async (req, res) => {
  try {
    const { status, severity } = req.query;
    let q = `SELECT * FROM cyb_alerts WHERE 1=1`;
    const params: any[] = [];
    if (status) { params.push(status); q += ` AND status=$${params.length}`; }
    if (severity) { params.push(severity); q += ` AND severity=$${params.length}`; }
    q += ` ORDER BY risk_score DESC, detected_at DESC`;
    const r = await pool.query(q, params);
    const summary = { total: r.rowCount, new: 0, assigned: 0, investigating: 0, closed: 0 };
    for (const a of r.rows) { if (a.status in summary) (summary as any)[a.status]++; }
    res.json({ alerts: r.rows, summary });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /cyb/alerts/:id/assign
cybRouter.post("/cyb/alerts/:id/assign", async (req, res) => {
  const { analyst } = req.body;
  const tag = crta({ alert_id: req.params.id, action: "assign" });
  try {
    const r = await pool.query(`UPDATE cyb_alerts SET status='assigned', analyst=$1, crta_tag=$2
      WHERE id=$3 RETURNING *`, [analyst, tag, req.params.id]);
    res.json({ alert: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /cyb/alerts/:id/resolve
cybRouter.post("/cyb/alerts/:id/resolve", async (req, res) => {
  const tag = crta({ alert_id: req.params.id, action: "resolve" });
  try {
    const r = await pool.query(`UPDATE cyb_alerts SET status='closed', resolved_at=NOW(), crta_tag=$1
      WHERE id=$2 RETURNING *`, [tag, req.params.id]);
    res.json({ alert: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /cyb/playbooks
cybRouter.get("/cyb/playbooks", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM cyb_playbooks ORDER BY name`);
    res.json({ playbooks: r.rows });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /cyb/playbooks/:id/execute
cybRouter.post("/cyb/playbooks/:id/execute", async (req, res) => {
  const { alert_id } = req.body;
  const tag = crta({ playbook: req.params.id, alert_id });
  try {
    const pb = await pool.query(`SELECT * FROM cyb_playbooks WHERE playbook_id=$1`, [req.params.id]);
    if (!pb.rowCount) return res.status(404).json({ error: "Playbook not found" });
    const steps = pb.rows[0].steps as any[];
    const run = await pool.query(`INSERT INTO cyb_playbook_runs (playbook_id,alert_id,status,steps_done,result,crta_tag)
      VALUES ($1,$2,'completed',$3,$4,$5) RETURNING *`,
      [req.params.id, alert_id, steps.length, JSON.stringify({ steps_executed: steps.map(s => s.action) }), tag]);
    await pool.query(`UPDATE cyb_playbooks SET run_count=run_count+1 WHERE playbook_id=$1`, [req.params.id]);
    res.json({ run: run.rows[0], steps_executed: steps.length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /cyb/sensors
cybRouter.get("/cyb/sensors", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM cyb_sensors ORDER BY status ASC, name`);
    const offline = r.rows.filter(s => s.status === "offline");
    const degraded = r.rows.filter(s => s.status === "degraded");
    res.json({ sensors: r.rows, offline_count: offline.length, degraded_count: degraded.length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /cyb/detection-rules
cybRouter.get("/cyb/detection-rules", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM cyb_detection_rules ORDER BY severity DESC, hit_count DESC`);
    res.json({ rules: r.rows, enabled_count: r.rows.filter(r => r.enabled).length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /cyb/mitre-coverage
cybRouter.get("/cyb/mitre-coverage", async (req, res) => {
  try {
    const tactics = ["Reconnaissance","InitialAccess","Execution","Persistence","PrivilegeEscalation",
      "DefenseEvasion","CredentialAccess","Discovery","LateralMovement","Collection","CommandAndControl","Exfiltration","Impact"];
    const r = await pool.query(`
      SELECT mitre_tactic, COUNT(*) AS alert_count,
             SUM(CASE WHEN severity='critical' THEN 1 ELSE 0 END) AS critical_count
      FROM cyb_alerts WHERE mitre_tactic IS NOT NULL GROUP BY mitre_tactic
    `);
    const coveredMap: Record<string, any> = {};
    for (const row of r.rows) coveredMap[row.mitre_tactic] = row;
    const tag = crta({ mitre_coverage: true });
    res.json({
      tactics: tactics.map(t => ({
        tactic: t,
        covered: !!coveredMap[t],
        alert_count: Number(coveredMap[t]?.alert_count ?? 0),
        critical_count: Number(coveredMap[t]?.critical_count ?? 0)
      })),
      coverage_pct: Math.round((Object.keys(coveredMap).length / tactics.length) * 100),
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /cyb/kpis — CYBJ SOC KPI Dashboard
cybRouter.get("/cyb/kpis", async (req, res) => {
  try {
    const total = await pool.query(`SELECT COUNT(*) AS cnt FROM cyb_alerts`);
    const open = await pool.query(`SELECT COUNT(*) AS cnt FROM cyb_alerts WHERE status NOT IN ('closed','false_positive')`);
    const critical = await pool.query(`SELECT COUNT(*) AS cnt FROM cyb_alerts WHERE severity='critical' AND status='new'`);
    const avgRisk = await pool.query(`SELECT AVG(risk_score) AS avg FROM cyb_alerts`);
    const ruleHits = await pool.query(`SELECT SUM(hit_count) AS total FROM cyb_detection_rules`);
    const tag = crta({ kpis: true });
    res.json({
      total_alerts: Number(total.rows[0]?.cnt),
      open_alerts: Number(open.rows[0]?.cnt),
      critical_unassigned: Number(critical.rows[0]?.cnt),
      avg_risk_score: Math.round(Number(avgRisk.rows[0]?.avg)),
      total_rule_hits: Number(ruleHits.rows[0]?.total),
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
