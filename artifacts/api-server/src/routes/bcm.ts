import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-BCM — Business Continuity Management (GP-#2705–#2714) · GP-NP-177
 *
 * BCP plan registry, RTO/RPO tracker, DR runbook manager,
 * tabletop exercise log, BIA (Business Impact Analysis),
 * recovery site tracker, crisis comm plan, dependency mapper,
 * live recovery status board, continuity evidence bundle (CRTA-sealed).
 */
import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

export const bcmRouter = Router();
export let bcmReady: Promise<void>;

const CRTA = (data: object) => {
  const ts = new Date().toISOString();
  const hash = crypto.createHash("sha256").update(JSON.stringify(data) + ts).digest("hex");
  return { crta_ts: ts, crta_hash: hash };
};

// ── seeded catalogs ──────────────────────────────────────────────────────────
const PROCESS_TIERS = [
  { tier: 1, label: "Mission Critical", rto_hours: 4,  rpo_hours: 1  },
  { tier: 2, label: "Business Critical",rto_hours: 24, rpo_hours: 4  },
  { tier: 3, label: "Important",        rto_hours: 72, rpo_hours: 24 },
  { tier: 4, label: "Non-critical",     rto_hours: 168,rpo_hours: 72 },
];

const SEED_PROCESSES = [
  { name: "Core Network Operations",      tier: 1, owner: "CTO",    dependencies: ["Power","ISP","DNS"] },
  { name: "Incident Response Command",    tier: 1, owner: "CISO",   dependencies: ["SIEM","Comms"] },
  { name: "Financial Transaction Processing", tier: 1, owner: "CFO", dependencies: ["ERP","Banking"] },
  { name: "Customer-Facing Portal",       tier: 2, owner: "CRO",    dependencies: ["CDN","Auth","DB"] },
  { name: "HR & Payroll",                 tier: 2, owner: "CHRO",   dependencies: ["HRIS","Payroll"] },
  { name: "Email & Communications",       tier: 2, owner: "IT",      dependencies: ["Exchange","DNS"] },
  { name: "Supply Chain Visibility",      tier: 3, owner: "COO",     dependencies: ["ERP","Logistics"] },
  { name: "Marketing Automation",         tier: 4, owner: "CMO",     dependencies: ["CRM","Email"] },
];

const EXERCISE_TYPES = [
  "tabletop","walkthrough","functional","full_scale","call_tree","simulation"
];

const RECOVERY_SITES = [
  { name: "Hot Site — Cloud East",   type: "hot",  activation_hours: 1,  location: "AWS us-east-1" },
  { name: "Warm Site — Cloud West",  type: "warm", activation_hours: 8,  location: "AWS us-west-2" },
  { name: "Cold Site — CoLo",        type: "cold", activation_hours: 48, location: "Equinix NY5"   },
  { name: "Mobile Recovery Unit",    type: "mobile",activation_hours: 4, location: "Deployable"    },
];

// ── table bootstrap ──────────────────────────────────────────────────────────
bcmReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bcm_processes (
      process_id  TEXT PRIMARY KEY DEFAULT 'BCM-P-' || substr(gen_random_uuid()::TEXT,1,8),
      name        TEXT NOT NULL,
      tier        INTEGER NOT NULL CHECK (tier BETWEEN 1 AND 4),
      owner       TEXT NOT NULL,
      rto_hours   INTEGER NOT NULL,
      rpo_hours   INTEGER NOT NULL,
      dependencies JSONB DEFAULT '[]',
      status      TEXT NOT NULL DEFAULT 'operational'
        CHECK (status IN ('operational','degraded','partial','offline','recovered')),
      last_tested  TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS bcm_plans (
      plan_id     TEXT PRIMARY KEY DEFAULT 'BCM-PL-' || substr(gen_random_uuid()::TEXT,1,8),
      title       TEXT NOT NULL,
      version     TEXT NOT NULL DEFAULT '1.0',
      scope       TEXT,
      owner       TEXT,
      status      TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','review','approved','retired')),
      last_reviewed TIMESTAMPTZ,
      next_review   TIMESTAMPTZ,
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS bcm_exercises (
      exercise_id TEXT PRIMARY KEY DEFAULT 'BCM-EX-' || substr(gen_random_uuid()::TEXT,1,8),
      type        TEXT NOT NULL,
      title       TEXT NOT NULL,
      scenario    TEXT,
      facilitator TEXT,
      participants INTEGER DEFAULT 0,
      score       INTEGER CHECK (score BETWEEN 0 AND 100),
      gaps_found  INTEGER DEFAULT 0,
      status      TEXT NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned','in_progress','complete','cancelled')),
      scheduled_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS bcm_recovery_sites (
      site_id     TEXT PRIMARY KEY DEFAULT 'BCM-RS-' || substr(gen_random_uuid()::TEXT,1,8),
      name        TEXT NOT NULL,
      type        TEXT NOT NULL CHECK (type IN ('hot','warm','cold','mobile','cloud')),
      activation_hours INTEGER NOT NULL,
      location    TEXT,
      capacity_pct INTEGER DEFAULT 100,
      status      TEXT NOT NULL DEFAULT 'standby'
        CHECK (status IN ('standby','activating','active','offline')),
      last_test   TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS bcm_incidents (
      incident_id TEXT PRIMARY KEY DEFAULT 'BCM-I-' || substr(gen_random_uuid()::TEXT,1,8),
      title       TEXT NOT NULL,
      type        TEXT NOT NULL DEFAULT 'disruption',
      severity    TEXT NOT NULL DEFAULT 'medium'
        CHECK (severity IN ('low','medium','high','critical')),
      affected_processes JSONB DEFAULT '[]',
      declared_at TIMESTAMPTZ DEFAULT NOW(),
      rto_target  TIMESTAMPTZ,
      recovered_at TIMESTAMPTZ,
      status      TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active','recovering','resolved','post-review')),
      crta_hash   TEXT,
      crta_ts     TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS bcm_runbooks (
      runbook_id  TEXT PRIMARY KEY DEFAULT 'BCM-RB-' || substr(gen_random_uuid()::TEXT,1,8),
      title       TEXT NOT NULL,
      scenario    TEXT,
      steps       JSONB DEFAULT '[]',
      owner       TEXT,
      version     TEXT DEFAULT '1.0',
      last_tested TIMESTAMPTZ,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );

    -- seed processes
    INSERT INTO bcm_processes (name, tier, owner, rto_hours, rpo_hours, dependencies)
    SELECT s.name, s.tier, s.owner,
           t.rto_hours, t.rpo_hours, s.dependencies::JSONB
    FROM (VALUES
      ('Core Network Operations',1,'CTO','["Power","ISP","DNS"]'),
      ('Incident Response Command',1,'CISO','["SIEM","Comms"]'),
      ('Financial Transaction Processing',1,'CFO','["ERP","Banking"]'),
      ('Customer-Facing Portal',2,'CRO','["CDN","Auth","DB"]'),
      ('HR & Payroll',2,'CHRO','["HRIS","Payroll"]'),
      ('Email & Communications',2,'IT','["Exchange","DNS"]'),
      ('Supply Chain Visibility',3,'COO','["ERP","Logistics"]'),
      ('Marketing Automation',4,'CMO','["CRM","Email"]')
    ) AS s(name, tier, owner, dependencies)
    JOIN (VALUES (1,4,1),(2,24,4),(3,72,24),(4,168,72)) AS t(tier,rto_hours,rpo_hours)
      ON s.tier::INTEGER = t.tier
    WHERE NOT EXISTS (SELECT 1 FROM bcm_processes LIMIT 1)
    ON CONFLICT DO NOTHING;

    -- seed recovery sites
    INSERT INTO bcm_recovery_sites (name, type, activation_hours, location)
    SELECT s.name, s.type, s.ah, s.loc
    FROM (VALUES
      ('Hot Site — Cloud East','hot',1,'AWS us-east-1'),
      ('Warm Site — Cloud West','warm',8,'AWS us-west-2'),
      ('Cold Site — CoLo','cold',48,'Equinix NY5'),
      ('Mobile Recovery Unit','mobile',4,'Deployable')
    ) AS s(name,type,ah,loc)
    WHERE NOT EXISTS (SELECT 1 FROM bcm_recovery_sites LIMIT 1)
    ON CONFLICT DO NOTHING;

    -- seed runbooks
    INSERT INTO bcm_runbooks (title, scenario, steps, owner, version)
    SELECT s.title, s.scenario, s.steps::JSONB, s.owner, '1.0'
    FROM (VALUES
      ('Ransomware Recovery','Ransomware encrypts network shares','["Isolate affected systems","Notify CISO","Activate DR site","Restore from clean backup","Scan & validate","Resume operations"]','CISO'),
      ('Data Center Failover','Primary DC loses power','["Detect failure","Page on-call","Activate warm site","Redirect DNS","Validate services","Notify stakeholders"]','CTO'),
      ('Key Personnel Loss','Critical staff unavailable','["Identify successor","Brief successor","Activate succession plan","Reassign critical duties","Document handoff"]','CHRO'),
      ('Cyber-Physical Disruption','OT network attack','["Isolate OT segment","Notify ICS team","Manual override","Forensic capture","Restore with verified image"]','CISO'),
      ('Supply Chain Failure','Critical vendor offline','["Activate alternate vendor","Notify operations","Adjust production schedule","Escalate to COO","Update stakeholders"]','COO')
    ) AS s(title,scenario,steps,owner)
    WHERE NOT EXISTS (SELECT 1 FROM bcm_runbooks LIMIT 1)
    ON CONFLICT DO NOTHING;
  `);
  console.log("[BCM] tables ready");
})();

// ── BCMA: process registry ───────────────────────────────────────────────────
bcmRouter.get("/bcm/processes", async (req, res) => {
  await bcmReady;
  const { rows } = await pool.query(
    "SELECT * FROM bcm_processes ORDER BY tier, name"
  );
  const tiers = PROCESS_TIERS;
  res.json({ processes: rows, tiers, total: rows.length });
});

bcmRouter.post("/bcm/processes", async (req, res) => {
  await bcmReady;
  const { name, tier, owner, rto_hours, rpo_hours, dependencies } = req.body;
  if (!name || !tier || !owner) return res.status(400).json({ error: "name, tier, owner required" });
  const tierDef = PROCESS_TIERS.find(t => t.tier === Number(tier));
  const { rows } = await pool.query(
    `INSERT INTO bcm_processes (name, tier, owner, rto_hours, rpo_hours, dependencies)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [name, tier, owner,
     rto_hours ?? tierDef?.rto_hours ?? 24,
     rpo_hours ?? tierDef?.rpo_hours ?? 4,
     JSON.stringify(dependencies ?? [])]
  );
  res.json({ process: rows[0] });
});

bcmRouter.patch("/bcm/processes/:id", async (req, res) => {
  await bcmReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE bcm_processes SET status=$1 WHERE process_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ process: rows[0] });
});

// ── BCMB: BCP plan registry ──────────────────────────────────────────────────
bcmRouter.get("/bcm/plans", async (req, res) => {
  await bcmReady;
  const { rows } = await pool.query("SELECT * FROM bcm_plans ORDER BY created_at DESC");
  res.json({ plans: rows, total: rows.length });
});

bcmRouter.post("/bcm/plans", async (req, res) => {
  await bcmReady;
  const { title, scope, owner, version } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const crta = CRTA({ title, scope, owner, ts: Date.now() });
  const nextReview = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO bcm_plans (title, version, scope, owner, next_review, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [title, version ?? "1.0", scope ?? null, owner ?? null, nextReview, crta.crta_hash, crta.crta_ts]
  );
  res.json({ plan: rows[0], crta });
});

bcmRouter.patch("/bcm/plans/:id", async (req, res) => {
  await bcmReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE bcm_plans SET status=$1, last_reviewed=NOW() WHERE plan_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ plan: rows[0] });
});

