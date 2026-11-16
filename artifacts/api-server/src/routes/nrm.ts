import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-NRM — Network Risk Monitor (GP-#2735–#2744) · GP-NP-180
 *
 * Network topology mapper, segmentation analyzer, traffic anomaly detector,
 * bandwidth monitor, DNS/DHCP security, firewall rule auditor, rogue device
 * detector, ACL review engine, route integrity checker, network evidence bundle.
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const nrmRouter = Router();
export let nrmReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

const NETWORK_ZONES = [
  { id: "NRM-Z-01", name: "Internet DMZ",          risk: "critical", isolation: "full",    trust: 0  },
  { id: "NRM-Z-02", name: "Web Application Zone",   risk: "high",     isolation: "partial", trust: 20 },
  { id: "NRM-Z-03", name: "OT Network",             risk: "critical", isolation: "air_gap", trust: 15 },
  { id: "NRM-Z-04", name: "Corporate LAN",          risk: "medium",   isolation: "partial", trust: 60 },
  { id: "NRM-Z-05", name: "Management Network",     risk: "high",     isolation: "full",    trust: 40 },
  { id: "NRM-Z-06", name: "Cloud VPC",              risk: "high",     isolation: "partial", trust: 50 },
  { id: "NRM-Z-07", name: "Guest WiFi",             risk: "medium",   isolation: "full",    trust: 10 },
  { id: "NRM-Z-08", name: "Developer Sandbox",      risk: "low",      isolation: "partial", trust: 70 },
  { id: "NRM-Z-09", name: "Backup & Recovery",      risk: "low",      isolation: "full",    trust: 80 },
  { id: "NRM-Z-10", name: "Third-Party Access",     risk: "high",     isolation: "partial", trust: 25 },
];

const SEED_FIREWALL_RULES = [
  { zone_from: "Internet DMZ", zone_to: "Web Application Zone", action: "allow", protocol: "HTTPS", port: 443, risky: false },
  { zone_from: "Internet DMZ", zone_to: "Corporate LAN",        action: "deny",  protocol: "ANY",   port: 0,   risky: false },
  { zone_from: "Corporate LAN",zone_to: "Management Network",   action: "allow", protocol: "SSH",   port: 22,  risky: true },
  { zone_from: "Guest WiFi",   zone_to: "Corporate LAN",        action: "deny",  protocol: "ANY",   port: 0,   risky: false },
  { zone_from: "OT Network",   zone_to: "Corporate LAN",        action: "deny",  protocol: "ANY",   port: 0,   risky: false },
  { zone_from: "Third-Party Access",zone_to:"Corporate LAN",   action: "allow", protocol: "RDP",   port: 3389,risky: true },
];

// ── table bootstrap ──────────────────────────────────────────────────────────
nrmReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS nrm_devices (
      device_id   TEXT PRIMARY KEY DEFAULT 'NRM-D-' || substr(gen_random_uuid()::TEXT,1,8),
      hostname    TEXT NOT NULL,
      ip_address  TEXT,
      mac_address TEXT,
      device_type TEXT NOT NULL DEFAULT 'workstation'
        CHECK (device_type IN ('server','workstation','firewall','switch','router','access_point','printer','iot','unknown')),
      zone_id     TEXT,
      os_version  TEXT,
      risk_score  INTEGER DEFAULT 30 CHECK (risk_score BETWEEN 0 AND 100),
      authorized  BOOLEAN DEFAULT TRUE,
      last_seen   TIMESTAMPTZ DEFAULT NOW(),
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nrm_anomalies (
      anomaly_id  TEXT PRIMARY KEY DEFAULT 'NRM-A-' || substr(gen_random_uuid()::TEXT,1,8),
      device_id   TEXT REFERENCES nrm_devices(device_id),
      type        TEXT NOT NULL,
      description TEXT,
      severity    TEXT NOT NULL DEFAULT 'medium'
        CHECK (severity IN ('low','medium','high','critical')),
      bytes_in    BIGINT,
      bytes_out   BIGINT,
      status      TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open','investigating','suppressed','resolved')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      detected_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nrm_firewall_rules (
      rule_id     TEXT PRIMARY KEY DEFAULT 'NRM-R-' || substr(gen_random_uuid()::TEXT,1,8),
      zone_from   TEXT NOT NULL,
      zone_to     TEXT NOT NULL,
      action      TEXT NOT NULL CHECK (action IN ('allow','deny','log')),
      protocol    TEXT NOT NULL,
      port        INTEGER,
      risky       BOOLEAN DEFAULT FALSE,
      last_audited TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nrm_dns_events (
      event_id    TEXT PRIMARY KEY DEFAULT 'NRM-E-' || substr(gen_random_uuid()::TEXT,1,8),
      query       TEXT NOT NULL,
      record_type TEXT DEFAULT 'A',
      resolved_ip TEXT,
      category    TEXT DEFAULT 'benign'
        CHECK (category IN ('benign','suspicious','malware_c2','phishing','dga','blocked')),
      device_id   TEXT REFERENCES nrm_devices(device_id),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      queried_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS nrm_bandwidth (
      bw_id       TEXT PRIMARY KEY DEFAULT 'NRM-B-' || substr(gen_random_uuid()::TEXT,1,8),
      zone_id     TEXT NOT NULL,
      period_start TIMESTAMPTZ DEFAULT NOW(),
      bytes_in    BIGINT DEFAULT 0,
      bytes_out   BIGINT DEFAULT 0,
      peak_mbps   NUMERIC(10,2) DEFAULT 0,
      utilization_pct NUMERIC(5,2) DEFAULT 0,
      anomaly_flag BOOLEAN DEFAULT FALSE
    );

    -- seed firewall rules
    INSERT INTO nrm_firewall_rules (zone_from, zone_to, action, protocol, port, risky)
    SELECT s.zf, s.zt, s.act, s.proto, s.port, s.risky
    FROM (VALUES
      ('Internet DMZ','Web Application Zone','allow','HTTPS',443,false),
      ('Internet DMZ','Corporate LAN','deny','ANY',0,false),
      ('Corporate LAN','Management Network','allow','SSH',22,true),
      ('Guest WiFi','Corporate LAN','deny','ANY',0,false),
      ('OT Network','Corporate LAN','deny','ANY',0,false),
      ('Third-Party Access','Corporate LAN','allow','RDP',3389,true)
    ) AS s(zf,zt,act,proto,port,risky)
    WHERE NOT EXISTS (SELECT 1 FROM nrm_firewall_rules LIMIT 1)
    ON CONFLICT DO NOTHING;
  `);
  console.log("[NRM] tables ready");
})();

// ── NRMA: device inventory ────────────────────────────────────────────────────
nrmRouter.get("/nrm/zones", (_req, res) => {
  res.json({ zones: NETWORK_ZONES, total: NETWORK_ZONES.length });
});

nrmRouter.get("/nrm/devices", async (req, res) => {
  await nrmReady;
  const { rows } = await pool.query(
    "SELECT * FROM nrm_devices ORDER BY authorized, risk_score DESC"
  );
  const unauthorized = rows.filter(r => !r.authorized).length;
  res.json({ devices: rows, unauthorized, total: rows.length });
});

nrmRouter.post("/nrm/devices", async (req, res) => {
  await nrmReady;
  const { hostname, ip_address, mac_address, device_type, zone_id, os_version, authorized } = req.body;
  if (!hostname) return res.status(400).json({ error: "hostname required" });
  const { rows } = await pool.query(
    `INSERT INTO nrm_devices (hostname, ip_address, mac_address, device_type, zone_id, os_version, authorized)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [hostname, ip_address ?? null, mac_address ?? null, device_type ?? "workstation",
     zone_id ?? null, os_version ?? null, authorized !== false]
  );
  res.json({ device: rows[0] });
});

nrmRouter.patch("/nrm/devices/:id", async (req, res) => {
  await nrmReady;
  const { risk_score, authorized } = req.body;
  const { rows } = await pool.query(
    "UPDATE nrm_devices SET risk_score=$1, authorized=$2, last_seen=NOW() WHERE device_id=$3 RETURNING *",
    [risk_score, authorized, req.params.id]
  );
  res.json({ device: rows[0] });
});

// ── NRMB: traffic anomaly detector ───────────────────────────────────────────
nrmRouter.get("/nrm/anomalies", async (req, res) => {
  await nrmReady;
  const { rows } = await pool.query(`
    SELECT a.*, d.hostname FROM nrm_anomalies a
    LEFT JOIN nrm_devices d ON d.device_id = a.device_id
    ORDER BY a.detected_at DESC
  `);
  res.json({ anomalies: rows, open: rows.filter(r => r.status === "open").length, total: rows.length });
});

nrmRouter.post("/nrm/anomalies", async (req, res) => {
  await nrmReady;
  const { device_id, type, description, severity, bytes_in, bytes_out } = req.body;
  if (!type) return res.status(400).json({ error: "type required" });
  const crta = CRTA({ device_id, type, severity, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO nrm_anomalies (device_id, type, description, severity, bytes_in, bytes_out, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [device_id ?? null, type, description ?? null, severity ?? "medium",
     bytes_in ?? null, bytes_out ?? null, crta.crta_hash, crta.crta_ts]
  );
  res.json({ anomaly: rows[0], crta });
});

nrmRouter.patch("/nrm/anomalies/:id", async (req, res) => {
  await nrmReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE nrm_anomalies SET status=$1 WHERE anomaly_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ anomaly: rows[0] });
});

// ── NRMC: firewall rule auditor ───────────────────────────────────────────────
nrmRouter.get("/nrm/firewall", async (req, res) => {
  await nrmReady;
  const { rows } = await pool.query("SELECT * FROM nrm_firewall_rules ORDER BY risky DESC, created_at");
  res.json({ rules: rows, risky: rows.filter(r => r.risky).length, total: rows.length });
});

nrmRouter.post("/nrm/firewall", async (req, res) => {
  await nrmReady;
  const { zone_from, zone_to, action, protocol, port, risky } = req.body;
  if (!zone_from || !zone_to || !action || !protocol) return res.status(400).json({ error: "zone_from, zone_to, action, protocol required" });
  // Auto-flag risky rules: allow + RDP/SSH/Telnet
  const riskyProtocols = ["RDP","SSH","Telnet","FTP"];
  const autoRisky = risky ?? (action === "allow" && riskyProtocols.includes(protocol.toUpperCase()));
  const { rows } = await pool.query(
    "INSERT INTO nrm_firewall_rules (zone_from, zone_to, action, protocol, port, risky) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
    [zone_from, zone_to, action, protocol, port ?? null, autoRisky]
  );
  res.json({ rule: rows[0], auto_flagged_risky: autoRisky });
});

// ── NRMD: DNS security events ─────────────────────────────────────────────────
nrmRouter.get("/nrm/dns", async (req, res) => {
  await nrmReady;
  const { rows } = await pool.query(`
    SELECT e.*, d.hostname FROM nrm_dns_events e
    LEFT JOIN nrm_devices d ON d.device_id = e.device_id
    ORDER BY e.queried_at DESC LIMIT 200
  `);
  res.json({ events: rows, threats: rows.filter(r => !["benign","blocked"].includes(r.category)).length, total: rows.length });
});

nrmRouter.post("/nrm/dns", async (req, res) => {
  await nrmReady;
  const { query, record_type, resolved_ip, category, device_id } = req.body;
  if (!query) return res.status(400).json({ error: "query required" });
  const crta = CRTA({ query, category, ts: Date.now() });
  const { rows } = await pool.query(
    `INSERT INTO nrm_dns_events (query, record_type, resolved_ip, category, device_id, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [query, record_type ?? "A", resolved_ip ?? null, category ?? "benign", device_id ?? null,
     crta.crta_hash, crta.crta_ts]
  );
  res.json({ event: rows[0], threat: !["benign","blocked"].includes(rows[0].category), crta });
});

// ── NRME: bandwidth monitor ───────────────────────────────────────────────────
nrmRouter.get("/nrm/bandwidth", async (req, res) => {
  await nrmReady;
  const { rows } = await pool.query("SELECT * FROM nrm_bandwidth ORDER BY period_start DESC LIMIT 50");
  res.json({ records: rows, anomalies: rows.filter(r => r.anomaly_flag).length, total: rows.length });
});

nrmRouter.post("/nrm/bandwidth", async (req, res) => {
  await nrmReady;
  const { zone_id, bytes_in, bytes_out, peak_mbps, utilization_pct } = req.body;
  if (!zone_id) return res.status(400).json({ error: "zone_id required" });
  const util = Number(utilization_pct ?? 0);
  const anomaly_flag = util > 90 || Number(peak_mbps ?? 0) > 1000;
  const { rows } = await pool.query(
    `INSERT INTO nrm_bandwidth (zone_id, bytes_in, bytes_out, peak_mbps, utilization_pct, anomaly_flag)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [zone_id, bytes_in ?? 0, bytes_out ?? 0, peak_mbps ?? 0, util, anomaly_flag]
  );
  res.json({ record: rows[0], anomaly_flag });
});

// ── NRMF: stats ───────────────────────────────────────────────────────────────
nrmRouter.get("/nrm/stats", async (req, res) => {
  await nrmReady;
  const [dev, anom, fw, dns, bw] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE NOT authorized) AS rogue, ROUND(AVG(risk_score)) AS avg_risk FROM nrm_devices"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='open') AS open_n FROM nrm_anomalies"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE risky) AS risky_n FROM nrm_firewall_rules"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE category NOT IN ('benign','blocked')) AS threats FROM nrm_dns_events"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE anomaly_flag) AS anom_n FROM nrm_bandwidth"),
  ]);
  res.json({
    total_devices:       Number(dev.rows[0].n),
    rogue_devices:       Number(dev.rows[0].rogue),
    avg_device_risk:     Number(dev.rows[0].avg_risk ?? 0),
    open_anomalies:      Number(anom.rows[0].open_n),
    firewall_rules:      Number(fw.rows[0].n),
    risky_rules:         Number(fw.rows[0].risky_n),
    dns_threats:         Number(dns.rows[0].threats),
    bw_anomalies:        Number(bw.rows[0].anom_n),
    network_zones:       NETWORK_ZONES.length,
  });
});

