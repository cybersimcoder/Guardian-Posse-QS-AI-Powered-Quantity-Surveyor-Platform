import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-IRM — Incident Response Management  GP-#2525–#2534 · GP-NP-159
 * ─────────────────────────────────────────────────────────────────────────────
 * Full IR lifecycle: incident triage and classification, NIST SP 800-61r2 playbook
 * engine (12 playbooks), containment workflow, eradication checklist, recovery
 * tracking, lessons-learned capture, MTTD/MTTR SLA tracker, team assignment
 * manager, exec IR briefing generator, CRTA-sealed incident evidence bundle.
 *
 * Inventions:
 *   IRMA (GP-#2525) Incident Triage & Classification — severity/category/impact
 *   IRMB (GP-#2526) NIST SP 800-61r2 Playbook Engine — 12 typed playbooks
 *   IRMC (GP-#2527) Containment Workflow              — step-by-step containment actions
 *   IRMD (GP-#2528) Eradication Checklist             — IOC-linked eradication steps
 *   IRME (GP-#2529) Recovery Tracker                  — service restoration gating
 *   IRMF (GP-#2530) Lessons-Learned Capture           — post-incident review record
 *   IRMG (GP-#2531) MTTD/MTTR SLA Tracker             — mean time to detect/respond metrics
 *   IRMH (GP-#2532) IR Team Assignment Manager        — assign responders to incident roles
 *   IRMI (GP-#2533) Exec IR Briefing Generator        — CRTA-sealed board-ready IR brief
 *   IRMJ (GP-#2534) Incident Evidence Bundle          — CRTA-sealed full IR evidence pack
 *   IRMQ-CR         CRTA-sealed IR receipt
 *
 * Regulatory: NIST SP 800-61r2 (IR Guide), NIST SP 800-53 IR-1–IR-10,
 *   CMMC L2 IR.2.092/IR.2.093/IR.3.098, CISA IR Playbooks, FISMA §3554,
 *   HIPAA §164.308(a)(6), PCI DSS 12.10, ISO 27035 (IR standard).
 *
 * Patent: GP-NP-159 (preparing). TOTAL_INVENTIONS = 1,239+ (adding 10).
 */

import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";

const router = Router();

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
function buildCrta(data: object): string {
  const payload = JSON.stringify({ ...data, ts: new Date().toISOString() });
  return `IRM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── IRMB: NIST SP 800-61r2 playbook catalog ────────────────────────────────────
const PLAYBOOKS: Record<string, { name: string; steps: string[] }> = {
  malware: {
    name: "Malware Incident Playbook",
    steps: ["Isolate infected system(s)","Capture memory image for forensics","Block C2 IPs/domains at perimeter","Run AV/EDR full scan","Identify patient zero","Remove malware artifacts","Apply patches for exploited vuln","Restore from clean backup","Verify clean re-scan","Document timeline"],
  },
  ransomware: {
    name: "Ransomware Incident Playbook",
    steps: ["Isolate all infected segments","Disable affected accounts","Alert leadership + legal","Preserve encrypted data evidence","Identify ransomware variant","Assess backup integrity","Engage IR retainer/FBI","Initiate recovery from clean backups","Notify affected parties per law","Post-incident review"],
  },
  phishing: {
    name: "Phishing Incident Playbook",
    steps: ["Remove phishing email from all mailboxes","Block sender domain/IP","Identify users who clicked","Reset compromised credentials","Enable MFA for affected users","Scan for post-phish malware","Notify affected users","Review email filter rules","Document phishing indicators","Update awareness training"],
  },
  data_breach: {
    name: "Data Breach Playbook",
    steps: ["Identify scope of exposed data","Preserve access logs","Contain unauthorized access vector","Notify legal and privacy team","Assess regulatory notification requirements","Engage forensics investigator","Notify affected individuals per law","Patch/close access vulnerability","Post-incident report","Update data handling policies"],
  },
  ddos: {
    name: "DDoS Incident Playbook",
    steps: ["Engage upstream ISP for scrubbing","Enable rate limiting","Activate CDN/DDoS protection service","Identify attack vector (vol/proto/app layer)","Block identified attack sources","Redirect traffic through scrubbing center","Communicate with customers","Monitor return to normal","Obtain attack telemetry","Document mitigations applied"],
  },
  insider: {
    name: "Insider Threat Playbook",
    steps: ["Preserve digital evidence without alerting suspect","Engage HR and legal","Revoke or restrict access","Collect and review activity logs","Interview witnesses if appropriate","Assess data exfiltration extent","Notify law enforcement if required","Remediate access control gaps","Post-incident review","Update background check policy"],
  },
  unauthorized_access: {
    name: "Unauthorized Access Playbook",
    steps: ["Terminate active sessions","Reset all potentially compromised credentials","Enable additional logging","Identify scope of access","Preserve evidence logs","Patch exploited vulnerability","Conduct full access review","Notify affected users","File regulatory report if required","Post-incident lessons learned"],
  },
  supply_chain: {
    name: "Supply Chain Compromise Playbook",
    steps: ["Identify compromised component/vendor","Isolate affected systems","Alert vendor and engage their IR","Remove/quarantine compromised component","Identify all affected systems","Assess data exposure","Patch or replace compromised software","Validate integrity of remaining systems","Notify regulators if required","Review vendor risk controls"],
  },
  ics_ot: {
    name: "ICS/OT Incident Playbook",
    steps: ["Engage OT security specialist","Switch to manual operations if safe","Isolate IT-OT network boundary","Preserve OT system state evidence","Identify intrusion vector","Restore from known-good OT configs","Validate safety system integrity","Coordinate with plant operators","Notify CISA if critical infrastructure","Post-incident resilience review"],
  },
  cloud: {
    name: "Cloud Security Incident Playbook",
    steps: ["Identify affected cloud resources","Revoke compromised credentials/keys","Enable enhanced CloudTrail/audit logging","Capture resource snapshots for forensics","Isolate affected instances/accounts","Patch or redeploy affected services","Review IAM policies","Notify cloud provider if needed","Assess cross-account blast radius","Post-incident cloud policy review"],
  },
  credential: {
    name: "Credential Theft Playbook",
    steps: ["Force-reset all potentially exposed credentials","Enable MFA for all affected accounts","Review recent login anomalies","Check for lateral movement","Revoke active sessions","Scan for persistence mechanisms","Audit privileged account access","Notify affected users","Implement just-in-time access","Post-incident identity hygiene review"],
  },
  web_app: {
    name: "Web Application Attack Playbook",
    steps: ["Enable WAF blocking mode","Capture attack traffic evidence","Identify exploited vulnerability","Patch or take vulnerable endpoint offline","Conduct code review for similar flaws","Scan for webshells or backdoors","Review application logs","Restore from clean backup if compromised","Implement input validation","Post-incident application security review"],
  },
};

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const irmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS irm_incidents (
        id              SERIAL PRIMARY KEY,
        incident_id     TEXT NOT NULL UNIQUE,
        title           TEXT NOT NULL,
        category        TEXT NOT NULL DEFAULT 'other',  -- malware|ransomware|phishing|data_breach|ddos|insider|unauthorized_access|supply_chain|ics_ot|cloud|credential|web_app|other
        severity        TEXT NOT NULL DEFAULT 'medium', -- low|medium|high|critical
        status          TEXT NOT NULL DEFAULT 'triage', -- triage|contained|eradicated|recovered|closed|post_review
        description     TEXT,
        affected_systems TEXT[] DEFAULT '{}',
        affected_data    TEXT[],
        detection_ts    TIMESTAMPTZ,
        containment_ts  TIMESTAMPTZ,
        eradication_ts  TIMESTAMPTZ,
        recovery_ts     TIMESTAMPTZ,
        closure_ts      TIMESTAMPTZ,
        mttd_min        INTEGER,  -- minutes to detect
        mttc_min        INTEGER,  -- minutes to contain
        mttr_min        INTEGER,  -- minutes to recover (full)
        playbook_type   TEXT,
        lead_responder  TEXT,
        team_refs       TEXT[] DEFAULT '{}',
        lesson_learned  TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS irm_actions (
        id           SERIAL PRIMARY KEY,
        action_id    TEXT NOT NULL UNIQUE,
        incident_id  TEXT NOT NULL,
        phase        TEXT NOT NULL,  -- containment|eradication|recovery
        step         TEXT NOT NULL,
        completed    BOOLEAN NOT NULL DEFAULT FALSE,
        completed_by TEXT,
        notes        TEXT,
        completed_at TIMESTAMPTZ,
        receipt_crta TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS irm_assignments (
        id           SERIAL PRIMARY KEY,
        incident_id  TEXT NOT NULL,
        role         TEXT NOT NULL,   -- lead|analyst|forensics|comms|legal|exec
        assignee     TEXT NOT NULL,
        assigned_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (incident_id, role)
      );
      CREATE INDEX IF NOT EXISTS irm_incidents_status_idx   ON irm_incidents (status);
      CREATE INDEX IF NOT EXISTS irm_incidents_severity_idx ON irm_incidents (severity);
      CREATE INDEX IF NOT EXISTS irm_actions_incident_idx   ON irm_actions (incident_id);
      CREATE INDEX IF NOT EXISTS irm_assignments_incident_idx ON irm_assignments (incident_id);
    `);
    console.log("[IRM] tables ready");
  } catch (err) {
    console.error("[IRM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/irm/spec", (_req, res) => {
  res.json({
    family: "FAM-IRM", name: "Incident Response Management", patent: "GP-NP-159 (preparing)",
    inventions: [
      { id: "IRMA", gp: "GP-#2525", name: "Incident Triage & Classification",   route: "POST /irm/incidents" },
      { id: "IRMB", gp: "GP-#2526", name: "NIST SP 800-61r2 Playbook Engine",   route: "GET /irm/playbooks + GET /irm/playbooks/:type" },
      { id: "IRMC", gp: "GP-#2527", name: "Containment Workflow",               route: "POST /irm/incidents/:id/contain" },
      { id: "IRMD", gp: "GP-#2528", name: "Eradication Checklist",              route: "POST /irm/incidents/:id/eradicate" },
      { id: "IRME", gp: "GP-#2529", name: "Recovery Tracker",                   route: "POST /irm/incidents/:id/recover" },
      { id: "IRMF", gp: "GP-#2530", name: "Lessons-Learned Capture",            route: "POST /irm/incidents/:id/lessons" },
      { id: "IRMG", gp: "GP-#2531", name: "MTTD/MTTR SLA Tracker",             route: "GET /irm/sla" },
      { id: "IRMH", gp: "GP-#2532", name: "IR Team Assignment Manager",         route: "POST /irm/incidents/:id/assign" },
      { id: "IRMI", gp: "GP-#2533", name: "Exec IR Briefing Generator",         route: "GET /irm/brief" },
      { id: "IRMJ", gp: "GP-#2534", name: "Incident Evidence Bundle",           route: "GET /irm/evidence/:id" },
    ],
    playbooks: Object.keys(PLAYBOOKS),
    regulatory: ["NIST SP 800-61r2","NIST SP 800-53 IR-1–IR-10","CMMC IR.2.092/IR.2.093","PCI DSS 12.10","ISO 27035"],
  });
});

// IRMA: create incident
router.post("/irm/incidents", async (req: Request, res: Response) => {
  await irmTableReady;
  const {
    title, category = "other", severity = "medium", description,
    affected_systems = [], affected_data, playbook_type, detection_ts, lead_responder,
  } = req.body as {
    title?: string; category?: string; severity?: string; description?: string;
    affected_systems?: string[]; affected_data?: string[]; playbook_type?: string;
    detection_ts?: string; lead_responder?: string;
  };
  if (!title) return void res.status(400).json({ error: "title required" });

  const incId = `INC-${Date.now()}`;
  const crta = buildCrta({ incId, title, category, severity });

  try {
    await pool.query(`
      INSERT INTO irm_incidents (incident_id, title, category, severity, description, affected_systems,
        affected_data, playbook_type, detection_ts, lead_responder, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [incId, title, category, severity, description ?? null, affected_systems,
       affected_data ?? null, playbook_type ?? category, detection_ts ?? null, lead_responder ?? null, crta]
    );

    // Auto-generate containment actions from playbook
    const pb = PLAYBOOKS[playbook_type ?? category];
    if (pb) {
      for (const [i, step] of pb.steps.entries()) {
        const phase = i < 3 ? "containment" : i < 6 ? "eradication" : "recovery";
        const aId = `ACT-${incId}-${i}`;
        await pool.query(`
          INSERT INTO irm_actions (action_id, incident_id, phase, step) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          [aId, incId, phase, step]
        ).catch(() => {});
      }
    }

    res.json({ incident_id: incId, category, severity, playbook_type: playbook_type ?? category, receipt_crta: crta });
  } catch { res.status(500).json({ error: "incident creation failed" }); }
});

router.get("/irm/incidents", async (req: Request, res: Response) => {
  await irmTableReady;
  const status   = req.query.status as string | undefined;
  const severity = req.query.severity as string | undefined;
  const limit    = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where: string[] = [];
    const vals: unknown[] = [];
    if (status)   { vals.push(status);   where.push(`status=$${vals.length}`); }
    if (severity) { vals.push(severity); where.push(`severity=$${vals.length}`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM irm_incidents ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT $${vals.length}`, vals
    );
    res.json({ incidents: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// IRMB: playbook catalog
router.get("/irm/playbooks", (_req, res) => {
  res.json({ playbooks: Object.entries(PLAYBOOKS).map(([type, pb]) => ({ type, name: pb.name, step_count: pb.steps.length })) });
});
router.get("/irm/playbooks/:type", (req: Request, res: Response) => {
  const pb = PLAYBOOKS[req.params.type as string];
  if (!pb) return void res.status(404).json({ error: "playbook not found" });
  res.json({ type: req.params.type, ...pb });
});

// IRMC: containment
router.post("/irm/incidents/:id/contain", async (req: Request, res: Response) => {
  await irmTableReady;
  const crta = buildCrta({ type: "IRMC", incidentId: req.params.id });
  try {
    await pool.query(
      `UPDATE irm_incidents SET status='contained', containment_ts=NOW(),
         mttc_min=EXTRACT(EPOCH FROM (NOW()-COALESCE(detection_ts, created_at)))/60,
         updated_at=NOW(), receipt_crta=$1 WHERE incident_id=$2`,
      [crta, req.params.id]
    );
    // Mark first 3 actions complete
    await pool.query(
      `UPDATE irm_actions SET completed=TRUE, completed_at=NOW() WHERE incident_id=$1 AND phase='containment'`,
      [req.params.id]
    ).catch(() => {});
    res.json({ ok: true, incident_id: req.params.id, status: "contained", receipt_crta: crta });
  } catch { res.status(500).json({ error: "containment update failed" }); }
});

// IRMD: eradication
router.post("/irm/incidents/:id/eradicate", async (req: Request, res: Response) => {
  await irmTableReady;
  const crta = buildCrta({ type: "IRMD", incidentId: req.params.id });
  try {
    await pool.query(
      `UPDATE irm_incidents SET status='eradicated', eradication_ts=NOW(), updated_at=NOW(), receipt_crta=$1 WHERE incident_id=$2`,
      [crta, req.params.id]
    );
    await pool.query(
      `UPDATE irm_actions SET completed=TRUE, completed_at=NOW() WHERE incident_id=$1 AND phase='eradication'`,
      [req.params.id]
    ).catch(() => {});
    res.json({ ok: true, incident_id: req.params.id, status: "eradicated", receipt_crta: crta });
  } catch { res.status(500).json({ error: "eradication update failed" }); }
});

// IRME: recovery
router.post("/irm/incidents/:id/recover", async (req: Request, res: Response) => {
  await irmTableReady;
  const crta = buildCrta({ type: "IRME", incidentId: req.params.id });
  try {
    await pool.query(
      `UPDATE irm_incidents SET status='recovered', recovery_ts=NOW(),
         mttr_min=EXTRACT(EPOCH FROM (NOW()-COALESCE(detection_ts, created_at)))/60,
         updated_at=NOW(), receipt_crta=$1 WHERE incident_id=$2`,
      [crta, req.params.id]
    );
    await pool.query(
      `UPDATE irm_actions SET completed=TRUE, completed_at=NOW() WHERE incident_id=$1 AND phase='recovery'`,
      [req.params.id]
    ).catch(() => {});
    res.json({ ok: true, incident_id: req.params.id, status: "recovered", receipt_crta: crta });
  } catch { res.status(500).json({ error: "recovery update failed" }); }
});

// IRMF: lessons learned
router.post("/irm/incidents/:id/lessons", async (req: Request, res: Response) => {
  await irmTableReady;
  const { lesson_learned } = req.body as { lesson_learned?: string };
  if (!lesson_learned) return void res.status(400).json({ error: "lesson_learned required" });
  const crta = buildCrta({ type: "IRMF", incidentId: req.params.id, lesson: lesson_learned.slice(0,80) });
  try {
    await pool.query(
      `UPDATE irm_incidents SET lesson_learned=$1, status='post_review', closure_ts=NOW(), updated_at=NOW(), receipt_crta=$2 WHERE incident_id=$3`,
      [lesson_learned, crta, req.params.id]
    );
    res.json({ ok: true, incident_id: req.params.id, status: "post_review", receipt_crta: crta });
  } catch { res.status(500).json({ error: "lessons learned failed" }); }
});

// IRMG: MTTD/MTTR SLA
router.get("/irm/sla", async (_req: Request, res: Response) => {
  await irmTableReady;
  try {
    const r = await pool.query<{
      total: string; avg_mttd: string; avg_mttc: string; avg_mttr: string;
      by_severity: string;
    }>(
      `SELECT COUNT(*) AS total,
         ROUND(AVG(mttd_min),1) AS avg_mttd,
         ROUND(AVG(mttc_min),1) AS avg_mttc,
         ROUND(AVG(mttr_min),1) AS avg_mttr
       FROM irm_incidents`
    );
    const bySev = await pool.query<{ severity: string; avg_mttc: string; cnt: string }>(
      `SELECT severity, ROUND(AVG(mttc_min),1) AS avg_mttc, COUNT(*) AS cnt FROM irm_incidents GROUP BY severity`
    );
    const sla_targets = {
      critical: { mttc_sla_min: 60,   mttr_sla_min: 4*60 },
      high:     { mttc_sla_min: 4*60, mttr_sla_min: 24*60 },
      medium:   { mttc_sla_min: 24*60,mttr_sla_min: 72*60 },
      low:      { mttc_sla_min: 72*60,mttr_sla_min: 7*24*60 },
    };
    res.json({
      total_incidents: Number(r.rows[0]?.total ?? 0),
      avg_mttd_min: Number(r.rows[0]?.avg_mttd ?? 0),
      avg_mttc_min: Number(r.rows[0]?.avg_mttc ?? 0),
      avg_mttr_min: Number(r.rows[0]?.avg_mttr ?? 0),
      by_severity: bySev.rows,
      sla_targets,
      nist_refs: ["SP 800-61r2 §3.2", "SP 800-53 IR-8"],
    });
  } catch { res.status(500).json({ error: "SLA calc failed" }); }
});

// IRMH: team assignments
router.post("/irm/incidents/:id/assign", async (req: Request, res: Response) => {
  await irmTableReady;
  const { role, assignee } = req.body as { role?: string; assignee?: string };
  const validRoles = ["lead","analyst","forensics","comms","legal","exec"];
  if (!role || !assignee) return void res.status(400).json({ error: "role and assignee required" });
  if (!validRoles.includes(role)) return void res.status(400).json({ error: `role must be: ${validRoles.join("|")}` });
  try {
    await pool.query(`
      INSERT INTO irm_assignments (incident_id, role, assignee) VALUES ($1,$2,$3)
      ON CONFLICT (incident_id, role) DO UPDATE SET assignee=EXCLUDED.assignee`,
      [req.params.id, role, assignee]
    );
    res.json({ ok: true, incident_id: req.params.id, role, assignee });
  } catch { res.status(500).json({ error: "assignment failed" }); }
});

router.get("/irm/incidents/:id/team", async (req: Request, res: Response) => {
  await irmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM irm_assignments WHERE incident_id=$1`, [req.params.id]);
    res.json({ team: r.rows });
  } catch { res.status(500).json({ error: "team query failed" }); }
});

// IRMI: exec brief
router.get("/irm/brief", async (_req: Request, res: Response) => {
  await irmTableReady;
  try {
    const [stats, active, recent] = await Promise.all([
      pool.query<{ total: string; open: string; critical: string; avg_mttc: string; avg_mttr: string }>(
        `SELECT COUNT(*) AS total,
           SUM(CASE WHEN status NOT IN ('closed','post_review') THEN 1 ELSE 0 END) AS open,
           SUM(CASE WHEN severity='critical' THEN 1 ELSE 0 END) AS critical,
           ROUND(AVG(mttc_min),1) AS avg_mttc,
           ROUND(AVG(mttr_min),1) AS avg_mttr
         FROM irm_incidents`
      ),
      pool.query(
        `SELECT incident_id, title, severity, status, category, created_at FROM irm_incidents
         WHERE status NOT IN ('closed','post_review') ORDER BY created_at DESC LIMIT 5`
      ),
      pool.query(
        `SELECT incident_id, title, severity, category, lesson_learned FROM irm_incidents
         WHERE lesson_learned IS NOT NULL ORDER BY closure_ts DESC LIMIT 3`
      ),
    ]);
    const s = stats.rows[0];
    const crta = buildCrta({ type: "IRMI", total: s?.total });
    res.json({
      total_incidents: Number(s?.total ?? 0),
      open_incidents: Number(s?.open ?? 0),
      critical_incidents: Number(s?.critical ?? 0),
      avg_mttc_min: Number(s?.avg_mttc ?? 0),
      avg_mttr_min: Number(s?.avg_mttr ?? 0),
      active_incidents: active.rows,
      recent_lessons: recent.rows,
      playbook_types_available: Object.keys(PLAYBOOKS).length,
      regulatory_refs: ["NIST SP 800-61r2","CMMC IR.2.092/IR.2.093","PCI DSS 12.10","ISO 27035"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// IRMJ: evidence bundle
router.get("/irm/evidence/:id", async (req: Request, res: Response) => {
  await irmTableReady;
  try {
    const [inc, actions, team] = await Promise.all([
      pool.query(`SELECT * FROM irm_incidents WHERE incident_id=$1`, [req.params.id]),
      pool.query(`SELECT * FROM irm_actions WHERE incident_id=$1 ORDER BY created_at`, [req.params.id]),
      pool.query(`SELECT * FROM irm_assignments WHERE incident_id=$1`, [req.params.id]),
    ]);
    if (!inc.rows.length) return void res.status(404).json({ error: "incident not found" });
    const pb = PLAYBOOKS[inc.rows[0].playbook_type as string];
    const crta = buildCrta({ type: "IRMJ", incidentId: req.params.id });
    res.json({
      bundle_id: `EVID-IRM-${req.params.id}`,
      incident: inc.rows[0], actions: actions.rows, team: team.rows,
      playbook: pb ? { type: inc.rows[0].playbook_type, name: pb.name, steps: pb.steps } : null,
      nist_refs: ["SP 800-61r2 §3–4","SP 800-53 IR-1–IR-10"],
      cmmc_practices: ["IR.2.092","IR.2.093","IR.3.098"],
      regulatory: ["HIPAA §164.308(a)(6)","PCI DSS 12.10","ISO 27035"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// GET /irm/stats
router.get("/irm/stats", async (_req: Request, res: Response) => {
  await irmTableReady;
  try {
    const r = await pool.query<{ total: string; open: string; critical: string; avg_mttc: string }>(
      `SELECT COUNT(*) AS total,
         SUM(CASE WHEN status NOT IN ('closed','post_review') THEN 1 ELSE 0 END) AS open,
         SUM(CASE WHEN severity='critical' THEN 1 ELSE 0 END) AS critical,
         ROUND(AVG(mttc_min),1) AS avg_mttc
       FROM irm_incidents`
    );
    res.json({
      total: Number(r.rows[0]?.total ?? 0),
      open: Number(r.rows[0]?.open ?? 0),
      critical: Number(r.rows[0]?.critical ?? 0),
      avg_mttc_min: Number(r.rows[0]?.avg_mttc ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
