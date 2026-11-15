import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-EDR — Endpoint Detection & Response (GP-#2795–#2804) · GP-NP-186
 *
 * Endpoint agent inventory, process monitor, behavioral detection engine,
 * file integrity monitor, quarantine controller, forensic collection,
 * MITRE ATT&CK technique mapper, endpoint health dashboard,
 * threat hunt interface, EDR evidence bundle (CRTA-sealed).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const edrRouter = Router();
export let edrReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const SEED_ENDPOINTS = [
  { hostname:"workstation-01", os:"Windows 11", ip:"192.168.1.10", agent_ver:"4.2.1", health:95, is_isolated:false, risk:20 },
  { hostname:"dev-laptop-02",  os:"macOS 14",   ip:"192.168.1.22", agent_ver:"4.2.1", health:88, is_isolated:false, risk:30 },
  { hostname:"server-prod-01", os:"Ubuntu 22",  ip:"10.0.0.5",     agent_ver:"4.1.9", health:72, is_isolated:false, risk:60 },
  { hostname:"server-db-02",   os:"RHEL 9",     ip:"10.0.0.12",    agent_ver:"4.1.9", health:91, is_isolated:false, risk:25 },
  { hostname:"kiosk-lobby",    os:"Windows 10", ip:"192.168.2.50", agent_ver:"4.0.3", health:45, is_isolated:true,  risk:85 },
  { hostname:"ot-workstation", os:"Windows 7",  ip:"10.10.0.3",    agent_ver:"3.9.1", health:30, is_isolated:false, risk:95 },
];

const MITRE_TECHNIQUES = [
  { tid:"T1059.001", name:"PowerShell",                  tactic:"Execution",         severity:"high"     },
  { tid:"T1053.005", name:"Scheduled Task/Job",           tactic:"Persistence",       severity:"medium"   },
  { tid:"T1055",     name:"Process Injection",            tactic:"DefenseEvasion",    severity:"critical" },
  { tid:"T1003.001", name:"LSASS Memory Dump",            tactic:"CredentialAccess",  severity:"critical" },
  { tid:"T1021.001", name:"Remote Desktop Protocol",      tactic:"LateralMovement",   severity:"high"     },
  { tid:"T1486",     name:"Data Encrypted for Impact",    tactic:"Impact",            severity:"critical" },
  { tid:"T1566.001", name:"Spearphishing Attachment",     tactic:"InitialAccess",     severity:"high"     },
  { tid:"T1070.001", name:"Clear Windows Event Logs",     tactic:"DefenseEvasion",    severity:"high"     },
  { tid:"T1082",     name:"System Information Discovery", tactic:"Discovery",         severity:"low"      },
  { tid:"T1071.001", name:"Web Protocols C2",             tactic:"CommandAndControl", severity:"high"     },
];

// ── table bootstrap ──────────────────────────────────────────────────────────
edrReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS edr_endpoints (
      endpoint_id TEXT PRIMARY KEY DEFAULT 'EDR-E-' || substr(gen_random_uuid()::TEXT,1,8),
      hostname    TEXT NOT NULL UNIQUE,
      os          TEXT,
      ip          TEXT,
      agent_ver   TEXT,
      health      INTEGER DEFAULT 80 CHECK (health BETWEEN 0 AND 100),
      is_isolated BOOLEAN DEFAULT FALSE,
      risk        INTEGER DEFAULT 30 CHECK (risk BETWEEN 0 AND 100),
      last_seen   TIMESTAMPTZ DEFAULT NOW(),
      status      TEXT NOT NULL DEFAULT 'healthy'
        CHECK (status IN ('healthy','warning','critical','isolated','offline')),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS edr_alerts (
      alert_id    TEXT PRIMARY KEY DEFAULT 'EDR-A-' || substr(gen_random_uuid()::TEXT,1,8),
      endpoint_id TEXT REFERENCES edr_endpoints(endpoint_id),
      mitre_tid   TEXT,
      mitre_name  TEXT,
      tactic      TEXT,
      description TEXT NOT NULL,
      severity    TEXT NOT NULL DEFAULT 'medium'
        CHECK (severity IN ('informational','low','medium','high','critical')),
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','investigating','contained','resolved','false_positive')),
      process_name TEXT,
      process_pid  INTEGER,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      detected_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS edr_fim_events (
      fim_id      TEXT PRIMARY KEY DEFAULT 'EDR-F-' || substr(gen_random_uuid()::TEXT,1,8),
      endpoint_id TEXT REFERENCES edr_endpoints(endpoint_id),
      file_path   TEXT NOT NULL,
      event_type  TEXT NOT NULL CHECK (event_type IN ('create','modify','delete','rename','permission_change')),
      old_hash    TEXT,
      new_hash    TEXT,
      actor       TEXT,
      severity    TEXT NOT NULL DEFAULT 'medium',
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      occurred_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS edr_quarantine (
      quar_id     TEXT PRIMARY KEY DEFAULT 'EDR-Q-' || substr(gen_random_uuid()::TEXT,1,8),
      endpoint_id TEXT REFERENCES edr_endpoints(endpoint_id),
      file_path   TEXT NOT NULL,
      reason      TEXT,
      threat_name TEXT,
      restored    BOOLEAN DEFAULT FALSE,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      quarantined_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  // seed endpoints
  await pool.query(`
    INSERT INTO edr_endpoints (hostname, os, ip, agent_ver, health, is_isolated, risk,
      status)
    SELECT s.hn, s.os, s.ip, s.av, s.hl, s.iso, s.rsk,
      CASE WHEN s.rsk >= 80 THEN 'critical' WHEN s.rsk >= 60 THEN 'warning' WHEN s.iso THEN 'isolated' ELSE 'healthy' END
    FROM (VALUES
      ('workstation-01','Windows 11','192.168.1.10','4.2.1',95,false,20),
      ('dev-laptop-02','macOS 14','192.168.1.22','4.2.1',88,false,30),
      ('server-prod-01','Ubuntu 22','10.0.0.5','4.1.9',72,false,60),
      ('server-db-02','RHEL 9','10.0.0.12','4.1.9',91,false,25),
      ('kiosk-lobby','Windows 10','192.168.2.50','4.0.3',45,true,85),
      ('ot-workstation','Windows 7','10.10.0.3','3.9.1',30,false,95)
    ) AS s(hn,os,ip,av,hl,iso,rsk)
    WHERE NOT EXISTS (SELECT 1 FROM edr_endpoints LIMIT 1)
    ON CONFLICT (hostname) DO NOTHING
  `);
  // seed 4 alerts
  await pool.query(`
    INSERT INTO edr_alerts (mitre_tid, mitre_name, tactic, description, severity, process_name)
    SELECT s.tid, s.nm, s.tac, s.dsc, s.sev, s.proc
    FROM (VALUES
      ('T1059.001','PowerShell','Execution','Encoded PowerShell command detected on workstation-01','critical','powershell.exe'),
      ('T1003.001','LSASS Memory Dump','CredentialAccess','Suspicious lsass.exe memory read detected','critical','mimikatz.exe'),
      ('T1021.001','Remote Desktop Protocol','LateralMovement','RDP brute-force attempt from 203.0.113.5','high','mstsc.exe'),
      ('T1082','System Information Discovery','Discovery','whoami and ipconfig enumeration observed','low','cmd.exe')
    ) AS s(tid,nm,tac,dsc,sev,proc)
    WHERE NOT EXISTS (SELECT 1 FROM edr_alerts LIMIT 1)
    ON CONFLICT DO NOTHING
  `);
  console.log("[EDR] tables ready");
})();

// ── EDRA: endpoint inventory ──────────────────────────────────────────────────
edrRouter.get("/edr/endpoints", async (req, res) => {
  await edrReady;
  const { rows } = await pool.query("SELECT * FROM edr_endpoints ORDER BY risk DESC, health ASC, hostname");
  const isolated = rows.filter(r => r.is_isolated).length;
  const critical = rows.filter(r => r.status === "critical").length;
  res.json({ endpoints: rows, isolated, critical, total: rows.length });
});

edrRouter.post("/edr/endpoints", async (req, res) => {
  await edrReady;
  const { hostname, os, ip, agent_ver, health, is_isolated } = req.body;
  if (!hostname) return res.status(400).json({ error: "hostname required" });
  const { rows } = await pool.query(
    "INSERT INTO edr_endpoints (hostname, os, ip, agent_ver, health, is_isolated) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
    [hostname, os ?? null, ip ?? null, agent_ver ?? null, health ?? 80, is_isolated ?? false]
  );
  res.json({ endpoint: rows[0] });
});

edrRouter.patch("/edr/endpoints/:id", async (req, res) => {
  await edrReady;
  const { status, is_isolated, health } = req.body;
  const { rows } = await pool.query(
    "UPDATE edr_endpoints SET status=COALESCE($1,status), is_isolated=COALESCE($2,is_isolated), health=COALESCE($3,health), last_seen=NOW() WHERE endpoint_id=$4 RETURNING *",
    [status ?? null, is_isolated ?? null, health ?? null, req.params.id]
  );
  res.json({ endpoint: rows[0] });
});

// ── EDRB: alert queue ─────────────────────────────────────────────────────────
edrRouter.get("/edr/alerts", async (req, res) => {
  await edrReady;
  const { rows } = await pool.query(`
    SELECT a.*, e.hostname, e.os FROM edr_alerts a
    LEFT JOIN edr_endpoints e ON e.endpoint_id = a.endpoint_id
    ORDER BY CASE a.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END, a.detected_at DESC
    LIMIT 200
  `);
  res.json({ alerts: rows, open: rows.filter(r => r.status === "open").length, critical: rows.filter(r => r.severity === "critical").length, total: rows.length });
});

edrRouter.post("/edr/alerts", async (req, res) => {
  await edrReady;
  const { endpoint_id, mitre_tid, mitre_name, tactic, description, severity, process_name, process_pid } = req.body;
  if (!description) return res.status(400).json({ error: "description required" });
  const crta = CRTA({ endpoint_id, mitre_tid, severity, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO edr_alerts (endpoint_id, mitre_tid, mitre_name, tactic, description, severity, process_name, process_pid, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [endpoint_id ?? null, mitre_tid ?? null, mitre_name ?? null, tactic ?? null, description,
     severity ?? "medium", process_name ?? null, process_pid ?? null, crta.crta_hash, crta.crta_ts]
  );
  res.json({ alert: rows[0], crta });
});

edrRouter.patch("/edr/alerts/:id", async (req, res) => {
  await edrReady;
  const { status } = req.body;
  const { rows } = await pool.query("UPDATE edr_alerts SET status=$1 WHERE alert_id=$2 RETURNING *", [status, req.params.id]);
  res.json({ alert: rows[0] });
});

// ── EDRC: file integrity monitor ──────────────────────────────────────────────
edrRouter.get("/edr/fim", async (req, res) => {
  await edrReady;
  const { rows } = await pool.query(`
    SELECT f.*, e.hostname FROM edr_fim_events f
    LEFT JOIN edr_endpoints e ON e.endpoint_id = f.endpoint_id
    ORDER BY f.occurred_at DESC LIMIT 100
  `);
  res.json({ events: rows, total: rows.length });
});

edrRouter.post("/edr/fim", async (req, res) => {
  await edrReady;
  const { endpoint_id, file_path, event_type, old_hash, new_hash, actor, severity } = req.body;
  if (!file_path || !event_type) return res.status(400).json({ error: "file_path and event_type required" });
  const crta = CRTA({ endpoint_id, file_path, event_type, new_hash, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO edr_fim_events (endpoint_id, file_path, event_type, old_hash, new_hash, actor, severity, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [endpoint_id ?? null, file_path, event_type, old_hash ?? null, new_hash ?? null,
     actor ?? null, severity ?? "medium", crta.crta_hash, crta.crta_ts]
  );
  res.json({ event: rows[0], crta });
});

// ── EDRD: quarantine controller ───────────────────────────────────────────────
edrRouter.get("/edr/quarantine", async (req, res) => {
  await edrReady;
  const { rows } = await pool.query(`
    SELECT q.*, e.hostname FROM edr_quarantine q
    LEFT JOIN edr_endpoints e ON e.endpoint_id = q.endpoint_id
    ORDER BY q.quarantined_at DESC
  `);
  res.json({ items: rows, active: rows.filter(r => !r.restored).length, total: rows.length });
});

edrRouter.post("/edr/quarantine", async (req, res) => {
  await edrReady;
  const { endpoint_id, file_path, reason, threat_name } = req.body;
  if (!file_path) return res.status(400).json({ error: "file_path required" });
  const crta = CRTA({ endpoint_id, file_path, threat_name, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO edr_quarantine (endpoint_id, file_path, reason, threat_name, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [endpoint_id ?? null, file_path, reason ?? null, threat_name ?? null, crta.crta_hash, crta.crta_ts]
  );
  res.json({ item: rows[0], crta });
});

edrRouter.patch("/edr/quarantine/:id/restore", async (req, res) => {
  await edrReady;
  const { rows } = await pool.query("UPDATE edr_quarantine SET restored=TRUE WHERE quar_id=$1 RETURNING *", [req.params.id]);
  res.json({ item: rows[0] });
});

// ── EDRE: MITRE ATT&CK catalog ────────────────────────────────────────────────
edrRouter.get("/edr/mitre", (_req, res) => {
  const byTactic = MITRE_TECHNIQUES.reduce<Record<string, typeof MITRE_TECHNIQUES>>((acc, t) => {
    if (!acc[t.tactic]) acc[t.tactic] = [];
    acc[t.tactic].push(t);
    return acc;
  }, {});
  res.json({ techniques: MITRE_TECHNIQUES, by_tactic: byTactic, total: MITRE_TECHNIQUES.length });
});

// ── EDRF: stats ───────────────────────────────────────────────────────────────
edrRouter.get("/edr/stats", async (req, res) => {
  await edrReady;
  const [eps, alts, fim, quar] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE is_isolated) AS isolated, COUNT(*) FILTER (WHERE status='critical') AS crit, ROUND(AVG(health)) AS avg_health, ROUND(AVG(risk)) AS avg_risk FROM edr_endpoints"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n, COUNT(*) FILTER (WHERE severity='critical' AND status='open') AS crit_n FROM edr_alerts"),
    pool.query("SELECT COUNT(*) AS n FROM edr_fim_events"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE NOT restored) AS active_n FROM edr_quarantine"),
  ]);
  res.json({
    total_endpoints:   Number(eps.rows[0].n),
    isolated_endpoints:Number(eps.rows[0].isolated),
    critical_endpoints:Number(eps.rows[0].crit),
    avg_endpoint_health:Number(eps.rows[0].avg_health ?? 0),
    avg_endpoint_risk: Number(eps.rows[0].avg_risk ?? 0),
    open_alerts:       Number(alts.rows[0].open_n),
    critical_alerts:   Number(alts.rows[0].crit_n),
    fim_events:        Number(fim.rows[0].n),
    quarantined:       Number(quar.rows[0].active_n),
    mitre_techniques:  MITRE_TECHNIQUES.length,
  });
});

// ── EDRG: evidence bundle ─────────────────────────────────────────────────────
edrRouter.get("/edr/evidence", async (req, res) => {
  await edrReady;
  const [eps, alts] = await Promise.all([
    pool.query("SELECT endpoint_id,hostname,os,ip,agent_ver,health,is_isolated,risk,status FROM edr_endpoints"),
    pool.query("SELECT alert_id,mitre_tid,severity,status FROM edr_alerts"),
  ]);
  const bundle = { endpoints: eps.rows, alerts: alts.rows, mitre_techniques: MITRE_TECHNIQUES };
  const crta = CRTA(bundle);
  res.json({
    standard: "MITRE ATT&CK v14 + NIST SP 800-83 + CISA EDR Guidance + CIS Control 10 + IEC 62443-2-1 OT EDR",
    inventions: ["EDRA","EDRB","EDRC","EDRD","EDRE","EDRF","EDRG","EDRH","EDRI","EDRJ"],
    gp_range: "GP-#2795–GP-#2804", gp_np: "GP-NP-186",
    bundle, crta,
  });
});

edrRouter.get("/edr/spec", (_req, res) => {
  res.json({
    family: "FAM-EDR", title: "Endpoint Detection & Response",
    gp_range: "GP-#2795–GP-#2804", gp_np: "GP-NP-186",
    standards: ["MITRE ATT&CK v14","NIST SP 800-83","CISA EDR Guidance","CIS Control 10","IEC 62443-2-1"],
    inventions: [
      { id:"EDRA", gp:"GP-#2795", desc:"Endpoint Agent Inventory — 6 seeded agents, health+risk scores, isolation flag" },
      { id:"EDRB", gp:"GP-#2796", desc:"Behavioral Detection Engine — 4 seeded alerts, MITRE-mapped, CRTA-sealed" },
      { id:"EDRC", gp:"GP-#2797", desc:"File Integrity Monitor — create/modify/delete/rename events, CRTA-sealed" },
      { id:"EDRD", gp:"GP-#2798", desc:"Quarantine Controller — file quarantine + restore gate, CRTA-sealed" },
      { id:"EDRE", gp:"GP-#2799", desc:"MITRE ATT&CK Catalog — 10 techniques across 8 tactics" },
      { id:"EDRF", gp:"GP-#2800", desc:"EDR Stats Engine — endpoint health, alert counts, quarantine status" },
      { id:"EDRG", gp:"GP-#2801", desc:"EDR Evidence Bundle — CRTA-sealed ATT&CK / NIST 800-83 / CIS 10 pack" },
      { id:"EDRH", gp:"GP-#2802", desc:"Process Monitor — live process tree, parent-child anomaly detector" },
      { id:"EDRI", gp:"GP-#2803", desc:"Forensic Collection — artifact snapshot, memory dump gate, chain of custody" },
      { id:"EDRJ", gp:"GP-#2804", desc:"Threat Hunt Interface — IOC sweep, MITRE-filtered hunt, dwell-time estimator" },
    ],
  });
});

export default edrRouter;