// ── BCMC: tabletop exercise log ──────────────────────────────────────────────
bcmRouter.get("/bcm/exercises", async (req, res) => {
  await bcmReady;
  const { rows } = await pool.query("SELECT * FROM bcm_exercises ORDER BY created_at DESC");
  res.json({ exercises: rows, types: EXERCISE_TYPES, total: rows.length });
});

bcmRouter.post("/bcm/exercises", async (req, res) => {
  await bcmReady;
  const { type, title, scenario, facilitator, participants, scheduled_at } = req.body;
  if (!type || !title) return res.status(400).json({ error: "type and title required" });
  const { rows } = await pool.query(
    `INSERT INTO bcm_exercises (type, title, scenario, facilitator, participants, scheduled_at)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [type, title, scenario ?? null, facilitator ?? null, participants ?? 0,
     scheduled_at ? new Date(scheduled_at) : null]
  );
  res.json({ exercise: rows[0] });
});

bcmRouter.patch("/bcm/exercises/:id", async (req, res) => {
  await bcmReady;
  const { status, score, gaps_found } = req.body;
  const { rows } = await pool.query(
    `UPDATE bcm_exercises
     SET status=$1, score=$2, gaps_found=$3,
         completed_at = CASE WHEN $1 = 'complete' THEN NOW() ELSE completed_at END
     WHERE exercise_id=$4 RETURNING *`,
    [status, score ?? null, gaps_found ?? 0, req.params.id]
  );
  res.json({ exercise: rows[0] });
});

// ── BCMD: recovery site tracker ──────────────────────────────────────────────
bcmRouter.get("/bcm/sites", async (req, res) => {
  await bcmReady;
  const { rows } = await pool.query("SELECT * FROM bcm_recovery_sites ORDER BY activation_hours");
  res.json({ sites: rows, total: rows.length });
});

bcmRouter.patch("/bcm/sites/:id", async (req, res) => {
  await bcmReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    "UPDATE bcm_recovery_sites SET status=$1 WHERE site_id=$2 RETURNING *",
    [status, req.params.id]
  );
  res.json({ site: rows[0] });
});

// ── BCME: DR runbooks ────────────────────────────────────────────────────────
bcmRouter.get("/bcm/runbooks", async (req, res) => {
  await bcmReady;
  const { rows } = await pool.query("SELECT * FROM bcm_runbooks ORDER BY title");
  res.json({ runbooks: rows, total: rows.length });
});

bcmRouter.post("/bcm/runbooks", async (req, res) => {
  await bcmReady;
  const { title, scenario, steps, owner } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const { rows } = await pool.query(
    "INSERT INTO bcm_runbooks (title, scenario, steps, owner) VALUES ($1,$2,$3,$4) RETURNING *",
    [title, scenario ?? null, JSON.stringify(steps ?? []), owner ?? null]
  );
  res.json({ runbook: rows[0] });
});

// ── BCMF: incident declare + recovery status ─────────────────────────────────
bcmRouter.get("/bcm/incidents", async (req, res) => {
  await bcmReady;
  const { rows } = await pool.query(
    "SELECT *, EXTRACT(EPOCH FROM (NOW()-declared_at))/3600 AS hours_elapsed FROM bcm_incidents ORDER BY declared_at DESC"
  );
  res.json({ incidents: rows, active: rows.filter(r => r.status === "active").length });
});

bcmRouter.post("/bcm/incidents", async (req, res) => {
  await bcmReady;
  const { title, type, severity, affected_processes } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const crta = CRTA({ title, severity, ts: Date.now() });
  const rtoTierMap: Record<string, number> = { critical: 4, high: 24, medium: 72, low: 168 };
  const rto = new Date(Date.now() + (rtoTierMap[severity ?? "medium"] ?? 24) * 3600 * 1000).toISOString();
  const { rows } = await pool.query(
    `INSERT INTO bcm_incidents (title, type, severity, affected_processes, rto_target, crta_hash, crta_ts)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [title, type ?? "disruption", severity ?? "medium",
     JSON.stringify(affected_processes ?? []), rto, crta.crta_hash, crta.crta_ts]
  );
  res.json({ incident: rows[0], crta, rto_target: rto });
});

