import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-AIR — AI Risk Governance  (GP-#2875–#2884, GP-NP-194)
 * AIRA Model Inventory · AIRB Bias Audit Engine · AIRC Explainability Gate
 * AIRD Data Lineage Tracker · AIRE Hallucination Monitor · AIRF Regulatory Mapper
 * AIRG AI Incident Log · AIRH Governance Scorecard · AIRI Ethics Review Board
 * AIRJ Sovereign AI Deployment Seal
 */
import { Router } from "express";
import crypto from "crypto";
import { pool } from "@workspace/db";

export const airRouter = Router();

function crta(payload: object): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload) + Date.now()).digest("hex");
}

export const airReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS air_models (
      id              SERIAL PRIMARY KEY,
      model_id        TEXT NOT NULL UNIQUE,
      name            TEXT NOT NULL,
      version         TEXT NOT NULL DEFAULT '1.0',
      vendor          TEXT,
      model_type      TEXT NOT NULL,
      use_case        TEXT NOT NULL,
      risk_tier       TEXT NOT NULL DEFAULT 'medium',
      deployment_env  TEXT NOT NULL DEFAULT 'production',
      status          TEXT NOT NULL DEFAULT 'active',
      bias_score      NUMERIC(5,2),
      explainability  TEXT NOT NULL DEFAULT 'partial',
      data_sources    JSONB DEFAULT '[]',
      regulations     JSONB DEFAULT '[]',
      crta_tag        TEXT NOT NULL,
      deployed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_audited    TIMESTAMPTZ
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS air_model_risk ON air_models(risk_tier)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS air_model_status ON air_models(status)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS air_bias_audits (
      id            SERIAL PRIMARY KEY,
      model_id      TEXT NOT NULL REFERENCES air_models(model_id),
      audit_type    TEXT NOT NULL,
      metric        TEXT NOT NULL,
      group_tested  TEXT NOT NULL,
      score         NUMERIC(5,4) NOT NULL,
      threshold     NUMERIC(5,4) NOT NULL DEFAULT 0.8,
      passed        BOOLEAN NOT NULL,
      remediation   TEXT,
      crta_tag      TEXT NOT NULL,
      audited_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS air_bias_model ON air_bias_audits(model_id)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS air_hallucination_log (
      id            SERIAL PRIMARY KEY,
      model_id      TEXT NOT NULL REFERENCES air_models(model_id),
      prompt_hash   TEXT NOT NULL,
      output_hash   TEXT NOT NULL,
      hallucination BOOLEAN NOT NULL,
      confidence    NUMERIC(5,4),
      category      TEXT,
      severity      TEXT NOT NULL DEFAULT 'low',
      reviewed      BOOLEAN NOT NULL DEFAULT FALSE,
      crta_tag      TEXT NOT NULL,
      logged_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS air_hall_model ON air_hallucination_log(model_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS air_hall_flag ON air_hallucination_log(hallucination)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS air_incidents (
      id            SERIAL PRIMARY KEY,
      model_id      TEXT NOT NULL REFERENCES air_models(model_id),
      incident_type TEXT NOT NULL,
      title         TEXT NOT NULL,
      description   TEXT NOT NULL,
      severity      TEXT NOT NULL DEFAULT 'medium',
      impact        TEXT,
      root_cause    TEXT,
      status        TEXT NOT NULL DEFAULT 'open',
      crta_tag      TEXT NOT NULL,
      occurred_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at   TIMESTAMPTZ
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS air_ethics_reviews (
      id             SERIAL PRIMARY KEY,
      model_id       TEXT NOT NULL REFERENCES air_models(model_id),
      reviewer       TEXT NOT NULL,
      framework      TEXT NOT NULL DEFAULT 'EU_AI_Act',
      decision       TEXT NOT NULL DEFAULT 'pending',
      risk_rating    TEXT,
      conditions     TEXT,
      next_review_at TIMESTAMPTZ,
      crta_tag       TEXT NOT NULL,
      reviewed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Seed models
  await pool.query(`
    INSERT INTO air_models (model_id,name,version,vendor,model_type,use_case,risk_tier,deployment_env,bias_score,regulations,crta_tag)
    SELECT s.mid,s.nm,s.ver,s.vnd,s.mtype,s.uc,s.rtier,s.env,s.bs::NUMERIC,s.regs::JSONB,md5(s.mid||'air')
    FROM (VALUES
      ('MDL-001','GP Legal Verify LLM','2.1','OpenAI','llm','Legal document verification','high','production','0.12','["EU_AI_Act","NIST_AI_RMF","ISO_42001"]'),
      ('MDL-002','Threat Intelligence Classifier','1.5','Internal','classifier','Threat actor classification','high','production','0.08','["NIST_AI_RMF","CMMC"]'),
      ('MDL-003','Resume Screening Model','3.0','Internal','classifier','Candidate screening','critical','production','0.22','["EEOC","EU_AI_Act","NIST_AI_RMF"]'),
      ('MDL-004','KRI Predictive Scorer','1.0','Internal','regression','Security risk forecasting','medium','production','0.05','["NIST_AI_RMF"]'),
      ('MDL-005','GP Chat Assistant','4.0','Anthropic','llm','Customer support','low','production','0.09','["EU_AI_Act"]')
    ) AS s(mid,nm,ver,vnd,mtype,uc,rtier,env,bs,regs)
    WHERE NOT EXISTS (SELECT 1 FROM air_models LIMIT 1)
    ON CONFLICT (model_id) DO NOTHING
  `);

  // Seed bias audits
  await pool.query(`
    INSERT INTO air_bias_audits (model_id,audit_type,metric,group_tested,score,threshold,passed,remediation,crta_tag)
    SELECT s.mid,s.atype,s.metric,s.grp,s.score::NUMERIC,s.thr::NUMERIC,s.pass::BOOLEAN,s.rem,md5(s.mid||s.metric||s.grp||'air-bias')
    FROM (VALUES
      ('MDL-003','demographic_parity','approval_rate','gender','0.7800','0.8000','false','Retrain with balanced gender samples'),
      ('MDL-003','equalized_odds','false_positive_rate','race','0.8500','0.8000','true',NULL),
      ('MDL-001','calibration','confidence_accuracy','domain_legal','0.9100','0.8500','true',NULL),
      ('MDL-002','individual_fairness','rank_consistency','threat_origin','0.8800','0.8000','true',NULL)
    ) AS s(mid,atype,metric,grp,score,thr,pass,rem)
    WHERE NOT EXISTS (SELECT 1 FROM air_bias_audits LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  // Seed incidents
  await pool.query(`
    INSERT INTO air_incidents (model_id,incident_type,title,description,severity,status,crta_tag)
    SELECT s.mid,s.itype,s.ttl,s.dsc,s.sev,s.sts,md5(s.ttl||'air-inc')
    FROM (VALUES
      ('MDL-003','bias_detection','Resume model rejected female candidates at 22% higher rate',
       'Bias audit detected statistically significant gender disparity in approval rates',
       'critical','open'),
      ('MDL-001','hallucination','LLM cited non-existent case law in legal brief',
       'Model cited Smith v. Jones 2019 which does not exist in any legal database',
       'high','resolved'),
      ('MDL-002','accuracy_drift','Threat classifier accuracy dropped from 94% to 78%',
       'Model performance degraded after new threat actor TTPs emerged not in training data',
       'medium','open')
    ) AS s(mid,itype,ttl,dsc,sev,sts)
    WHERE NOT EXISTS (SELECT 1 FROM air_incidents LIMIT 1)
    ON CONFLICT DO NOTHING
  `);

  console.log("[AIR] tables ready");
})().catch(e => console.error("[AIR] bootstrap error:", e));

// GET /air/models
airRouter.get("/air/models", async (req, res) => {
  try {
    const r = await pool.query(`SELECT * FROM air_models ORDER BY risk_tier DESC, name`);
    res.json({ models: r.rows, high_risk_count: r.rows.filter(m => m.risk_tier === "high" || m.risk_tier === "critical").length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /air/models/:id
airRouter.get("/air/models/:id", async (req, res) => {
  try {
    const m = await pool.query(`SELECT * FROM air_models WHERE model_id=$1`, [req.params.id]);
    if (!m.rowCount) return res.status(404).json({ error: "Model not found" });
    const bias = await pool.query(`SELECT * FROM air_bias_audits WHERE model_id=$1 ORDER BY audited_at DESC`, [req.params.id]);
    const hall = await pool.query(`SELECT COUNT(*) AS cnt, SUM(CASE WHEN hallucination THEN 1 ELSE 0 END) AS hall_cnt FROM air_hallucination_log WHERE model_id=$1`, [req.params.id]);
    const inc = await pool.query(`SELECT * FROM air_incidents WHERE model_id=$1 AND status='open'`, [req.params.id]);
    res.json({
      model: m.rows[0],
      bias_audits: bias.rows,
      hallucination_stats: hall.rows[0],
      open_incidents: inc.rows
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /air/bias-audits
airRouter.get("/air/bias-audits", async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT ab.*, am.name AS model_name, am.use_case
      FROM air_bias_audits ab JOIN air_models am ON am.model_id=ab.model_id
      ORDER BY ab.passed ASC, ab.audited_at DESC
    `);
    res.json({ audits: r.rows, failed_count: r.rows.filter(a => !a.passed).length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /air/hallucination-log
airRouter.post("/air/hallucination-log", async (req, res) => {
  const { model_id, prompt, output, hallucination, confidence, category, severity = "low" } = req.body;
  if (!model_id || !prompt || !output) return res.status(400).json({ error: "model_id, prompt, output required" });
  const promptHash = crypto.createHash("sha256").update(prompt).digest("hex").slice(0, 16);
  const outputHash = crypto.createHash("sha256").update(output).digest("hex").slice(0, 16);
  const tag = crta({ model_id, promptHash });
  try {
    const r = await pool.query(`
      INSERT INTO air_hallucination_log (model_id,prompt_hash,output_hash,hallucination,confidence,category,severity,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [model_id, promptHash, outputHash, !!hallucination, confidence, category, severity, tag]);
    res.status(201).json({ entry: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /air/hallucination-log
airRouter.get("/air/hallucination-log", async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT al.*, am.name AS model_name FROM air_hallucination_log al
      JOIN air_models am ON am.model_id=al.model_id
      ORDER BY al.logged_at DESC LIMIT 100
    `);
    const hall_count = r.rows.filter(e => e.hallucination).length;
    res.json({ entries: r.rows, total: r.rowCount, hallucination_count: hall_count, hall_rate: r.rowCount > 0 ? Math.round(hall_count/r.rowCount*100) : 0 });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /air/incidents
airRouter.get("/air/incidents", async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT ai.*, am.name AS model_name FROM air_incidents ai
      JOIN air_models am ON am.model_id=ai.model_id
      ORDER BY ai.occurred_at DESC
    `);
    res.json({ incidents: r.rows, open_count: r.rows.filter(i => i.status === "open").length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /air/incidents
airRouter.post("/air/incidents", async (req, res) => {
  const { model_id, incident_type, title, description, severity = "medium" } = req.body;
  if (!model_id || !incident_type || !title) return res.status(400).json({ error: "model_id, incident_type, title required" });
  const tag = crta({ model_id, title });
  try {
    const r = await pool.query(`
      INSERT INTO air_incidents (model_id,incident_type,title,description,severity,crta_tag)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING *
    `, [model_id, incident_type, title, description, severity, tag]);
    res.status(201).json({ incident: r.rows[0] });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /air/governance-scorecard — AIRH
airRouter.get("/air/governance-scorecard", async (req, res) => {
  try {
    const models = await pool.query(`SELECT risk_tier, COUNT(*) AS cnt FROM air_models GROUP BY risk_tier`);
    const biasPass = await pool.query(`SELECT SUM(CASE WHEN passed THEN 1 ELSE 0 END) AS pass, COUNT(*) AS total FROM air_bias_audits`);
    const openInc = await pool.query(`SELECT COUNT(*) AS cnt FROM air_incidents WHERE status='open'`);
    const highRisk = await pool.query(`SELECT COUNT(*) AS cnt FROM air_models WHERE risk_tier IN ('high','critical') AND last_audited IS NULL`);
    const tag = crta({ governance: "air" });
    const passRate = biasPass.rows[0]?.total > 0
      ? Math.round(Number(biasPass.rows[0].pass) / Number(biasPass.rows[0].total) * 100) : 0;
    res.json({
      models_by_risk: models.rows,
      bias_audit_pass_rate: passRate,
      open_incidents: Number(openInc.rows[0]?.cnt),
      unaudited_high_risk: Number(highRisk.rows[0]?.cnt),
      regulatory_frameworks: ["EU AI Act","NIST AI RMF","ISO 42001","EEOC","CMMC"],
      scorecard_grade: passRate >= 90 ? "A" : passRate >= 75 ? "B" : passRate >= 60 ? "C" : "F",
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /air/regulations — AIRF regulatory mapper
airRouter.get("/air/regulations", async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT unnest(regulations::TEXT[]) AS regulation, COUNT(*) AS model_count
      FROM air_models GROUP BY 1 ORDER BY 2 DESC
    `);
    const tag = crta({ regulatory_map: true });
    res.json({
      frameworks: r.rows,
      coverage: [
        { framework: "EU AI Act", articles: ["Art.9 Risk Management","Art.10 Data Governance","Art.13 Transparency","Art.14 Human Oversight"] },
        { framework: "NIST AI RMF", functions: ["GOVERN","MAP","MEASURE","MANAGE"] },
        { framework: "ISO 42001", clauses: ["4.1 Context","6.1 Risks","8.4 AI System Operation","9.1 Monitoring"] }
      ],
      crta_tag: tag
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /air/sovereign-seal — AIRJ deployment seal
airRouter.post("/air/sovereign-seal", async (req, res) => {
  const { model_id } = req.body;
  if (!model_id) return res.status(400).json({ error: "model_id required" });
  try {
    const m = await pool.query(`SELECT * FROM air_models WHERE model_id=$1`, [model_id]);
    if (!m.rowCount) return res.status(404).json({ error: "Model not found" });
    const bias = await pool.query(`SELECT COUNT(*) AS fail FROM air_bias_audits WHERE model_id=$1 AND passed=FALSE`, [model_id]);
    const openInc = await pool.query(`SELECT COUNT(*) AS cnt FROM air_incidents WHERE model_id=$1 AND status='open' AND severity IN ('critical','high')`, [model_id]);
    const failedBias = Number(bias.rows[0]?.fail);
    const openHighInc = Number(openInc.rows[0]?.cnt);
    const approved = failedBias === 0 && openHighInc === 0;
    const tag = crta({ model_id, seal: "sovereign", approved });
    await pool.query(`UPDATE air_models SET last_audited=NOW(), crta_tag=$1 WHERE model_id=$2`, [tag, model_id]);
    res.json({
      model_id,
      seal_approved: approved,
      gates_checked: { bias_audits_passed: failedBias === 0, no_open_high_incidents: openHighInc === 0 },
      seal_status: approved ? "SOVEREIGN_APPROVED" : "BLOCKED",
      crta_tag: tag,
      issued_at: new Date()
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
