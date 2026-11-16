import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-PHM — PHI/PII Privacy & Health Monitor  GP-#2585–#2594 · GP-NP-165
 * ─────────────────────────────────────────────────────────────────────────────
 * Full data-subject privacy lifecycle: data subject registry, PII/PHI
 * classification catalog (20 categories), consent management engine, data
 * flow mapper, HIPAA breach calculator (HITECH 72-hr), GDPR/CCPA rights
 * request tracker, data retention policy enforcer, anonymization/de-ID audit
 * log, privacy impact assessment (PIA) generator, CRTA-sealed privacy
 * evidence bundle.
 *
 * Inventions:
 *   PHMA (GP-#2585) Data Subject Registry          — consent + rights per person
 *   PHMB (GP-#2586) PII/PHI Classification Catalog — 20-category sensitivity grid
 *   PHMC (GP-#2587) Consent Management Engine      — purpose-specific consent CRUD
 *   PHMD (GP-#2588) Data Flow Mapper               — data element × system map
 *   PHME (GP-#2589) HIPAA Breach Calculator        — HITECH 72-h notification timer
 *   PHMF (GP-#2590) GDPR/CCPA Rights Tracker      — SAR/deletion/portability queue
 *   PHMG (GP-#2591) Data Retention Enforcer        — policy-based TTL + expiry alerts
 *   PHMH (GP-#2592) Anonymization Audit Log        — de-ID action ledger
 *   PHMI (GP-#2593) Privacy Impact Assessment      — automated PIA questionnaire
 *   PHMJ (GP-#2594) Privacy Evidence Bundle        — CRTA-sealed full privacy pack
 *   PHMQ-CR         CRTA-sealed privacy receipt
 *
 * Regulatory: HIPAA/HITECH (45 CFR §164.400–414), GDPR Art.5/12/17/20/35,
 *   CCPA §1798.100–135, NIST SP 800-53 PT-1–PT-8, NIST SP 800-188 (de-ID),
 *   CMMC L2 AU.2.042, HHS OCR Breach Reporting Rules.
 *
 * Patent: GP-NP-165 (preparing). TOTAL_INVENTIONS = 1,299+ (adding 10).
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
  return `PHM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── PHMB: 20-category PII/PHI sensitivity catalog ────────────────────────────
const PII_CATALOG: { id: string; name: string; sensitivity: string; regulation: string; examples: string[] }[] = [
  { id: "D01", name: "Direct Identifiers",           sensitivity: "critical", regulation: "HIPAA/GDPR", examples: ["Name","SSN","DOB","Address","Phone","Email"] },
  { id: "D02", name: "Government IDs",               sensitivity: "critical", regulation: "HIPAA/GDPR/CCPA", examples: ["SSN","Driver License","Passport","EIN"] },
  { id: "D03", name: "Financial Account Data",       sensitivity: "critical", regulation: "GLBA/CCPA/PCI", examples: ["Bank account","Credit card","Routing number"] },
  { id: "D04", name: "Health/Medical Records (PHI)", sensitivity: "critical", regulation: "HIPAA", examples: ["Diagnosis","Treatment","Prescription","MRN"] },
  { id: "D05", name: "Mental Health / Substance Use",sensitivity: "critical", regulation: "42 CFR Part 2/HIPAA", examples: ["Psychiatric records","SUD treatment"] },
  { id: "D06", name: "Biometric Data",               sensitivity: "critical", regulation: "GDPR Art.9/CCPA", examples: ["Fingerprint","Face scan","Retina","Voice print"] },
  { id: "D07", name: "Genetic Data",                 sensitivity: "critical", regulation: "GINA/GDPR Art.9", examples: ["DNA sequence","Genetic test results"] },
  { id: "D08", name: "Location / Geolocation",       sensitivity: "high",     regulation: "CCPA/GDPR", examples: ["GPS coordinates","Geofence history","Home address"] },
  { id: "D09", name: "Authentication Credentials",   sensitivity: "critical", regulation: "NIST SP 800-53 IA", examples: ["Password hash","MFA seed","API key"] },
  { id: "D10", name: "Online Identifiers",           sensitivity: "high",     regulation: "GDPR/CCPA", examples: ["IP address","Cookie ID","Device ID","Ad ID"] },
  { id: "D11", name: "Communications Content",       sensitivity: "high",     regulation: "ECPA/GDPR", examples: ["Email body","Chat logs","Call recordings"] },
  { id: "D12", name: "Children's Data (COPPA)",      sensitivity: "critical", regulation: "COPPA/GDPR Art.8", examples: ["Under-13 identifiers","Parental consent records"] },
  { id: "D13", name: "Race / Ethnic Origin",         sensitivity: "high",     regulation: "GDPR Art.9", examples: ["Race","Ethnicity","National origin"] },
  { id: "D14", name: "Sexual Orientation / Life",    sensitivity: "high",     regulation: "GDPR Art.9", examples: ["Sexual orientation","Gender identity","Relationship status"] },
  { id: "D15", name: "Religious / Political Beliefs",sensitivity: "high",     regulation: "GDPR Art.9/EEO", examples: ["Religion","Political affiliation","Union membership"] },
  { id: "D16", name: "Criminal Records",             sensitivity: "high",     regulation: "FCRA/GDPR Art.10", examples: ["Arrests","Convictions","Probation status"] },
  { id: "D17", name: "Employment / HR Records",      sensitivity: "medium",   regulation: "ADA/FLSA/GDPR", examples: ["Salary","Performance reviews","Termination records"] },
  { id: "D18", name: "Education Records",            sensitivity: "medium",   regulation: "FERPA/GDPR", examples: ["Transcripts","Grades","Student ID"] },
  { id: "D19", name: "Behavioral / Inference Data",  sensitivity: "medium",   regulation: "CCPA/GDPR", examples: ["Browsing history","Purchase patterns","AI-inferred profiles"] },
  { id: "D20", name: "Quasi-Identifiers",            sensitivity: "medium",   regulation: "NIST SP 800-188", examples: ["ZIP+4","Age","Occupation","Employer"] },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const phmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS phm_subjects (
        id              SERIAL PRIMARY KEY,
        subject_id      TEXT NOT NULL UNIQUE,
        first_name_hash TEXT,           -- one-way hash of first name for dedup; never store plaintext
        jurisdiction    TEXT NOT NULL DEFAULT 'US',   -- US|EU|CA|UK|other
        data_categories TEXT[] DEFAULT '{}',   -- D01–D20 IDs
        consent_status  TEXT NOT NULL DEFAULT 'pending',  -- granted|withdrawn|pending
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS phm_consents (
        id              SERIAL PRIMARY KEY,
        consent_id      TEXT NOT NULL UNIQUE,
        subject_id      TEXT NOT NULL,
        purpose         TEXT NOT NULL,   -- treatment|research|marketing|analytics|legal|third_party|other
        legal_basis     TEXT NOT NULL DEFAULT 'consent',  -- consent|contract|legal_obligation|vital_interests|public_task|legitimate_interests
        granted         BOOLEAN NOT NULL,
        granted_at      TIMESTAMPTZ,
        withdrawn_at    TIMESTAMPTZ,
        expires_at      TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS phm_data_flows (
        id              SERIAL PRIMARY KEY,
        flow_id         TEXT NOT NULL UNIQUE,
        data_category   TEXT NOT NULL,  -- D01–D20
        source_system   TEXT NOT NULL,
        destination_system TEXT NOT NULL,
        transfer_type   TEXT NOT NULL DEFAULT 'internal',  -- internal|external|third_party|cross_border
        encryption      BOOLEAN NOT NULL DEFAULT TRUE,
        purpose         TEXT,
        data_volume_est TEXT,  -- low|medium|high|unknown
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS phm_breaches (
        id              SERIAL PRIMARY KEY,
        breach_id       TEXT NOT NULL UNIQUE,
        title           TEXT NOT NULL,
        severity        TEXT NOT NULL DEFAULT 'medium',  -- low|medium|high|critical
        data_categories TEXT[] DEFAULT '{}',
        affected_count  INTEGER NOT NULL DEFAULT 0,
        discovered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        notif_deadline  TIMESTAMPTZ,   -- 72h for HIPAA/GDPR
        notif_sent_at   TIMESTAMPTZ,
        hhs_reported    BOOLEAN NOT NULL DEFAULT FALSE,
        status          TEXT NOT NULL DEFAULT 'open',
        receipt_crta    TEXT
      );
      CREATE TABLE IF NOT EXISTS phm_rights_requests (
        id              SERIAL PRIMARY KEY,
        request_id      TEXT NOT NULL UNIQUE,
        subject_id      TEXT NOT NULL,
        request_type    TEXT NOT NULL,  -- access|deletion|rectification|portability|restriction|objection
        regulation      TEXT NOT NULL DEFAULT 'GDPR',   -- GDPR|CCPA|HIPAA|other
        status          TEXT NOT NULL DEFAULT 'pending',  -- pending|in_progress|completed|denied
        due_date        TIMESTAMPTZ,   -- 30d GDPR / 45d CCPA
        completed_at    TIMESTAMPTZ,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS phm_retention_policies (
        id              SERIAL PRIMARY KEY,
        policy_id       TEXT NOT NULL UNIQUE,
        data_category   TEXT NOT NULL,
        system_name     TEXT NOT NULL,
        retention_days  INTEGER NOT NULL,
        legal_basis     TEXT,
        last_reviewed   TIMESTAMPTZ,
        next_review     TIMESTAMPTZ,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS phm_deidentification_log (
        id              SERIAL PRIMARY KEY,
        log_id          TEXT NOT NULL UNIQUE,
        system_name     TEXT NOT NULL,
        data_category   TEXT NOT NULL,
        method          TEXT NOT NULL,  -- suppression|generalization|noise_addition|k_anonymity|differential_privacy
        record_count    INTEGER NOT NULL DEFAULT 0,
        analyst         TEXT,
        nist_standard   TEXT DEFAULT 'SP 800-188',
        receipt_crta    TEXT,
        applied_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS phm_subjects_consent_idx   ON phm_subjects (consent_status);
      CREATE INDEX IF NOT EXISTS phm_consents_subject_idx   ON phm_consents (subject_id);
      CREATE INDEX IF NOT EXISTS phm_consents_purpose_idx   ON phm_consents (purpose);
      CREATE INDEX IF NOT EXISTS phm_breaches_status_idx    ON phm_breaches (status);
      CREATE INDEX IF NOT EXISTS phm_rights_subject_idx     ON phm_rights_requests (subject_id);
      CREATE INDEX IF NOT EXISTS phm_rights_status_idx      ON phm_rights_requests (status);
    `);
    console.log("[PHM] tables ready");
  } catch (err) {
    console.error("[PHM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/phm/spec", (_req, res) => {
  res.json({
    family: "FAM-PHM", name: "PHI/PII Privacy & Health Monitor", patent: "GP-NP-165 (preparing)",
    inventions: [
      { id: "PHMA", gp: "GP-#2585", name: "Data Subject Registry",       route: "GET/POST /phm/subjects" },
      { id: "PHMB", gp: "GP-#2586", name: "PII/PHI Classification Catalog", route: "GET /phm/catalog" },
      { id: "PHMC", gp: "GP-#2587", name: "Consent Management Engine",    route: "GET/POST /phm/consents" },
      { id: "PHMD", gp: "GP-#2588", name: "Data Flow Mapper",             route: "GET/POST /phm/data-flows" },
      { id: "PHME", gp: "GP-#2589", name: "HIPAA Breach Calculator",      route: "GET/POST /phm/breaches" },
      { id: "PHMF", gp: "GP-#2590", name: "GDPR/CCPA Rights Tracker",    route: "GET/POST /phm/rights" },
      { id: "PHMG", gp: "GP-#2591", name: "Data Retention Enforcer",     route: "GET/POST /phm/retention" },
      { id: "PHMH", gp: "GP-#2592", name: "Anonymization Audit Log",     route: "GET/POST /phm/deidentification" },
      { id: "PHMI", gp: "GP-#2593", name: "Privacy Impact Assessment",   route: "POST /phm/pia" },
      { id: "PHMJ", gp: "GP-#2594", name: "Privacy Evidence Bundle",     route: "GET /phm/evidence" },
    ],
    pii_categories: PII_CATALOG.length,
    regulatory: ["HIPAA 45 CFR §164.400–414","GDPR Art.5/12/17/20/35","CCPA §1798.100","NIST SP 800-53 PT-1–8","NIST SP 800-188"],
  });
});

// PHMB: catalog
router.get("/phm/catalog", (_req, res) => {
  res.json({ categories: PII_CATALOG, total: PII_CATALOG.length, nist_ref: "SP 800-188 §3 (De-Identification)" });
});

// PHMA: subject registry
router.post("/phm/subjects", async (req: Request, res: Response) => {
  await phmTableReady;
  const { subject_id, first_name, jurisdiction = "US", data_categories = [] } = req.body as {
    subject_id?: string; first_name?: string; jurisdiction?: string; data_categories?: string[];
  };
  if (!subject_id) return void res.status(400).json({ error: "subject_id required" });
  const nameHash = first_name ? sha256(first_name.toLowerCase().trim()) : null;
  const crta = buildCrta({ subjectId: subject_id, jurisdiction, catCount: data_categories.length });
  try {
    await pool.query(`
      INSERT INTO phm_subjects (subject_id, first_name_hash, jurisdiction, data_categories)
      VALUES ($1,$2,$3,$4) ON CONFLICT (subject_id) DO UPDATE SET data_categories=EXCLUDED.data_categories, updated_at=NOW()`,
      [subject_id, nameHash, jurisdiction, data_categories]
    );
    res.json({ subject_id, jurisdiction, data_categories, receipt_crta: crta });
  } catch { res.status(500).json({ error: "subject creation failed" }); }
});

router.get("/phm/subjects", async (req: Request, res: Response) => {
  await phmTableReady;
  const limit = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(`SELECT subject_id, jurisdiction, data_categories, consent_status, created_at FROM phm_subjects ORDER BY created_at DESC LIMIT $1`, [limit]);
    res.json({ subjects: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// PHMC: consent management
router.post("/phm/consents", async (req: Request, res: Response) => {
  await phmTableReady;
  const { subject_id, purpose, legal_basis = "consent", granted, expires_days } = req.body as {
    subject_id?: string; purpose?: string; legal_basis?: string; granted?: boolean; expires_days?: number;
  };
  const purposes = ["treatment","research","marketing","analytics","legal","third_party","other"];
  if (!subject_id || !purpose || granted === undefined) return void res.status(400).json({ error: "subject_id, purpose, granted required" });
  if (!purposes.includes(purpose)) return void res.status(400).json({ error: `purpose must be: ${purposes.join("|")}` });

  const consentId = `CNS-${Date.now()}`;
  const expiresAt = expires_days ? new Date(Date.now() + Number(expires_days) * 86_400_000).toISOString() : null;
  const crta = buildCrta({ consentId, subjectId: subject_id, purpose, granted });
  try {
    await pool.query(`
      INSERT INTO phm_consents (consent_id, subject_id, purpose, legal_basis, granted, granted_at, expires_at, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [consentId, subject_id, purpose, legal_basis, granted, granted ? new Date().toISOString() : null, expiresAt, crta]
    );
    await pool.query(`UPDATE phm_subjects SET consent_status=$1, updated_at=NOW() WHERE subject_id=$2`,
      [granted ? "granted" : "withdrawn", subject_id]);
    res.json({ consent_id: consentId, subject_id, purpose, granted, receipt_crta: crta, gdpr_ref: "Art.7 (Consent)" });
  } catch { res.status(500).json({ error: "consent creation failed" }); }
});

router.get("/phm/consents/:subjectId", async (req: Request, res: Response) => {
  await phmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM phm_consents WHERE subject_id=$1 ORDER BY created_at DESC`, [req.params.subjectId]);
    const active = r.rows.filter((c: { granted: boolean; expires_at: string | null }) =>
      c.granted && (!c.expires_at || new Date(c.expires_at) > new Date())
    );
    res.json({ subject_id: req.params.subjectId, consents: r.rows, active_count: active.length });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// PHMD: data flow
router.post("/phm/data-flows", async (req: Request, res: Response) => {
  await phmTableReady;
  const { data_category, source_system, destination_system, transfer_type = "internal", encryption = true, purpose, data_volume_est = "unknown" } = req.body as {
    data_category?: string; source_system?: string; destination_system?: string; transfer_type?: string;
    encryption?: boolean; purpose?: string; data_volume_est?: string;
  };
  if (!data_category || !source_system || !destination_system) return void res.status(400).json({ error: "data_category, source_system, destination_system required" });
  const flowId = `FLOW-${Date.now()}`;
  try {
    await pool.query(`
      INSERT INTO phm_data_flows (flow_id, data_category, source_system, destination_system, transfer_type, encryption, purpose, data_volume_est)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [flowId, data_category, source_system, destination_system, transfer_type, encryption, purpose ?? null, data_volume_est]
    );
    res.json({ flow_id: flowId, data_category, source_system, destination_system, transfer_type, encryption });
  } catch { res.status(500).json({ error: "flow creation failed" }); }
});

router.get("/phm/data-flows", async (_req: Request, res: Response) => {
  await phmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM phm_data_flows ORDER BY created_at DESC LIMIT 50`);
    const crossBorder = r.rows.filter((f: { transfer_type: string }) => f.transfer_type === "cross_border").length;
    res.json({ flows: r.rows, cross_border_count: crossBorder });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// PHME: HIPAA breach calculator
router.post("/phm/breaches", async (req: Request, res: Response) => {
  await phmTableReady;
  const { title, severity = "medium", data_categories = [], affected_count = 0 } = req.body as {
    title?: string; severity?: string; data_categories?: string[]; affected_count?: number;
  };
  if (!title) return void res.status(400).json({ error: "title required" });

  const breachId = `BRE-${Date.now()}`;
  const now = new Date();
  // HIPAA: 72h notification; GDPR: 72h to regulator; 30d to HHS if <500, 60d if >500
  const notifDeadline72h = new Date(now.getTime() + 72 * 3_600_000).toISOString();
  const hhs60d = new Date(now.getTime() + 60 * 86_400_000).toISOString();
  const crta = buildCrta({ breachId, severity, affectedCount: affected_count });

  try {
    await pool.query(`
      INSERT INTO phm_breaches (breach_id, title, severity, data_categories, affected_count, notif_deadline, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [breachId, title, severity, data_categories, affected_count, notifDeadline72h, crta]
    );
    res.json({
      breach_id: breachId, title, severity, affected_count,
      timelines: {
        "HIPAA 72h notification deadline": notifDeadline72h,
        "GDPR 72h supervisory authority":  notifDeadline72h,
        "HHS OCR calendar-year deadline":  hhs60d,
        "CCPA 72h notice (if material)":   notifDeadline72h,
      },
      hhs_reportable: affected_count >= 500,
      receipt_crta: crta,
    });
  } catch { res.status(500).json({ error: "breach creation failed" }); }
});

router.get("/phm/breaches", async (_req: Request, res: Response) => {
  await phmTableReady;
  const now = new Date();
  try {
    const r = await pool.query(`SELECT * FROM phm_breaches ORDER BY discovered_at DESC LIMIT 20`);
    const overdue = r.rows.filter((b: { notif_deadline: string | null; notif_sent_at: string | null }) =>
      b.notif_deadline && !b.notif_sent_at && new Date(b.notif_deadline) < now
    ).length;
    res.json({ breaches: r.rows, overdue_notifications: overdue });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// PHMF: rights requests
router.post("/phm/rights", async (req: Request, res: Response) => {
  await phmTableReady;
  const { subject_id, request_type, regulation = "GDPR" } = req.body as {
    subject_id?: string; request_type?: string; regulation?: string;
  };
  const types = ["access","deletion","rectification","portability","restriction","objection"];
  if (!subject_id || !request_type) return void res.status(400).json({ error: "subject_id and request_type required" });
  if (!types.includes(request_type)) return void res.status(400).json({ error: `request_type must be: ${types.join("|")}` });

  const reqId = `RTS-${Date.now()}`;
  // GDPR: 30d, CCPA: 45d, HIPAA: 30d
  const dueDays = regulation === "CCPA" ? 45 : 30;
  const dueDate = new Date(Date.now() + dueDays * 86_400_000).toISOString();
  const crta = buildCrta({ reqId, subjectId: subject_id, request_type, regulation });
  try {
    await pool.query(`
      INSERT INTO phm_rights_requests (request_id, subject_id, request_type, regulation, due_date, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [reqId, subject_id, request_type, regulation, dueDate, crta]
    );
    res.json({ request_id: reqId, subject_id, request_type, regulation, due_date: dueDate, due_days: dueDays, receipt_crta: crta });
  } catch { res.status(500).json({ error: "rights request failed" }); }
});

router.get("/phm/rights", async (req: Request, res: Response) => {
  await phmTableReady;
  const status = req.query.status as string | undefined;
  try {
    const r = await pool.query(
      `SELECT * FROM phm_rights_requests ${status ? "WHERE status=$1" : ""} ORDER BY due_date ASC LIMIT 30`,
      status ? [status] : []
    );
    const overdue = r.rows.filter((rr: { due_date: string | null; status: string }) =>
      rr.due_date && rr.status !== "completed" && rr.status !== "denied" && new Date(rr.due_date) < new Date()
    ).length;
    res.json({ requests: r.rows, overdue_count: overdue });
  } catch { res.status(500).json({ error: "query failed" }); }
});

router.patch("/phm/rights/:id", async (req: Request, res: Response) => {
  await phmTableReady;
  const { status } = req.body as { status?: string };
  const crta = buildCrta({ type: "PHMF-update", reqId: req.params.id, status });
  try {
    await pool.query(
      `UPDATE phm_rights_requests SET status=COALESCE($1,status), completed_at=CASE WHEN $1='completed' THEN NOW() ELSE completed_at END, receipt_crta=$2 WHERE request_id=$3`,
      [status ?? null, crta, req.params.id]
    );
    res.json({ ok: true, request_id: req.params.id, status, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

// PHMG: retention policies
router.post("/phm/retention", async (req: Request, res: Response) => {
  await phmTableReady;
  const { data_category, system_name, retention_days, legal_basis } = req.body as {
    data_category?: string; system_name?: string; retention_days?: number; legal_basis?: string;
  };
  if (!data_category || !system_name || !retention_days) return void res.status(400).json({ error: "data_category, system_name, retention_days required" });
  const policyId = `RET-${sha256(data_category + system_name).slice(0,10).toUpperCase()}`;
  const nextReview = new Date(Date.now() + 365 * 86_400_000).toISOString();
  try {
    await pool.query(`
      INSERT INTO phm_retention_policies (policy_id, data_category, system_name, retention_days, legal_basis, last_reviewed, next_review)
      VALUES ($1,$2,$3,$4,$5,NOW(),$6)
      ON CONFLICT (policy_id) DO UPDATE SET retention_days=EXCLUDED.retention_days, last_reviewed=NOW(), next_review=EXCLUDED.next_review`,
      [policyId, data_category, system_name, retention_days, legal_basis ?? null, nextReview]
    );
    res.json({ policy_id: policyId, data_category, system_name, retention_days, next_review: nextReview });
  } catch { res.status(500).json({ error: "retention policy failed" }); }
});

router.get("/phm/retention", async (_req: Request, res: Response) => {
  await phmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM phm_retention_policies ORDER BY data_category ASC`);
    const reviewDue = r.rows.filter((p: { next_review: string | null }) => p.next_review && new Date(p.next_review) < new Date()).length;
    res.json({ policies: r.rows, review_due_count: reviewDue, gdpr_ref: "Art.5(1)(e) (Storage Limitation)" });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// PHMH: de-identification log
router.post("/phm/deidentification", async (req: Request, res: Response) => {
  await phmTableReady;
  const { system_name, data_category, method, record_count = 0, analyst } = req.body as {
    system_name?: string; data_category?: string; method?: string; record_count?: number; analyst?: string;
  };
  const methods = ["suppression","generalization","noise_addition","k_anonymity","differential_privacy"];
  if (!system_name || !data_category || !method) return void res.status(400).json({ error: "system_name, data_category, method required" });
  if (!methods.includes(method)) return void res.status(400).json({ error: `method must be: ${methods.join("|")}` });
  const logId = `DEID-${Date.now()}`;
  const crta = buildCrta({ logId, system: system_name, category: data_category, method, records: record_count });
  try {
    await pool.query(`
      INSERT INTO phm_deidentification_log (log_id, system_name, data_category, method, record_count, analyst, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [logId, system_name, data_category, method, record_count, analyst ?? null, crta]
    );
    res.json({ log_id: logId, system_name, method, record_count, receipt_crta: crta, nist_ref: "SP 800-188 §4" });
  } catch { res.status(500).json({ error: "de-ID log failed" }); }
});

router.get("/phm/deidentification", async (_req: Request, res: Response) => {
  await phmTableReady;
  try {
    const r = await pool.query(`SELECT * FROM phm_deidentification_log ORDER BY applied_at DESC LIMIT 20`);
    res.json({ log: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// PHMI: PIA generator
router.post("/phm/pia", async (req: Request, res: Response) => {
  await phmTableReady;
  const { system_name, data_categories = [], processes_phi = false, cross_border_transfer = false, uses_ai = false, third_party_processors = 0 } = req.body as {
    system_name?: string; data_categories?: string[]; processes_phi?: boolean; cross_border_transfer?: boolean; uses_ai?: boolean; third_party_processors?: number;
  };
  if (!system_name) return void res.status(400).json({ error: "system_name required" });

  // PIA risk scoring
  const critical = data_categories.filter(d => PII_CATALOG.find(p => p.id === d)?.sensitivity === "critical").length;
  const high     = data_categories.filter(d => PII_CATALOG.find(p => p.id === d)?.sensitivity === "high").length;
  let riskScore  = critical * 25 + high * 10;
  if (processes_phi)           riskScore += 30;
  if (cross_border_transfer)   riskScore += 20;
  if (uses_ai)                 riskScore += 15;
  riskScore += Math.min(20, Number(third_party_processors) * 5);
  riskScore = Math.min(100, riskScore);

  const riskLevel = riskScore >= 70 ? "high" : riskScore >= 40 ? "medium" : "low";
  const gdprMandatory = processes_phi || critical >= 2 || cross_border_transfer || uses_ai;

  const crta = buildCrta({ type: "PHMI", system: system_name, riskScore });
  res.json({
    system_name,
    pia_risk_score: riskScore,
    risk_level: riskLevel,
    gdpr_pia_mandatory: gdprMandatory,
    recommendations: [
      riskScore >= 70 && "Conduct full DPIA and appoint DPO review",
      processes_phi  && "Ensure signed BAA with all PHI processors",
      cross_border_transfer && "Validate SCCs or Adequacy Decision for cross-border transfers",
      uses_ai        && "Document AI decision logic per GDPR Art.22 and NIST AI RMF",
      critical >= 2  && "Apply data minimization and purpose limitation controls",
    ].filter(Boolean),
    applicable_regulations: [
      processes_phi && "HIPAA 45 CFR §164.400–414",
      cross_border_transfer && "GDPR Chapter V (International Transfers)",
      gdprMandatory && "GDPR Art.35 (DPIA Mandatory)",
      "CCPA §1798.100","NIST SP 800-53 PT-1–PT-8","NIST SP 800-188",
    ].filter(Boolean),
    receipt_crta: crta,
  });
});

// PHMJ: evidence bundle
router.get("/phm/evidence", async (_req: Request, res: Response) => {
  await phmTableReady;
  try {
    const [subjects, consents, breaches, rights, retention, deids] = await Promise.all([
      pool.query<{ total: string; granted: string }>(`SELECT COUNT(*) AS total, SUM(CASE WHEN consent_status='granted' THEN 1 ELSE 0 END) AS granted FROM phm_subjects`),
      pool.query<{ active: string }>(`SELECT COUNT(*) AS active FROM phm_consents WHERE granted=TRUE AND (expires_at IS NULL OR expires_at > NOW())`),
      pool.query<{ open: string }>(`SELECT COUNT(*) AS open FROM phm_breaches WHERE status='open'`),
      pool.query<{ pending: string; overdue: string }>(`SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status!='completed' AND due_date < NOW() THEN 1 ELSE 0 END) AS overdue FROM phm_rights_requests`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM phm_retention_policies`),
      pool.query<{ total: string; records: string }>(`SELECT COUNT(*) AS total, SUM(record_count) AS records FROM phm_deidentification_log`),
    ]);
    const crta = buildCrta({ type: "PHMJ" });
    res.json({
      bundle_id: `EVID-PHM-${Date.now()}`,
      summary: {
        total_subjects:        Number(subjects.rows[0]?.total ?? 0),
        consented_subjects:    Number(subjects.rows[0]?.granted ?? 0),
        active_consents:       Number(consents.rows[0]?.active ?? 0),
        open_breaches:         Number(breaches.rows[0]?.open ?? 0),
        pending_rights:        Number(rights.rows[0]?.pending ?? 0),
        overdue_rights:        Number(rights.rows[0]?.overdue ?? 0),
        retention_policies:    Number(retention.rows[0]?.total ?? 0),
        deid_actions:          Number(deids.rows[0]?.total ?? 0),
        deid_records:          Number(deids.rows[0]?.records ?? 0),
      },
      catalog_categories: PII_CATALOG.length,
      regulatory_refs: ["HIPAA 45 CFR §164.400–414","GDPR Art.5/12/17/20/35","CCPA §1798.100–135","NIST SP 800-53 PT-1–8","NIST SP 800-188"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/phm/stats", async (_req: Request, res: Response) => {
  await phmTableReady;
  try {
    const [subjects, rights, breaches] = await Promise.all([
      pool.query<{ total: string; granted: string }>(`SELECT COUNT(*) AS total, SUM(CASE WHEN consent_status='granted' THEN 1 ELSE 0 END) AS granted FROM phm_subjects`),
      pool.query<{ pending: string; overdue: string }>(`SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status!='completed' AND due_date < NOW() THEN 1 ELSE 0 END) AS overdue FROM phm_rights_requests`),
      pool.query<{ open: string }>(`SELECT COUNT(*) AS open FROM phm_breaches WHERE status='open'`),
    ]);
    res.json({
      total_subjects: Number(subjects.rows[0]?.total ?? 0),
      consented_subjects: Number(subjects.rows[0]?.granted ?? 0),
      pending_rights: Number(rights.rows[0]?.pending ?? 0),
      overdue_rights: Number(rights.rows[0]?.overdue ?? 0),
      open_breaches: Number(breaches.rows[0]?.open ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
