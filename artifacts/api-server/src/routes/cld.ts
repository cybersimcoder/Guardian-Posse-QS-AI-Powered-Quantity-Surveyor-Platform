import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-CLD — Cloud Security Posture  GP-#2675–#2684 · GP-NP-174
 * ─────────────────────────────────────────────────────────────────────────────
 * Full CSPM lifecycle: cloud asset inventory (AWS/Azure/GCP), CIS benchmark
 * misconfig detector (25 seeded findings across 5 categories), IAM overprivilege
 * scanner, storage exposure detector, cloud compliance mapper (5 frameworks),
 * CSPM composite score (0–100), cloud drift monitor, remediation workflow
 * tracker, multi-account posture dashboard, CRTA-sealed cloud evidence bundle.
 *
 * Inventions:
 *   CLDA (GP-#2675) Cloud Asset Inventory          — multi-cloud resource registry
 *   CLDB (GP-#2676) Misconfig Detector             — 25 CIS benchmark findings
 *   CLDC (GP-#2677) IAM Overprivilege Scanner      — unused permissions + wildcards
 *   CLDD (GP-#2678) Storage Exposure Detector      — public bucket/blob finder
 *   CLDE (GP-#2679) Cloud Compliance Mapper        — 5 framework overlay
 *   CLDF (GP-#2680) CSPM Composite Score           — 0–100 posture score
 *   CLDG (GP-#2681) Cloud Drift Monitor            — baseline deviation tracker
 *   CLDH (GP-#2682) Remediation Workflow Tracker   — ticket → verify → close
 *   CLDI (GP-#2683) Multi-Account Posture Dashboard— cross-account aggregate
 *   CLDJ (GP-#2684) Cloud Evidence Bundle          — CRTA-sealed CSPM pack
 *   CLDQ-CR         CRTA-sealed cloud receipt
 *
 * Regulatory: CIS Benchmarks v8 (AWS/Azure/GCP), NIST SP 800-53 SC-7/AC-3/AC-4,
 *   CMMC L2 SC.3.177/AC.2.007, CSA Cloud Controls Matrix (CCM) v4,
 *   DISA Cloud Computing SRG IL2/IL4/IL5, FedRAMP Rev 5, CNSS 1253.
 *
 * Patent: GP-NP-174 (preparing). TOTAL_INVENTIONS = 1,389+ (adding 10).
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
  return `CLD-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── CLDB: 25 CIS benchmark misconfig findings ─────────────────────────────────
const MISCONFIG_FINDINGS: { id: string; name: string; cloud: string; category: string; severity: string; cis_ref: string; description: string }[] = [
  // Identity
  { id: "MC-001", name: "Root Account MFA Not Enabled",         cloud: "AWS",   category: "Identity",  severity: "Critical", cis_ref: "CIS AWS 1.5",   description: "Root account lacks MFA — unlimited account access without second factor" },
  { id: "MC-002", name: "Admin IAM Policy Directly Attached",   cloud: "AWS",   category: "Identity",  severity: "High",     cis_ref: "CIS AWS 1.16",  description: "IAM policy with admin permissions attached directly to user (not role/group)" },
  { id: "MC-003", name: "Inactive IAM Users with Credentials",  cloud: "AWS",   category: "Identity",  severity: "Medium",   cis_ref: "CIS AWS 1.3",   description: "IAM users with console/API access inactive >90 days with active credentials" },
  { id: "MC-004", name: "Global Admin Not MFA-Enabled",         cloud: "Azure", category: "Identity",  severity: "Critical", cis_ref: "CIS Azure 1.1", description: "Azure Global Admin without MFA — complete tenant takeover risk" },
  { id: "MC-005", name: "Service Account with Admin Role",       cloud: "GCP",   category: "Identity",  severity: "High",     cis_ref: "CIS GCP 1.5",   description: "GCP service account assigned primitive roles/owner — over-privileged" },
  // Network
  { id: "MC-006", name: "SSH (22) Open to 0.0.0.0/0",           cloud: "AWS",   category: "Network",   severity: "Critical", cis_ref: "CIS AWS 5.3",   description: "Security group allows unrestricted SSH access from Internet" },
  { id: "MC-007", name: "RDP (3389) Open to 0.0.0.0/0",         cloud: "AWS",   category: "Network",   severity: "Critical", cis_ref: "CIS AWS 5.4",   description: "Security group allows unrestricted RDP access from Internet" },
  { id: "MC-008", name: "VPC Flow Logs Disabled",                cloud: "AWS",   category: "Network",   severity: "High",     cis_ref: "CIS AWS 3.9",   description: "VPC flow logging not enabled — no network traffic visibility" },
  { id: "MC-009", name: "NSG Allows All Inbound",                cloud: "Azure", category: "Network",   severity: "High",     cis_ref: "CIS Azure 6.4", description: "Network Security Group rule allows any inbound traffic" },
  { id: "MC-010", name: "Default Firewall Rules Too Permissive", cloud: "GCP",   category: "Network",   severity: "High",     cis_ref: "CIS GCP 3.7",   description: "Default VPC firewall allows SSH/RDP from 0.0.0.0/0 or ::/0" },
  // Storage
  { id: "MC-011", name: "S3 Bucket Public Read Access",          cloud: "AWS",   category: "Storage",   severity: "Critical", cis_ref: "CIS AWS 2.1.5", description: "S3 bucket ACL or bucket policy grants public read access" },
  { id: "MC-012", name: "S3 Bucket Public Write Access",         cloud: "AWS",   category: "Storage",   severity: "Critical", cis_ref: "CIS AWS 2.1.5", description: "S3 bucket ACL grants public write access — data corruption/poisoning risk" },
  { id: "MC-013", name: "S3 Bucket No Default Encryption",       cloud: "AWS",   category: "Storage",   severity: "Medium",   cis_ref: "CIS AWS 2.1.1", description: "S3 bucket does not enforce default server-side encryption (SSE)" },
  { id: "MC-014", name: "Blob Container Public Access",          cloud: "Azure", category: "Storage",   severity: "Critical", cis_ref: "CIS Azure 3.7", description: "Azure Blob container has anonymous public read access enabled" },
  { id: "MC-015", name: "GCS Bucket AllUsers/AllAuth ACL",       cloud: "GCP",   category: "Storage",   severity: "Critical", cis_ref: "CIS GCP 5.1",   description: "GCS bucket grants allUsers or allAuthenticatedUsers access" },
  // Logging
  { id: "MC-016", name: "CloudTrail Not Enabled (All Regions)",  cloud: "AWS",   category: "Logging",   severity: "High",     cis_ref: "CIS AWS 3.1",   description: "AWS CloudTrail not enabled in all regions — audit trail gaps" },
  { id: "MC-017", name: "CloudTrail Log Integrity Disabled",     cloud: "AWS",   category: "Logging",   severity: "Medium",   cis_ref: "CIS AWS 3.2",   description: "CloudTrail log file validation/integrity checking not enabled" },
  { id: "MC-018", name: "Azure Monitor Activity Log Retention<1yr",cloud:"Azure",category: "Logging",  severity: "Medium",   cis_ref: "CIS Azure 5.2", description: "Azure Monitor activity log retention period less than 365 days" },
  { id: "MC-019", name: "GCP Audit Logs Not Enabled for All Services",cloud:"GCP",category:"Logging",  severity: "High",     cis_ref: "CIS GCP 2.1",   description: "GCP data access audit logs not enabled for all services" },
  // Compute
  { id: "MC-020", name: "EC2 IMDSv1 Enabled",                    cloud: "AWS",   category: "Compute",   severity: "Medium",   cis_ref: "CIS AWS 5.6",   description: "EC2 instance uses IMDSv1 — vulnerable to SSRF metadata theft" },
  { id: "MC-021", name: "EC2 Instance with Public IP+Unrestricted SG",cloud:"AWS",category:"Compute",  severity: "High",     cis_ref: "CIS AWS 5.2",   description: "EC2 instance has public IP and unrestricted security group ingress" },
  { id: "MC-022", name: "Unencrypted EBS Volume",                 cloud: "AWS",   category: "Compute",   severity: "Medium",   cis_ref: "CIS AWS 2.2.1", description: "EBS volume attached to EC2 not encrypted at rest" },
  { id: "MC-023", name: "Azure VM Extensions with Admin Scripts", cloud: "Azure", category: "Compute",   severity: "Medium",   cis_ref: "CIS Azure 7.6", description: "Azure VM has extension enabling remote script execution with admin permissions" },
  { id: "MC-024", name: "GCP Compute Instance External IP",       cloud: "GCP",   category: "Compute",   severity: "Medium",   cis_ref: "CIS GCP 4.9",   description: "GCP compute instance has external IP — attack surface exposure" },
  { id: "MC-025", name: "Kubernetes API Server Public Access",    cloud: "AWS",   category: "Compute",   severity: "Critical", cis_ref: "CIS EKS 2.1",   description: "EKS/AKS/GKE API server endpoint publicly accessible (0.0.0.0/0)" },
];

// ── CLDE: compliance framework mappings ──────────────────────────────────────
const FRAMEWORK_MAP: Record<string, string[]> = {
  "FedRAMP Rev 5": ["MC-001","MC-002","MC-006","MC-007","MC-008","MC-011","MC-016"],
  "NIST SP 800-53 Rev 5": ["MC-001","MC-002","MC-003","MC-006","MC-007","MC-009","MC-011","MC-016","MC-017"],
  "CMMC L2": ["MC-001","MC-006","MC-007","MC-011","MC-016"],
  "CSA CCM v4": ["MC-001","MC-004","MC-006","MC-009","MC-011","MC-014","MC-016","MC-018"],
  "DISA Cloud SRG IL4": ["MC-001","MC-002","MC-006","MC-007","MC-008","MC-011","MC-013","MC-016","MC-017"],
};

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const cldTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cld_assets (
        id              SERIAL PRIMARY KEY,
        asset_id        TEXT NOT NULL UNIQUE,
        cloud_provider  TEXT NOT NULL DEFAULT 'AWS',  -- AWS|Azure|GCP|OCI
        account_id      TEXT,
        region          TEXT,
        service         TEXT NOT NULL,   -- ec2|s3|iam|rds|lambda|storage|blob|gcs...
        resource_name   TEXT NOT NULL,
        resource_type   TEXT NOT NULL,
        tags            JSONB DEFAULT '{}',
        posture_score   INTEGER NOT NULL DEFAULT 100 CHECK (posture_score BETWEEN 0 AND 100),
        open_findings   INTEGER NOT NULL DEFAULT 0,
        receipt_crta    TEXT,
        discovered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_scanned    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS cld_findings (
        id              SERIAL PRIMARY KEY,
        finding_id      TEXT NOT NULL UNIQUE,
        asset_id        TEXT NOT NULL,
        misconfig_id    TEXT NOT NULL,
        misconfig_name  TEXT NOT NULL,
        cloud           TEXT NOT NULL,
        category        TEXT NOT NULL,
        severity        TEXT NOT NULL,
        cis_ref         TEXT,
        status          TEXT NOT NULL DEFAULT 'open',  -- open|suppressed|remediated|false_positive
        assigned_to     TEXT,
        receipt_crta    TEXT,
        detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        remediated_at   TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS cld_iam_findings (
        id              SERIAL PRIMARY KEY,
        iam_id          TEXT NOT NULL UNIQUE,
        cloud_provider  TEXT NOT NULL,
        account_id      TEXT,
        principal       TEXT NOT NULL,
        principal_type  TEXT NOT NULL DEFAULT 'user',  -- user|role|service_account|group
        finding_type    TEXT NOT NULL,  -- wildcard_action|wildcard_resource|unused_permission|cross_account|external_entity
        unused_days     INTEGER,
        risk_level      TEXT NOT NULL DEFAULT 'medium',  -- low|medium|high|critical
        recommendation  TEXT,
        receipt_crta    TEXT,
        detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS cld_storage_exposure (
        id              SERIAL PRIMARY KEY,
        exposure_id     TEXT NOT NULL UNIQUE,
        cloud_provider  TEXT NOT NULL,
        account_id      TEXT,
        resource_name   TEXT NOT NULL,
        exposure_type   TEXT NOT NULL,  -- public_read|public_write|authenticated_read|no_encryption|no_versioning
        data_class      TEXT NOT NULL DEFAULT 'unknown',  -- public|internal|confidential|restricted
        estimated_objects INTEGER,
        receipt_crta    TEXT,
        detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        remediated_at   TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS cld_drift_events (
        id              SERIAL PRIMARY KEY,
        drift_id        TEXT NOT NULL UNIQUE,
        asset_id        TEXT NOT NULL,
        attribute       TEXT NOT NULL,
        baseline_value  TEXT,
        current_value   TEXT,
        drift_type      TEXT NOT NULL DEFAULT 'config_change',  -- config_change|new_resource|deleted_resource|permission_change
        severity        TEXT NOT NULL DEFAULT 'medium',
        receipt_crta    TEXT,
        detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS cld_remediation_tickets (
        id              SERIAL PRIMARY KEY,
        ticket_id       TEXT NOT NULL UNIQUE,
        finding_id      TEXT NOT NULL,
        title           TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'open',  -- open|in_progress|pending_review|closed|wont_fix
        priority        TEXT NOT NULL DEFAULT 'medium',  -- low|medium|high|critical
        assigned_to     TEXT,
        due_date        DATE,
        notes           TEXT,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at       TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS cld_assets_cloud_idx      ON cld_assets (cloud_provider, service);
      CREATE INDEX IF NOT EXISTS cld_assets_score_idx      ON cld_assets (posture_score);
      CREATE INDEX IF NOT EXISTS cld_findings_asset_idx    ON cld_findings (asset_id, status);
      CREATE INDEX IF NOT EXISTS cld_findings_severity_idx ON cld_findings (severity, status);
      CREATE INDEX IF NOT EXISTS cld_findings_mc_idx       ON cld_findings (misconfig_id);
      CREATE INDEX IF NOT EXISTS cld_iam_risk_idx          ON cld_iam_findings (risk_level, detected_at);
      CREATE INDEX IF NOT EXISTS cld_storage_cloud_idx     ON cld_storage_exposure (cloud_provider, exposure_type);
      CREATE INDEX IF NOT EXISTS cld_drift_asset_idx       ON cld_drift_events (asset_id);
      CREATE INDEX IF NOT EXISTS cld_tickets_status_idx    ON cld_remediation_tickets (status, priority);
    `);
    console.log("[CLD] tables ready");
  } catch (err) {
    console.error("[CLD] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/cld/spec", (_req, res) => {
  res.json({
    family: "FAM-CLD", name: "Cloud Security Posture", patent: "GP-NP-174 (preparing)",
    inventions: [
      { id: "CLDA", gp: "GP-#2675", name: "Cloud Asset Inventory",         route: "GET/POST /cld/assets" },
      { id: "CLDB", gp: "GP-#2676", name: "Misconfig Detector",            route: "GET/POST /cld/findings" },
      { id: "CLDC", gp: "GP-#2677", name: "IAM Overprivilege Scanner",     route: "GET/POST /cld/iam" },
      { id: "CLDD", gp: "GP-#2678", name: "Storage Exposure Detector",     route: "GET/POST /cld/storage" },
      { id: "CLDE", gp: "GP-#2679", name: "Cloud Compliance Mapper",       route: "GET /cld/compliance" },
      { id: "CLDF", gp: "GP-#2680", name: "CSPM Composite Score",          route: "GET /cld/score" },
      { id: "CLDG", gp: "GP-#2681", name: "Cloud Drift Monitor",           route: "GET/POST /cld/drift" },
      { id: "CLDH", gp: "GP-#2682", name: "Remediation Workflow Tracker",  route: "GET/POST /cld/remediation" },
      { id: "CLDI", gp: "GP-#2683", name: "Multi-Account Posture Dashboard",route:"GET /cld/posture" },
      { id: "CLDJ", gp: "GP-#2684", name: "Cloud Evidence Bundle",         route: "GET /cld/evidence" },
    ],
    misconfig_findings: MISCONFIG_FINDINGS.length,
    frameworks: Object.keys(FRAMEWORK_MAP),
    clouds_supported: ["AWS","Azure","GCP","OCI"],
    regulatory: ["CIS Benchmarks v8 AWS/Azure/GCP","NIST SP 800-53 SC-7/AC-3","CMMC L2 SC.3.177","CSA CCM v4","DISA Cloud SRG IL4","FedRAMP Rev 5"],
  });
});

// CLDB: misconfig catalog
router.get("/cld/misconfiguration-catalog", (req: Request, res: Response) => {
  const cloud    = req.query.cloud as string | undefined;
  const category = req.query.category as string | undefined;
  let result     = MISCONFIG_FINDINGS;
  if (cloud)    result = result.filter(m => m.cloud.toLowerCase() === cloud.toLowerCase());
  if (category) result = result.filter(m => m.category.toLowerCase() === category.toLowerCase());
  const byCloud: Record<string, number> = {};
  MISCONFIG_FINDINGS.forEach(m => { byCloud[m.cloud] = (byCloud[m.cloud] ?? 0) + 1; });
  res.json({ findings: result, total: result.length, by_cloud: byCloud });
});

// CLDA: asset inventory
router.post("/cld/assets", async (req: Request, res: Response) => {
  await cldTableReady;
  const { cloud_provider = "AWS", account_id, region, service, resource_name, resource_type, tags = {} } = req.body as {
    cloud_provider?: string; account_id?: string; region?: string; service?: string; resource_name?: string; resource_type?: string; tags?: object;
  };
  if (!service || !resource_name || !resource_type) return void res.status(400).json({ error: "service, resource_name, resource_type required" });
  const assetId = `ASSET-${sha256(cloud_provider + (account_id ?? "") + resource_name).slice(0,12).toUpperCase()}`;
  const crta    = buildCrta({ assetId, cloud: cloud_provider, service, resource: resource_name });
  try {
    await pool.query(`
      INSERT INTO cld_assets (asset_id, cloud_provider, account_id, region, service, resource_name, resource_type, tags, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (asset_id) DO UPDATE SET last_scanned=NOW()`,
      [assetId, cloud_provider, account_id ?? null, region ?? null, service, resource_name, resource_type, JSON.stringify(tags), crta]
    );
    res.json({ asset_id: assetId, cloud_provider, service, resource_name, posture_score: 100, receipt_crta: crta });
  } catch { res.status(500).json({ error: "asset creation failed" }); }
});

router.get("/cld/assets", async (req: Request, res: Response) => {
  await cldTableReady;
  const cloud = req.query.cloud as string | undefined;
  const limit = Math.min(50, Number(req.query.limit ?? 25));
  try {
    const r = await pool.query(
      `SELECT * FROM cld_assets ${cloud ? "WHERE cloud_provider=$1" : ""} ORDER BY posture_score ASC, last_scanned DESC LIMIT ${cloud ? "$2" : "$1"}`,
      cloud ? [cloud, limit] : [limit]
    );
    const byCloud: Record<string, number> = {};
    r.rows.forEach((a: { cloud_provider: string }) => { byCloud[a.cloud_provider] = (byCloud[a.cloud_provider] ?? 0) + 1; });
    res.json({ assets: r.rows, by_cloud: byCloud });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CLDB: finding detection
router.post("/cld/findings", async (req: Request, res: Response) => {
  await cldTableReady;
  const { asset_id, misconfig_id } = req.body as { asset_id?: string; misconfig_id?: string };
  if (!asset_id || !misconfig_id) return void res.status(400).json({ error: "asset_id and misconfig_id required" });
  const mc = MISCONFIG_FINDINGS.find(m => m.id === misconfig_id);
  if (!mc) return void res.status(404).json({ error: "misconfig_id not in catalog" });
  const findId = `FND-${Date.now()}`;
  const crta   = buildCrta({ findId, assetId: asset_id, misconfigId: misconfig_id, severity: mc.severity });
  try {
    await pool.query(`
      INSERT INTO cld_findings (finding_id, asset_id, misconfig_id, misconfig_name, cloud, category, severity, cis_ref, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [findId, asset_id, misconfig_id, mc.name, mc.cloud, mc.category, mc.severity, mc.cis_ref, crta]
    );
    // Degrade asset posture score
    const penalty = { Critical: 25, High: 12, Medium: 6 }[mc.severity] ?? 3;
    await pool.query(`UPDATE cld_assets SET posture_score=GREATEST(0, posture_score - $1), open_findings=open_findings+1 WHERE asset_id=$2`, [penalty, asset_id]);
    res.json({ finding_id: findId, misconfig_name: mc.name, cloud: mc.cloud, category: mc.category, severity: mc.severity, cis_ref: mc.cis_ref, posture_penalty: penalty, receipt_crta: crta });
  } catch { res.status(500).json({ error: "finding creation failed" }); }
});

router.get("/cld/findings", async (req: Request, res: Response) => {
  await cldTableReady;
  const status   = req.query.status as string | undefined;
  const severity = req.query.severity as string | undefined;
  const limit    = Math.min(50, Number(req.query.limit ?? 30));
  const clauses: string[] = [];
  const params:  unknown[] = [];
  if (status)   { clauses.push(`status=$${params.push(status)}`); }
  if (severity) { clauses.push(`severity=$${params.push(severity)}`); }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  params.push(limit);
  try {
    const r = await pool.query(`SELECT * FROM cld_findings ${where} ORDER BY detected_at DESC LIMIT $${params.length}`, params);
    const bySeverity: Record<string, number> = {};
    r.rows.forEach((f: { severity: string }) => { bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1; });
    res.json({ findings: r.rows, by_severity: bySeverity, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CLDC: IAM
router.post("/cld/iam", async (req: Request, res: Response) => {
  await cldTableReady;
  const { cloud_provider = "AWS", account_id, principal, principal_type = "user", finding_type, unused_days, risk_level = "medium", recommendation } = req.body as {
    cloud_provider?: string; account_id?: string; principal?: string; principal_type?: string;
    finding_type?: string; unused_days?: number; risk_level?: string; recommendation?: string;
  };
  const types = ["wildcard_action","wildcard_resource","unused_permission","cross_account","external_entity"];
  if (!principal || !finding_type) return void res.status(400).json({ error: "principal and finding_type required" });
  if (!types.includes(finding_type)) return void res.status(400).json({ error: `finding_type: ${types.join("|")}` });
  const iamId = `IAM-${Date.now()}`;
  const crta  = buildCrta({ iamId, cloud: cloud_provider, principal, type: finding_type });
  try {
    await pool.query(`
      INSERT INTO cld_iam_findings (iam_id, cloud_provider, account_id, principal, principal_type, finding_type, unused_days, risk_level, recommendation, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [iamId, cloud_provider, account_id ?? null, principal, principal_type, finding_type, unused_days ?? null, risk_level, recommendation ?? null, crta]
    );
    res.json({ iam_id: iamId, principal, finding_type, risk_level, receipt_crta: crta, nist_ref: "SP 800-53 AC-3/AC-6 (Least Privilege)" });
  } catch { res.status(500).json({ error: "IAM finding failed" }); }
});

router.get("/cld/iam", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const r = await pool.query(`SELECT * FROM cld_iam_findings ORDER BY risk_level DESC, detected_at DESC LIMIT 30`);
    const byRisk: Record<string, number> = {};
    r.rows.forEach((i: { risk_level: string }) => { byRisk[i.risk_level] = (byRisk[i.risk_level] ?? 0) + 1; });
    res.json({ iam_findings: r.rows, by_risk: byRisk, cmmc_ref: "CMMC AC.2.007 (Limit Use of Privileged Accounts)" });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CLDD: storage exposure
router.post("/cld/storage", async (req: Request, res: Response) => {
  await cldTableReady;
  const { cloud_provider = "AWS", account_id, resource_name, exposure_type, data_class = "unknown", estimated_objects } = req.body as {
    cloud_provider?: string; account_id?: string; resource_name?: string; exposure_type?: string; data_class?: string; estimated_objects?: number;
  };
  const types = ["public_read","public_write","authenticated_read","no_encryption","no_versioning"];
  if (!resource_name || !exposure_type) return void res.status(400).json({ error: "resource_name and exposure_type required" });
  if (!types.includes(exposure_type)) return void res.status(400).json({ error: `exposure_type: ${types.join("|")}` });
  const exposureId = `EXP-${sha256(resource_name + exposure_type).slice(0,10).toUpperCase()}`;
  const crta       = buildCrta({ exposureId, cloud: cloud_provider, resource: resource_name, type: exposure_type });
  try {
    await pool.query(`
      INSERT INTO cld_storage_exposure (exposure_id, cloud_provider, account_id, resource_name, exposure_type, data_class, estimated_objects, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (exposure_id) DO NOTHING`,
      [exposureId, cloud_provider, account_id ?? null, resource_name, exposure_type, data_class, estimated_objects ?? null, crta]
    );
    res.json({ exposure_id: exposureId, resource_name, exposure_type, data_class, receipt_crta: crta, cis_ref: "CIS AWS 2.1.5 / CIS Azure 3.7 / CIS GCP 5.1" });
  } catch { res.status(500).json({ error: "storage exposure failed" }); }
});

router.get("/cld/storage", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const r = await pool.query(`SELECT * FROM cld_storage_exposure WHERE remediated_at IS NULL ORDER BY detected_at DESC LIMIT 20`);
    const critical = r.rows.filter((e: { exposure_type: string }) => ["public_read","public_write"].includes(e.exposure_type));
    res.json({ exposures: r.rows, critical_count: critical.length, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CLDE: compliance mapper
router.get("/cld/compliance", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const openFindings = await pool.query<{ misconfig_id: string }>(`SELECT DISTINCT misconfig_id FROM cld_findings WHERE status='open'`);
    const openIds = new Set(openFindings.rows.map(r => r.misconfig_id));
    const frameworkScores: Record<string, { total: number; failing: number; score: number }> = {};
    for (const [fw, ids] of Object.entries(FRAMEWORK_MAP)) {
      const failing = ids.filter(id => openIds.has(id)).length;
      frameworkScores[fw] = { total: ids.length, failing, score: Math.round(((ids.length - failing) / ids.length) * 100) };
    }
    const crta = buildCrta({ type: "CLDE", frameworks: Object.keys(FRAMEWORK_MAP).length });
    res.json({ frameworks: frameworkScores, misconfig_catalog_size: MISCONFIG_FINDINGS.length, receipt_crta: crta });
  } catch { res.status(500).json({ error: "compliance map failed" }); }
});

// CLDF: CSPM score
router.get("/cld/score", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const r = await pool.query<{ avg: string; total: string; high_findings: string }>(
      `SELECT ROUND(AVG(posture_score)) AS avg, COUNT(*) AS total, SUM(open_findings) AS high_findings FROM cld_assets`
    );
    const crta  = buildCrta({ type: "CLDF" });
    const score = Number(r.rows[0]?.avg ?? 100);
    const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 45 ? "D" : "F";
    res.json({ cspm_score: score, grade, total_assets: Number(r.rows[0]?.total ?? 0), open_findings_total: Number(r.rows[0]?.high_findings ?? 0), receipt_crta: crta });
  } catch { res.status(500).json({ error: "score failed" }); }
});

// CLDG: drift
router.post("/cld/drift", async (req: Request, res: Response) => {
  await cldTableReady;
  const { asset_id, attribute, baseline_value, current_value, drift_type = "config_change", severity = "medium" } = req.body as {
    asset_id?: string; attribute?: string; baseline_value?: string; current_value?: string; drift_type?: string; severity?: string;
  };
  if (!asset_id || !attribute) return void res.status(400).json({ error: "asset_id and attribute required" });
  const driftId = `DRF-${Date.now()}`;
  const crta    = buildCrta({ driftId, assetId: asset_id, attribute });
  try {
    await pool.query(`
      INSERT INTO cld_drift_events (drift_id, asset_id, attribute, baseline_value, current_value, drift_type, severity, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [driftId, asset_id, attribute, baseline_value ?? null, current_value ?? null, drift_type, severity, crta]
    );
    res.json({ drift_id: driftId, asset_id, attribute, drift_type, severity, receipt_crta: crta });
  } catch { res.status(500).json({ error: "drift event failed" }); }
});

router.get("/cld/drift", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const r = await pool.query(`SELECT * FROM cld_drift_events ORDER BY detected_at DESC LIMIT 20`);
    res.json({ drift_events: r.rows });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CLDH: remediation
router.post("/cld/remediation", async (req: Request, res: Response) => {
  await cldTableReady;
  const { finding_id, title, priority = "medium", assigned_to, due_date } = req.body as {
    finding_id?: string; title?: string; priority?: string; assigned_to?: string; due_date?: string;
  };
  if (!finding_id || !title) return void res.status(400).json({ error: "finding_id and title required" });
  const ticketId = `TKT-${Date.now()}`;
  const crta     = buildCrta({ ticketId, findingId: finding_id, priority });
  try {
    await pool.query(`
      INSERT INTO cld_remediation_tickets (ticket_id, finding_id, title, priority, assigned_to, due_date, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [ticketId, finding_id, title, priority, assigned_to ?? null, due_date ?? null, crta]
    );
    res.json({ ticket_id: ticketId, finding_id, title, priority, status: "open", receipt_crta: crta });
  } catch { res.status(500).json({ error: "remediation ticket failed" }); }
});

router.patch("/cld/remediation/:id", async (req: Request, res: Response) => {
  await cldTableReady;
  const { status, notes } = req.body as { status?: string; notes?: string };
  const crta = buildCrta({ type: "CLDH-update", ticketId: req.params.id, status });
  try {
    await pool.query(
      `UPDATE cld_remediation_tickets SET status=COALESCE($1,status), notes=COALESCE($2,notes), closed_at=CASE WHEN $1='closed' THEN NOW() ELSE closed_at END, receipt_crta=$3 WHERE ticket_id=$4`,
      [status ?? null, notes ?? null, crta, req.params.id]
    );
    // If remediated, mark finding as remediated too
    if (status === "closed") {
      const t = await pool.query<{ finding_id: string }>(`SELECT finding_id FROM cld_remediation_tickets WHERE ticket_id=$1`, [req.params.id]);
      if (t.rows.length > 0) {
        await pool.query(`UPDATE cld_findings SET status='remediated', remediated_at=NOW() WHERE finding_id=$1`, [t.rows[0].finding_id]);
      }
    }
    res.json({ ok: true, ticket_id: req.params.id, status, receipt_crta: crta });
  } catch { res.status(500).json({ error: "update failed" }); }
});

router.get("/cld/remediation", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const r = await pool.query(`SELECT * FROM cld_remediation_tickets ORDER BY priority DESC, created_at DESC LIMIT 20`);
    const byStatus: Record<string, number> = {};
    r.rows.forEach((t: { status: string }) => { byStatus[t.status] = (byStatus[t.status] ?? 0) + 1; });
    res.json({ tickets: r.rows, by_status: byStatus });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// CLDI: posture dashboard
router.get("/cld/posture", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const [assets, findings, iam, storage, drift] = await Promise.all([
      pool.query(`SELECT cloud_provider, COUNT(*) AS count, ROUND(AVG(posture_score)) AS avg_score, SUM(open_findings) AS total_findings FROM cld_assets GROUP BY cloud_provider`),
      pool.query(`SELECT category, severity, COUNT(*) AS count FROM cld_findings WHERE status='open' GROUP BY category, severity ORDER BY severity DESC`),
      pool.query(`SELECT risk_level, COUNT(*) AS count FROM cld_iam_findings GROUP BY risk_level`),
      pool.query(`SELECT exposure_type, COUNT(*) AS count FROM cld_storage_exposure WHERE remediated_at IS NULL GROUP BY exposure_type`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM cld_drift_events WHERE detected_at > NOW()-INTERVAL '7 days'`),
    ]);
    const crta = buildCrta({ type: "CLDI" });
    res.json({
      by_cloud: assets.rows, findings_by_category: findings.rows, iam_by_risk: iam.rows,
      storage_exposures: storage.rows, drift_last_7d: Number(drift.rows[0]?.total ?? 0),
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "posture failed" }); }
});

// CLDJ: evidence bundle
router.get("/cld/evidence", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const [assets, findings, iam, storage, drift, tickets] = await Promise.all([
      pool.query<{ total: string; avg: string }>(`SELECT COUNT(*) AS total, ROUND(AVG(posture_score)) AS avg FROM cld_assets`),
      pool.query<{ open: string; critical: string }>(`SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open, SUM(CASE WHEN severity='Critical' THEN 1 ELSE 0 END) AS critical FROM cld_findings`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM cld_iam_findings`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM cld_storage_exposure WHERE remediated_at IS NULL`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM cld_drift_events`),
      pool.query<{ open: string }>(`SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open FROM cld_remediation_tickets`),
    ]);
    const crta = buildCrta({ type: "CLDJ" });
    res.json({
      bundle_id: `EVID-CLD-${Date.now()}`,
      summary: {
        total_assets: Number(assets.rows[0]?.total ?? 0),
        avg_posture_score: Number(assets.rows[0]?.avg ?? 100),
        open_findings: Number(findings.rows[0]?.open ?? 0),
        critical_findings: Number(findings.rows[0]?.critical ?? 0),
        iam_findings: Number(iam.rows[0]?.total ?? 0),
        storage_exposures: Number(storage.rows[0]?.total ?? 0),
        drift_events: Number(drift.rows[0]?.total ?? 0),
        open_remediation_tickets: Number(tickets.rows[0]?.open ?? 0),
      },
      misconfig_catalog: MISCONFIG_FINDINGS.length,
      frameworks: Object.keys(FRAMEWORK_MAP).length,
      regulatory_refs: ["CIS Benchmarks v8 AWS/Azure/GCP","NIST SP 800-53 SC-7/AC-3/AC-4","CSA CCM v4","FedRAMP Rev 5","DISA Cloud SRG IL4"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// Stats
router.get("/cld/stats", async (_req: Request, res: Response) => {
  await cldTableReady;
  try {
    const [assets, findings, iam, storage] = await Promise.all([
      pool.query<{ total: string; avg: string }>(`SELECT COUNT(*) AS total, ROUND(AVG(posture_score)) AS avg FROM cld_assets`),
      pool.query<{ open: string; critical: string }>(`SELECT SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open, SUM(CASE WHEN severity='Critical' AND status='open' THEN 1 ELSE 0 END) AS critical FROM cld_findings`),
      pool.query<{ critical: string }>(`SELECT SUM(CASE WHEN risk_level='critical' THEN 1 ELSE 0 END) AS critical FROM cld_iam_findings`),
      pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM cld_storage_exposure WHERE remediated_at IS NULL`),
    ]);
    const avg = Number(assets.rows[0]?.avg ?? 100);
    const grade = avg >= 90 ? "A" : avg >= 75 ? "B" : avg >= 60 ? "C" : avg >= 45 ? "D" : "F";
    res.json({
      total_assets: Number(assets.rows[0]?.total ?? 0),
      cspm_score: avg, grade,
      open_findings: Number(findings.rows[0]?.open ?? 0),
      critical_findings: Number(findings.rows[0]?.critical ?? 0),
      critical_iam: Number(iam.rows[0]?.critical ?? 0),
      storage_exposures: Number(storage.rows[0]?.total ?? 0),
      misconfig_catalog: MISCONFIG_FINDINGS.length,
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
