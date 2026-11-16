import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-BCR — Business Continuity & Recovery  (GP-#2925–#2934, GP-NP-199)
 * BCRA Business Impact Analysis · BCRB RTO/RPO Tracker · BCRC Plan Version Control
 * BCRD Crisis Communication Hub · BCRE Dependency Map · BCRF Backup Verification Chain
 * BCRG Tabletop Exercise Manager · BCRH Drill Scheduler · BCRI Continuity Metrics
 * BCRJ Executive Brief
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const bcrRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload) + Date.now()).digest("hex");
}

export const bcrReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bcr_bia_processes (
      id            SERIAL PRIMARY KEY,
      process_id    TEXT NOT NULL UNIQUE DEFAULT 'BIA-'||substr(md5(random()::TEXT),1,8),
      name          TEXT NOT NULL,
      department    TEXT NOT NULL,
      criticality   TEXT NOT NULL DEFAULT 'medium' CHECK (criticality IN ('critical','high','medium','low')),
      rto_hours     INT NOT NULL DEFAULT 24,
      rpo_hours     INT NOT NULL DEFAULT 4,
      mtpd_hours    INT NOT NULL DEFAULT 72,
      dependencies  JSONB DEFAULT '[]',
      annual_revenue_impact NUMERIC(14,2) DEFAULT 0,
      crta_tag      TEXT NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS bcr_bia_crit ON bcr_bia_processes(criticality)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS bcr_plans (
      id            SERIAL PRIMARY KEY,
      plan_id       TEXT NOT NULL UNIQUE DEFAULT 'BCP-'||substr(md5(random()::TEXT),1,8),
      title         TEXT NOT NULL,
      scope         TEXT NOT NULL,
      version       TEXT NOT NULL DEFAULT '1.0',
      status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','approved','retired')),
      owner         TEXT NOT NULL,
      approved_by   TEXT,
      approved_at   TIMESTAMPTZ,
      last_tested   DATE,
      test_result   TEXT,
      crta_tag      TEXT NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS bcr_exercises (
      id            SERIAL PRIMARY KEY,
      exercise_id   TEXT NOT NULL UNIQUE DEFAULT 'EX-'||substr(md5(random()::TEXT),1,8),
      title         TEXT NOT NULL,
      exercise_type TEXT NOT NULL DEFAULT 'tabletop',
      scenario      TEXT NOT NULL,
      scheduled_at  TIMESTAMPTZ,
      completed_at  TIMESTAMPTZ,
      participants  JSONB DEFAULT '[]',
      findings      JSONB DEFAULT '[]',
      pass_rate     NUMERIC(5,2),
      status        TEXT NOT NULL DEFAULT 'planned',
      crta_tag      TEXT NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS bcr_backup_verifications (
      id            SERIAL PRIMARY KEY,
      system_name   TEXT NOT NULL,
      backup_type   TEXT NOT NULL DEFAULT 'full',
      verified_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      size_gb       NUMERIC(10,2),
      duration_min  INT,
      restore_tested BOOLEAN NOT NULL DEFAULT FALSE,
      restore_rto_min INT,
      status        TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified','failed','partial')),
      crta_tag      TEXT NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS bcr_crisis_comms (
      id            SERIAL PRIMARY KEY,
      incident_id   TEXT NOT NULL DEFAULT 'INC-'||substr(md5(random()::TEXT),1,8),
      title         TEXT NOT NULL,
      severity      TEXT NOT NULL DEFAULT 'medium',
      stakeholders  JSONB DEFAULT '[]',
      messages_sent INT NOT NULL DEFAULT 0,
      status        TEXT NOT NULL DEFAULT 'active',
      crta_tag      TEXT NOT NULL,
      opened_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      closed_at     TIMESTAMPTZ
    )
  `);

  // Seed BIA processes
  const processes = [
    { name: "Order Processing", dept: "Operations", crit: "critical", rto: 4, rpo: 1, rev: 250000 },
    { name: "Payment Processing", dept: "Finance", crit: "critical", rto: 2, rpo: 0, rev: 500000 },
    { name: "Customer Portal", dept: "IT", crit: "high", rto: 8, rpo: 4, rev: 120000 },
    { name: "HR Systems", dept: "HR", crit: "medium", rto: 24, rpo: 8, rev: 15000 },
    { name: "Email Services", dept: "IT", crit: "high", rto: 4, rpo: 1, rev: 80000 },
  ];
  for (const p of processes) {
    await pool.query(
      `INSERT INTO bcr_bia_processes (name, department, criticality, rto_hours, rpo_hours, annual_revenue_impact, crta_tag)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
      [p.name, p.dept, p.crit, p.rto, p.rpo, p.rev, crta({ bia: p.name })]
    );
  }

  // Seed BCP
  await pool.query(
    `INSERT INTO bcr_plans (title, scope, version, status, owner, crta_tag)
     VALUES ('Enterprise Business Continuity Plan','All critical business processes','2.1','approved','CISO',
      $1) ON CONFLICT DO NOTHING`,
    [crta({ plan: "enterprise-bcp" })]
  );

  // Seed backup verifications
  const systems = ["ERP Database", "CRM Database", "File Server", "Email Server", "Config Repository"];
  for (const sys of systems) {
    await pool.query(
      `INSERT INTO bcr_backup_verifications (system_name, backup_type, size_gb, duration_min, restore_tested, restore_rto_min, status, crta_tag)
       VALUES ($1,'full',$2,$3,TRUE,$4,'verified',$5)`,
      [sys, Math.round(50 + Math.random() * 500), Math.round(30 + Math.random() * 120),
       Math.round(45 + Math.random() * 180), crta({ backup: sys })]
    );
  }
})();

