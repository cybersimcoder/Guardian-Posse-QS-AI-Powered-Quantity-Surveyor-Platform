import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-DCE — Data Center & Environment Security  (GP-#2845–#2854, GP-NP-191)
 * DCEA Physical Access Log · DCEB Rack Asset Tracker · DCEC HVAC/UPS Sensors
 * DCED CCTV Zone Mapper · DCEE Tailgating Alert · DCEF Power Usage Monitor
 * DCEG Environmental Compliance · DCEH Secure Cage Inventory
 * DCEI Physical Incident Response · DCEJ Capacity Planning
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const dceRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256")
    .update(JSON.stringify(payload) + Date.now())
    .digest("hex");
}

export const dceReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dce_access_log (
      id           SERIAL PRIMARY KEY,
      badge_id     TEXT NOT NULL,
      person_name  TEXT NOT NULL,
      zone         TEXT NOT NULL,
      direction    TEXT NOT NULL CHECK (direction IN ('entry','exit')),
      granted      BOOLEAN NOT NULL DEFAULT TRUE,
      deny_reason  TEXT,
      tailgate_flag BOOLEAN NOT NULL DEFAULT FALSE,
      crta_tag     TEXT NOT NULL,
      event_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_acc_zone ON dce_access_log(zone)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_acc_badge ON dce_access_log(badge_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_acc_evt ON dce_access_log(event_at DESC)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS dce_rack_assets (
      id              SERIAL PRIMARY KEY,
      asset_tag       TEXT NOT NULL UNIQUE,
      asset_type      TEXT NOT NULL,
      vendor          TEXT NOT NULL,
      model           TEXT NOT NULL,
      rack_id         TEXT NOT NULL,
      rack_unit_start INT NOT NULL,
      rack_unit_count INT NOT NULL DEFAULT 1,
      power_draw_w    INT,
      cage_id         TEXT,
      status          TEXT NOT NULL DEFAULT 'active',
      crta_tag        TEXT NOT NULL,
      installed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_rack_rack ON dce_rack_assets(rack_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_rack_cage ON dce_rack_assets(cage_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS dce_sensors (
      id               SERIAL PRIMARY KEY,
      sensor_id        TEXT NOT NULL UNIQUE,
      sensor_type      TEXT NOT NULL,
      zone             TEXT NOT NULL,
      value            NUMERIC(10,3) NOT NULL,
      unit             TEXT NOT NULL,
      baseline_min     NUMERIC(10,3),
      baseline_max     NUMERIC(10,3),
      alert_status     TEXT NOT NULL DEFAULT 'normal',
      crta_tag         TEXT NOT NULL,
      measured_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_sens_zone ON dce_sensors(zone)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_sens_type ON dce_sensors(sensor_type)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS dce_cameras (
      id           SERIAL PRIMARY KEY,
      camera_id    TEXT NOT NULL UNIQUE,
      zone         TEXT NOT NULL,
      location     TEXT NOT NULL,
      coverage_deg INT NOT NULL DEFAULT 90,
      status       TEXT NOT NULL DEFAULT 'online',
      recording    BOOLEAN NOT NULL DEFAULT TRUE,
      blind_spot   BOOLEAN NOT NULL DEFAULT FALSE,
      crta_tag     TEXT NOT NULL,
      installed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_cam_zone ON dce_cameras(zone)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS dce_incidents (
      id              SERIAL PRIMARY KEY,
      incident_type   TEXT NOT NULL,
      title           TEXT NOT NULL,
      description     TEXT NOT NULL,
      zone            TEXT NOT NULL,
      severity        TEXT NOT NULL DEFAULT 'medium',
      status          TEXT NOT NULL DEFAULT 'open',
      assigned_to     TEXT,
      resolution_note TEXT,
      crta_tag        TEXT NOT NULL,
      occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at     TIMESTAMPTZ
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_inc_zone ON dce_incidents(zone)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS dce_inc_type ON dce_incidents(incident_type)`);

  // Seed rack assets
  await pool.query(`
    INSERT INTO dce_rack_assets (asset_tag,asset_type,vendor,model,rack_id,rack_unit_start,rack_unit_count,power_draw_w,cage_id,crta_tag)
    SELECT s.at,s.atype,s.vnd,s.mdl,s.rk,s.ru::INT,s.ruc::INT,s.pw::INT,s.cg,md5(s.at||'dce')
    FROM (VALUES
      ('SRV-001','server','Dell','PowerEdge R750','RACK-A01',1,2,750,'CAGE-01'),
      ('SRV-002','server','Dell','PowerEdge R750','RACK-A01',3,2,750,'CAGE-01'),
      ('SRV-003','server','HPE','ProLiant DL380','RACK-A02',1,2,800,'CAGE-01'),
      ('NET-001','switch','Cisco','Nexus 9336C','RACK-A01',40,2,400,'CAGE-01'),
      ('NET-002','firewall','Palo Alto','PA-5250','RACK-A02',40,2,300,'CAGE-02'),
      ('STR-001','storage','NetApp','AFF A400','RACK-B01',1,4,1200,'CAGE-02'),
      ('UPS-001','ups','APC','Symmetra PX','RACK-A01',42,2,100,'CAGE-01'),
      ('KVM-001','kvm','Avocent','ACS 6000','RACK-A02',42,1,50,'CAGE-01')
    ) AS s(at,atype,vnd,mdl,rk,ru,ruc,pw,cg)
    WHERE NOT EXISTS (SELECT 1 FROM dce_rack_assets LIMIT 1)
    ON CONFLICT (asset_tag) DO NOTHING
  `);

  // Seed sensors
  await pool.query(`
    INSERT INTO dce_sensors (sensor_id,sensor_type,zone,value,unit,baseline_min,baseline_max,alert_status,crta_tag)
    SELECT s.sid,s.stype,s.zone,s.val::NUMERIC,s.un,s.bmin::NUMERIC,s.bmax::NUMERIC,
      CASE WHEN s.val::NUMERIC BETWEEN s.bmin::NUMERIC AND s.bmax::NUMERIC THEN 'normal' ELSE 'alert' END,
      md5(s.sid||'dce-sens')
    FROM (VALUES
      ('TEMP-A01-01','temperature','CAGE-01','21.5','celsius','18','27'),
      ('TEMP-A02-01','temperature','CAGE-02','23.1','celsius','18','27'),
      ('HUM-A01-01','humidity','CAGE-01','48','percent','40','60'),
      ('UPS-A01-01','ups_load','CAGE-01','68','percent','0','80'),
      ('UPS-A01-02','ups_battery','CAGE-01','94','percent','80','100'),
      ('PWR-A01-01','power_draw','CAGE-01','3250','watts','0','4000'),
      ('PWR-A02-01','power_draw','CAGE-02','2100','watts','0','4000'),
      ('TEMP-A01-CRIT','temperature','Server-Row-B','29.8','celsius','18','27')
    ) AS s(sid,stype,zone,val,un,bmin,bmax)
    WHERE NOT EXISTS (SELECT 1 FROM dce_sensors LIMIT 1)
    ON CONFLICT (sensor_id) DO NOTHING
  `);

  // Seed cameras
  await pool.query(`
    INSERT INTO dce_cameras (camera_id,zone,location,coverage_deg,status,recording,blind_spot,crta_tag)
    SELECT s.cid,s.zone,s.loc,s.cov::INT,s.sts,s.rec::BOOLEAN,s.bs::BOOLEAN,md5(s.cid||'dce-cam')
    FROM (VALUES
      ('CAM-001','entrance','Main entry door',120,'online','true','false'),
      ('CAM-002','CAGE-01','Cage-01 front aisle',90,'online','true','false'),
      ('CAM-003','CAGE-02','Cage-02 rear aisle',90,'online','true','false'),
      ('CAM-004','loading_dock','Receiving bay',180,'online','true','false'),
      ('CAM-005','Server-Row-B','Row B end-of-row',90,'offline','false','true'),
      ('CAM-006','NOC','Network operations center',120,'online','true','false')
    ) AS s(cid,zone,loc,cov,sts,rec,bs)
    WHERE NOT EXISTS (SELECT 1 FROM dce_cameras LIMIT 1)
    ON CONFLICT (camera_id) DO NOTHING
  `);

  // Seed incidents
  await pool.query(`
    INSERT INTO dce_incidents (incident_type,title,description,zone,severity,status,crta_tag)
    SELECT s.itype,s.ttl,s.dsc,s.zone,s.sev,s.sts,md5(s.ttl||'dce-inc')
    FROM (VALUES
      ('tailgating','Tailgating detected at CAGE-01 entrance','Badge swipe followed immediately by second entry without badge scan',
       'CAGE-01','high','open'),
      ('temperature_exceedance','Row B temperature exceeded 27°C threshold',
       'Server Row B TEMP sensor TEMP-A01-CRIT reading 29.8°C for 12 minutes','Server-Row-B','critical','remediated'),
      ('camera_offline','CAM-005 offline — coverage gap in Row B',
       'Camera offline since 2026-08-10; no recording for 8 days creating blind spot','Server-Row-B','high','open')
    ) AS s(itype,ttl,dsc,zone,sev,sts)
    WHERE NOT EXISTS (SELECT 1 FROM dce_incidents LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  // Seed sample access events
  await pool.query(`
    INSERT INTO dce_access_log (badge_id,person_name,zone,direction,granted,crta_tag)
    SELECT s.bid,s.pn,s.zone,s.dir,s.gr::BOOLEAN,md5(s.bid||s.zone||'dce-acc')
    FROM (VALUES
      ('B-10142','Jordan Mercer','CAGE-01','entry','true'),
      ('B-10143','Alex Washington','CAGE-02','entry','true'),
      ('B-10099','Unknown Visitor','Server-Row-B','entry','false'),
      ('B-10142','Jordan Mercer','CAGE-01','exit','true')
    ) AS s(bid,pn,zone,dir,gr)
    WHERE NOT EXISTS (SELECT 1 FROM dce_access_log LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  console.log("[DCE] tables ready");
})().catch(e => console.error("[DCE] bootstrap error:", e));

// GET /dce/access-log
dceRouter.get("/dce/access-log", async (req, res) => {
  try {
    const { zone, limit = 50 } = req.query;
    const r = zone
      ? await pool.query(`SELECT * FROM dce_access_log WHERE zone=$1 ORDER BY event_at DESC LIMIT $2`, [zone, limit])
      : await pool.query(`SELECT * FROM dce_access_log ORDER BY event_at DESC LIMIT $1`, [limit]);
    res.json({ events: r.rows, count: r.rowCount });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /dce/access-log — badge swipe
dceRouter.post("/dce/access-log", async (req, res) => {
  const { badge_id, person_name, zone, direction, granted = true, deny_reason } = req.body;
  if (!badge_id || !zone || !direction) return res.status(400).json({ error: "badge_id, zone, direction required" });
  const tag = crta({ badge_id, zone, direction });
  try {
    // Basic tailgate detection: another entry in same zone within last 5 seconds
    const recent = await pool.query(`
      SELECT COUNT(*) AS cnt FROM dce_access_log
      WHERE zone=$1 AND direction='entry' AND granted=TRUE
      AND event_at > NOW()-INTERVAL '5 seconds'
    `, [zone]);
    const tailgate = Number(recent.rows[0]?.cnt) > 0 && direction === "entry";
    const r = await pool.query(`
      INSERT INTO dce_access_log (badge_id,person_name,zone,direction,granted,deny_reason,tailgate_flag,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [badge_id, person_name ?? "Unknown", zone, direction, granted, deny_reason, tailgate, tag]);
    res.status(201).json({ event: r.rows[0], tailgate_alert: tailgate });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /dce/rack-assets
dceRouter.get("/dce/rack-assets", async (req, res) => {
  try {
    const { rack_id } = req.query;
    const r = rack_id
      ? await pool.query(`SELECT * FROM dce_rack_assets WHERE rack_id=$1 ORDER BY rack_unit_start`, [rack_id])
      : await pool.query(`SELECT * FROM dce_rack_assets ORDER BY rack_id, rack_unit_start`);
    res.json({ assets: r.rows, count: r.rowCount });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /dce/sensors
dceRouter.get("/dce/sensors", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM dce_sensors ORDER BY alert_status DESC, zone`);
    const alerts = r.rows.filter(s => s.alert_status !== "normal");
    res.json({ sensors: r.rows, alerts, alert_count: alerts.length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /dce/sensors/:id/reading — DCEC update sensor reading
dceRouter.post("/dce/sensors/:id/reading", async (req, res) => {
  const { value } = req.body;
  if (value === undefined) return res.status(400).json({ error: "value required" });
  try {
    const s = await pool.query(`SELECT * FROM dce_sensors WHERE id=$1`, [req.params.id]);
    if (!s.rowCount) return res.status(404).json({ error: "Sensor not found" });
    const sensor = s.rows[0];
    const numVal = Number(value);
    const alertStatus = numVal >= Number(sensor.baseline_min) && numVal <= Number(sensor.baseline_max) ? "normal" : "alert";
    const tag = crta({ sensor_id: sensor.sensor_id, value });
    await pool.query(`UPDATE dce_sensors SET value=$1, alert_status=$2, crta_tag=$3, measured_at=NOW() WHERE id=$4`,
      [numVal, alertStatus, tag, req.params.id]);
    res.json({ sensor_id: sensor.sensor_id, value: numVal, alert_status: alertStatus, crta_tag: tag });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /dce/cameras
dceRouter.get("/dce/cameras", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM dce_cameras ORDER BY zone, camera_id`);
    const blind_spots = r.rows.filter(c => c.blind_spot);
    const offline = r.rows.filter(c => c.status === "offline");
    res.json({ cameras: r.rows, blind_spots, offline_count: offline.length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /dce/incidents
dceRouter.get("/dce/incidents", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM dce_incidents ORDER BY occurred_at DESC`);
    res.json({ incidents: r.rows, open_count: r.rows.filter(i => i.status === "open").length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /dce/incidents
dceRouter.post("/dce/incidents", async (req, res) => {
  const { incident_type, title, description, zone, severity = "medium" } = req.body;
  if (!incident_type || !title || !zone) return res.status(400).json({ error: "incident_type, title, zone required" });
  const tag = crta({ incident_type, title });
  try {
    const r = await pool.query(`
      INSERT INTO dce_incidents (incident_type,title,description,zone,severity,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING *
    `, [incident_type, title, description, zone, severity, tag]);
    res.status(201).json({ incident: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /dce/incidents/:id/resolve
dceRouter.post("/dce/incidents/:id/resolve", async (req, res) => {
  const { resolution_note, assigned_to } = req.body;
  const tag = crta({ incident_id: req.params.id, action: "resolve" });
  try {
    const r = await pool.query(`UPDATE dce_incidents SET status='resolved', resolution_note=$1,
      assigned_to=$2, resolved_at=NOW(), crta_tag=$3 WHERE id=$4 RETURNING *`,
      [resolution_note, assigned_to, tag, req.params.id]);
    res.json({ incident: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /dce/capacity — DCEJ capacity planning
dceRouter.get("/dce/capacity", async (req, res) => {
  try {
    const racks = await pool.query(`
      SELECT rack_id,
        SUM(rack_unit_count) AS used_u,
        SUM(power_draw_w) AS total_power_w,
        COUNT(*) AS device_count
      FROM dce_rack_assets GROUP BY rack_id ORDER BY rack_id
    `);
    const power = await pool.query(`
      SELECT zone, SUM(value) AS total_watts FROM dce_sensors
      WHERE sensor_type='power_draw' GROUP BY zone
    `);
    const tag = crta({ capacity: true });
    res.json({
      racks: racks.rows.map(r => ({
        ...r,
        total_u: 42,
        free_u: 42 - Number(r.used_u),
        power_headroom_w: 4000 - Number(r.total_power_w)
      })),
      power_by_zone: power.rows,
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /dce/compliance — DCEG environmental compliance
dceRouter.get("/dce/compliance", async (req, res) => {
  try {
    const alertSensors = await pool.query(`SELECT COUNT(*) AS cnt FROM dce_sensors WHERE alert_status='alert'`);
    const offlineCams = await pool.query(`SELECT COUNT(*) AS cnt FROM dce_cameras WHERE status='offline'`);
    const blindSpots = await pool.query(`SELECT COUNT(*) AS cnt FROM dce_cameras WHERE blind_spot=TRUE`);
    const openInc = await pool.query(`SELECT COUNT(*) AS cnt FROM dce_incidents WHERE status='open'`);
    const tag = crta({ compliance: "dce" });
    res.json({
      controls: [
        { id: "PE-2", title: "Physical Access Authorizations", status: "implemented", evidence: "dce_access_log" },
        { id: "PE-6", title: "Monitoring Physical Access", status: alertSensors.rows[0]?.cnt > 0 ? "partial" : "implemented", evidence: "dce_sensors+dce_cameras" },
        { id: "PE-14", title: "Environmental Controls", status: "implemented", evidence: "dce_sensors" },
        { id: "PE-20", title: "Asset Monitoring and Tracking", status: "implemented", evidence: "dce_rack_assets" },
      ],
      metrics: {
        alert_sensors: Number(alertSensors.rows[0]?.cnt),
        offline_cameras: Number(offlineCams.rows[0]?.cnt),
        blind_spots: Number(blindSpots.rows[0]?.cnt),
        open_incidents: Number(openInc.rows[0]?.cnt)
      },
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