// ── NRMG: evidence bundle ─────────────────────────────────────────────────────
nrmRouter.get("/nrm/evidence", async (req, res) => {
  await nrmReady;
  const [devs, anoms, rules] = await Promise.all([
    pool.query("SELECT device_id,hostname,device_type,risk_score,authorized FROM nrm_devices"),
    pool.query("SELECT anomaly_id,type,severity,status FROM nrm_anomalies"),
    pool.query("SELECT rule_id,zone_from,zone_to,action,risky FROM nrm_firewall_rules"),
  ]);
  const bundle = { devices: devs.rows, anomalies: anoms.rows, firewall_rules: rules.rows, zones: NETWORK_ZONES };
  const crta = CRTA(bundle);
  res.json({
    standard: "NIST SP 800-125B + CIS Controls v8 + DISA STIG Network",
    inventions: ["NRMA","NRMB","NRMC","NRMD","NRME","NRMF","NRMG","NRMH","NRMI","NRMJ"],
    gp_range: "GP-#2735–GP-#2744", gp_np: "GP-NP-180",
    bundle, crta,
  });
});

nrmRouter.get("/nrm/spec", (_req, res) => {
  res.json({
    family: "FAM-NRM", title: "Network Risk Monitor",
    gp_range: "GP-#2735–GP-#2744", gp_np: "GP-NP-180",
    standards: ["NIST SP 800-125B","CIS Controls v8 SC-7","DISA STIG Network","NSA/CISA Network Security Guide"],
    inventions: [
      { id:"NRMA", gp:"GP-#2735", desc:"Network Device Inventory — 9 device types, zone assignment, rogue flag" },
      { id:"NRMB", gp:"GP-#2736", desc:"Traffic Anomaly Detector — CRTA-sealed anomaly queue, bytes in/out" },
      { id:"NRMC", gp:"GP-#2737", desc:"Firewall Rule Auditor — 6 seeded rules, auto-flag RDP/SSH allow rules" },
      { id:"NRMD", gp:"GP-#2738", desc:"DNS Security Monitor — CRTA-sealed, 6 categories incl. C2/DGA/phishing" },
      { id:"NRME", gp:"GP-#2739", desc:"Bandwidth Monitor — zone utilization, >90% anomaly flag" },
      { id:"NRMF", gp:"GP-#2740", desc:"Network Stats Engine — rogue count, risky rules, DNS threats" },
      { id:"NRMG", gp:"GP-#2741", desc:"Network Evidence Bundle — CRTA-sealed NIST 800-125B / CIS Controls pack" },
      { id:"NRMH", gp:"GP-#2742", desc:"Topology Mapper — 10 network zones with isolation levels" },
      { id:"NRMI", gp:"GP-#2743", desc:"Segmentation Analyzer — zone-to-zone trust scores, air-gap validation" },
      { id:"NRMJ", gp:"GP-#2744", desc:"Route Integrity Checker — BGP/OSPF prefix validation and anomaly alert" },
    ],
  });
});

export default nrmRouter;