// BCRA — BIA
bcrRouter.get("/bcr/bia", async (_req, res) => {
  await bcrReady;
  const r = await pool.query(`SELECT * FROM bcr_bia_processes ORDER BY CASE criticality WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END`);
  res.json({ processes: r.rows, crta_tag: crta({ count: r.rowCount }) });
});

bcrRouter.post("/bcr/bia", async (req, res) => {
  await bcrReady;
  const { name, department, criticality, rto_hours, rpo_hours, mtpd_hours, dependencies, annual_revenue_impact } = req.body;
  if (!name || !department) return res.status(400).json({ error: "name, department required" });
  const tag = crta({ name, department, criticality });
  const r = await pool.query(
    `INSERT INTO bcr_bia_processes (name, department, criticality, rto_hours, rpo_hours, mtpd_hours, dependencies, annual_revenue_impact, crta_tag)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [name, department, criticality ?? "medium", rto_hours ?? 24, rpo_hours ?? 4, mtpd_hours ?? 72,
     JSON.stringify(dependencies ?? []), annual_revenue_impact ?? 0, tag]
  );
  res.json({ process: r.rows[0], crta_tag: tag });
});

// BCRB — RTO/RPO Summary
bcrRouter.get("/bcr/rto-rpo", async (_req, res) => {
  await bcrReady;
  const r = await pool.query(`
    SELECT criticality, AVG(rto_hours) as avg_rto, MIN(rto_hours) as min_rto,
           AVG(rpo_hours) as avg_rpo, COUNT(*) as process_count
    FROM bcr_bia_processes GROUP BY criticality
    ORDER BY CASE criticality WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END
  `);
  res.json({ rto_rpo_by_criticality: r.rows, crta_tag: crta({ summary: "rto-rpo" }) });
});

// BCRC — Plans
bcrRouter.get("/bcr/plans", async (_req, res) => {
  await bcrReady;
  const r = await pool.query(`SELECT * FROM bcr_plans ORDER BY created_at DESC`);
  res.json({ plans: r.rows, crta_tag: crta({ count: r.rowCount }) });
});

bcrRouter.post("/bcr/plans", async (req, res) => {
  await bcrReady;
  const { title, scope, version, owner } = req.body;
  if (!title || !scope || !owner) return res.status(400).json({ error: "title, scope, owner required" });
  const tag = crta({ title, version, owner });
  const r = await pool.query(
    `INSERT INTO bcr_plans (title, scope, version, owner, crta_tag) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [title, scope, version ?? "1.0", owner, tag]
  );
  res.json({ plan: r.rows[0], crta_tag: tag });
});