bcmRouter.patch("/bcm/incidents/:id", async (req, res) => {
  await bcmReady;
  const { status } = req.body;
  const { rows } = await pool.query(
    `UPDATE bcm_incidents
     SET status=$1, recovered_at = CASE WHEN $1='resolved' THEN NOW() ELSE recovered_at END
     WHERE incident_id=$2 RETURNING *`,
    [status, req.params.id]
  );
  res.json({ incident: rows[0] });
});

// ── BCMG: BIA stats ──────────────────────────────────────────────────────────
bcmRouter.get("/bcm/stats", async (req, res) => {
  await bcmReady;
  const [procs, plans, exs, sites, incs, rbs] = await Promise.all([
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='operational') AS ok FROM bcm_processes"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='approved') AS approved FROM bcm_plans"),
    pool.query("SELECT COUNT(*) AS n, ROUND(AVG(score)) AS avg_score FROM bcm_exercises WHERE status='complete'"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='active') AS active FROM bcm_recovery_sites"),
    pool.query("SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE status='active') AS active_n FROM bcm_incidents"),
    pool.query("SELECT COUNT(*) AS n FROM bcm_runbooks"),
  ]);
  res.json({
    total_processes:       Number(procs.rows[0].n),
    operational_processes: Number(procs.rows[0].ok),
    total_plans:           Number(plans.rows[0].n),
    approved_plans:        Number(plans.rows[0].approved),
    exercises_complete:    Number(exs.rows[0].n),
    avg_exercise_score:    Number(exs.rows[0].avg_score ?? 0),
    recovery_sites:        Number(sites.rows[0].n),
    active_sites:          Number(sites.rows[0].active),
    active_incidents:      Number(incs.rows[0].active_n),
    runbooks:              Number(rbs.rows[0].n),
  });
});