bcrRouter.patch("/bcr/plans/:id/approve", async (req, res) => {
  await bcrReady;
  const { approved_by } = req.body;
  const tag = crta({ plan_id: req.params.id, approved_by, action: "approve" });
  const r = await pool.query(
    `UPDATE bcr_plans SET status='approved', approved_by=$1, approved_at=NOW(), crta_tag=$2 WHERE id=$3 RETURNING *`,
    [approved_by ?? "System", tag, req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: "Plan not found" });
  res.json({ plan: r.rows[0], crta_tag: tag });
});

// BCRD — Crisis Comms
bcrRouter.get("/bcr/crisis-comms", async (_req, res) => {
  await bcrReady;
  const r = await pool.query(`SELECT * FROM bcr_crisis_comms ORDER BY opened_at DESC LIMIT 20`);
  res.json({ incidents: r.rows, crta_tag: crta({ count: r.rowCount }) });
});

bcrRouter.post("/bcr/crisis-comms", async (req, res) => {
  await bcrReady;
  const { title, severity, stakeholders } = req.body;
  if (!title) return res.status(400).json({ error: "title required" });
  const tag = crta({ title, severity });
  const r = await pool.query(
    `INSERT INTO bcr_crisis_comms (title, severity, stakeholders, crta_tag) VALUES ($1,$2,$3,$4) RETURNING *`,
    [title, severity ?? "medium", JSON.stringify(stakeholders ?? []), tag]
  );
  res.json({ incident: r.rows[0], crta_tag: tag });
});

// BCRF — Backup Verification Chain
bcrRouter.get("/bcr/backup-verifications", async (_req, res) => {
  await bcrReady;
  const r = await pool.query(`SELECT * FROM bcr_backup_verifications ORDER BY verified_at DESC`);
  const failed = r.rows.filter((b: any) => b.status === "failed").length;
  const tag = crta({ backup_status: { total: r.rowCount, failed } });
  res.json({ verifications: r.rows, summary: { total: r.rowCount, failed }, crta_tag: tag });
});

bcrRouter.post("/bcr/backup-verifications", async (req, res) => {
  await bcrReady;
  const { system_name, backup_type, size_gb, duration_min, restore_tested, restore_rto_min, status } = req.body;
  if (!system_name) return res.status(400).json({ error: "system_name required" });
  const tag = crta({ system: system_name, status, ts: new Date().toISOString() });
  const r = await pool.query(
    `INSERT INTO bcr_backup_verifications (system_name, backup_type, size_gb, duration_min, restore_tested, restore_rto_min, status, crta_tag)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [system_name, backup_type ?? "full", size_gb ?? null, duration_min ?? null,
     restore_tested ?? false, restore_rto_min ?? null, status ?? "verified", tag]
  );
  res.json({ verification: r.rows[0], crta_tag: tag });
});

// BCRG — Tabletop Exercises
bcrRouter.get("/bcr/exercises", async (_req, res) => {
  await bcrReady;
  const r = await pool.query(`SELECT * FROM bcr_exercises ORDER BY scheduled_at DESC LIMIT 50`);
  res.json({ exercises: r.rows, crta_tag: crta({ count: r.rowCount }) });
});

bcrRouter.post("/bcr/exercises", async (req, res) => {
  await bcrReady;
  const { title, exercise_type, scenario, scheduled_at, participants } = req.body;
  if (!title || !scenario) return res.status(400).json({ error: "title, scenario required" });
  const tag = crta({ title, exercise_type, scheduled_at });
  const r = await pool.query(
    `INSERT INTO bcr_exercises (title, exercise_type, scenario, scheduled_at, participants, crta_tag)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [title, exercise_type ?? "tabletop", scenario, scheduled_at ?? null, JSON.stringify(participants ?? []), tag]
  );
  res.json({ exercise: r.rows[0], crta_tag: tag });
});

bcrRouter.patch("/bcr/exercises/:id/complete", async (req, res) => {
  await bcrReady;
  const { findings, pass_rate } = req.body;
  const tag = crta({ exercise_id: req.params.id, findings, pass_rate });
  const r = await pool.query(
    `UPDATE bcr_exercises SET status='completed', completed_at=NOW(), findings=$1, pass_rate=$2, crta_tag=$3 WHERE id=$4 RETURNING *`,
    [JSON.stringify(findings ?? []), pass_rate ?? null, tag, req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: "Exercise not found" });
  res.json({ exercise: r.rows[0], crta_tag: tag });
});

// BCRI — Continuity Metrics
bcrRouter.get("/bcr/metrics", async (_req, res) => {
  await bcrReady;
  const [bia, plans, exercises, backups] = await Promise.all([
    pool.query(`SELECT criticality, COUNT(*) as cnt FROM bcr_bia_processes GROUP BY criticality`),
    pool.query(`SELECT status, COUNT(*) as cnt FROM bcr_plans GROUP BY status`),
    pool.query(`SELECT status, COUNT(*) as cnt FROM bcr_exercises GROUP BY status`),
    pool.query(`SELECT status, COUNT(*) as cnt FROM bcr_backup_verifications GROUP BY status`),
  ]);
  const biaCrit = Object.fromEntries(bia.rows.map((r: any) => [r.criticality, Number(r.cnt)]));
  const planStatus = Object.fromEntries(plans.rows.map((r: any) => [r.status, Number(r.cnt)]));
  const exerciseStatus = Object.fromEntries(exercises.rows.map((r: any) => [r.status, Number(r.cnt)]));
  const backupStatus = Object.fromEntries(backups.rows.map((r: any) => [r.status, Number(r.cnt)]));
  const tag = crta({ metrics: "bcr", ts: new Date().toISOString() });
  res.json({ bia_by_criticality: biaCrit, plan_status: planStatus, exercise_status: exerciseStatus, backup_status: backupStatus, crta_tag: tag });
});

// BCRJ — Executive Brief
bcrRouter.get("/bcr/exec-brief", async (_req, res) => {
  await bcrReady;
  const [bia, plans, backups] = await Promise.all([
    pool.query(`SELECT COUNT(*) as cnt FROM bcr_bia_processes WHERE criticality='critical'`),
    pool.query(`SELECT status, COUNT(*) as cnt FROM bcr_plans GROUP BY status`),
    pool.query(`SELECT COUNT(*) as cnt FROM bcr_backup_verifications WHERE status='failed' AND verified_at > NOW()-interval '7 days'`),
  ]);
  const planMap = Object.fromEntries(plans.rows.map((r: any) => [r.status, Number(r.cnt)]));
  const tag = crta({ brief: "bcr-exec", ts: new Date().toISOString() });
  res.json({
    brief: {
      critical_processes: Number(bia.rows[0]?.cnt ?? 0),
      approved_plans: planMap["approved"] ?? 0,
      plans_under_review: planMap["review"] ?? 0,
      backup_failures_7d: Number(backups.rows[0]?.cnt ?? 0),
      overall_posture: (planMap["approved"] ?? 0) > 0 ? "Maintained" : "Needs Attention",
      recommendations: [
        "Schedule annual tabletop exercise for critical processes",
        "Validate RTO/RPO objectives against updated technology landscape",
        "Confirm all backup verifications include restore testing",
      ],
      crta_tag: tag,
    },
  });
});