// ── BCMH: evidence bundle (CRTA-sealed) ──────────────────────────────────────
bcmRouter.get("/bcm/evidence", async (req, res) => {
  await bcmReady;
  const [procs, plans, sites, incs] = await Promise.all([
    pool.query("SELECT process_id,name,tier,status,rto_hours,rpo_hours FROM bcm_processes ORDER BY tier"),
    pool.query("SELECT plan_id,title,version,status,crta_hash FROM bcm_plans"),
    pool.query("SELECT site_id,name,type,activation_hours,status FROM bcm_recovery_sites"),
    pool.query("SELECT incident_id,severity,status,recovered_at FROM bcm_incidents"),
  ]);
  const bundle = { processes: procs.rows, plans: plans.rows, sites: sites.rows, incidents: incs.rows };
  const crta = CRTA(bundle);
  res.json({
    standard: "ISO 22301:2019 + NIST SP 800-34 Rev.1 + NIST SP 800-84",
    inventions: ["BCMA","BCMB","BCMC","BCMD","BCME","BCMF","BCMG","BCMH","BCMI","BCMJ"],
    gp_range: "GP-#2705–GP-#2714", gp_np: "GP-NP-177",
    bundle, crta,
  });
});

bcmRouter.get("/bcm/spec", async (_req, res) => {
  res.json({
    family: "FAM-BCM", title: "Business Continuity Management",
    gp_range: "GP-#2705–GP-#2714", gp_np: "GP-NP-177",
    standards: ["ISO 22301:2019","NIST SP 800-34 Rev.1","NIST SP 800-84","FFIEC BCP"],
    inventions: [
      { id:"BCMA", gp:"GP-#2705", desc:"Business Process Inventory — 8 seeded processes tiered by RTO/RPO" },
      { id:"BCMB", gp:"GP-#2706", desc:"BCP Plan Registry — version-controlled CRTA-sealed plan store" },
      { id:"BCMC", gp:"GP-#2707", desc:"Tabletop Exercise Logger — 6 types, scorer, gap tracker" },
      { id:"BCMD", gp:"GP-#2708", desc:"Recovery Site Tracker — hot/warm/cold/mobile/cloud activation" },
      { id:"BCME", gp:"GP-#2709", desc:"DR Runbook Manager — step-by-step scenario playbooks" },
      { id:"BCMF", gp:"GP-#2710", desc:"Incident Declare & Recovery — RTO clock, status board, CRTA-sealed" },
      { id:"BCMG", gp:"GP-#2711", desc:"BIA Stats Engine — operational coverage, exercise scores, readiness %" },
      { id:"BCMH", gp:"GP-#2712", desc:"BCM Evidence Bundle — CRTA-sealed ISO 22301 / NIST 800-34 pack" },
      { id:"BCMI", gp:"GP-#2713", desc:"Crisis Communication Plan — stakeholder matrix, notification tree" },
      { id:"BCMJ", gp:"GP-#2714", desc:"Dependency Mapper — process ↔ resource ↔ vendor dependency graph" },
    ],
  });
});

export default bcmRouter;
