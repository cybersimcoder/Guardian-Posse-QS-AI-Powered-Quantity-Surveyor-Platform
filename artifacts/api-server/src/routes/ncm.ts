import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-NCM — Network Configuration Monitor  GP-#2545–#2554 · GP-NP-161
 * ─────────────────────────────────────────────────────────────────────────────
 * Baseline network config management, drift detection, STIG alignment scoring,
 * config diff engine, change-control workflow, rule review (firewall/ACL),
 * network device inventory, configuration compliance map, exec config posture
 * brief, CRTA-sealed config evidence bundle.
 *
 * Inventions:
 *   NCMA (GP-#2545) Network Device Inventory      — catalog devices, roles, OS versions
 *   NCMB (GP-#2546) Config Baseline Engine        — capture & store golden configs
 *   NCMC (GP-#2547) Drift Detection Engine        — diff current vs baseline, drift score
 *   NCMD (GP-#2548) STIG Alignment Scorer         — map config state to 20 STIG checks
 *   NCME (GP-#2549) Config Change Control         — approve/deny config changes
 *   NCMF (GP-#2550) Firewall/ACL Rule Reviewer    — flag overly permissive rules
 *   NCMG (GP-#2551) Config Compliance Map         — NIST/CMMC/PCI per-device coverage
 *   NCMH (GP-#2552) Config History & Audit Trail  — versioned config archive
 *   NCMI (GP-#2553) Network Posture Brief         — CRTA-sealed exec config brief
 *   NCMJ (GP-#2554) Config Evidence Bundle        — CRTA-sealed full config audit pack
 *   NCMQ-CR         CRTA-sealed network config receipt
 *
 * Regulatory: NIST SP 800-53 CM-1–CM-11, CMMC L2 CM.2.061/CM.2.062/CM.3.068,
 *   DISA STIG (network devices), NIST SP 800-41 (firewall guidelines),
 *   PCI DSS 1.1/1.2/2.2, CIS Controls 11 (Secure Config), NSA NSM-8.
 *
 * Patent: GP-NP-161 (preparing). TOTAL_INVENTIONS = 1,259+ (adding 10).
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
  return `NCM-CRTA-${sha256(payload).slice(0, 32).toUpperCase()}`;
}

// ── NCMD: STIG checks catalog ──────────────────────────────────────────────────
const STIG_CHECKS: { id: string; name: string; severity: string }[] = [
  { id: "V-220505", name: "Disable unused services",                severity: "high"   },
  { id: "V-220506", name: "Enforce SSH for management access",       severity: "high"   },
  { id: "V-220507", name: "Set session timeout ≤10 min",            severity: "medium" },
  { id: "V-220508", name: "Minimum 15-char passwords enforced",      severity: "medium" },
  { id: "V-220509", name: "SNMP v3 with auth/priv only",            severity: "high"   },
  { id: "V-220510", name: "NTP configured with auth",               severity: "medium" },
  { id: "V-220511", name: "Logging to syslog server enabled",       severity: "medium" },
  { id: "V-220512", name: "OSPF/BGP authentication enabled",        severity: "high"   },
  { id: "V-220513", name: "No default credentials",                 severity: "high"   },
  { id: "V-220514", name: "Management plane ACL enforced",          severity: "high"   },
  { id: "V-220515", name: "Unused interfaces administratively down", severity: "medium" },
  { id: "V-220516", name: "VLAN 1 unused/isolated",                 severity: "medium" },
  { id: "V-220517", name: "Spanning-tree portfast bpduguard",       severity: "medium" },
  { id: "V-220518", name: "IP source routing disabled",             severity: "medium" },
  { id: "V-220519", name: "ICMP redirects disabled",                severity: "low"    },
  { id: "V-220520", name: "Proxy-ARP disabled on routed interfaces", severity: "low"   },
  { id: "V-220521", name: "uRPF enabled on edge interfaces",        severity: "medium" },
  { id: "V-220522", name: "Banner warning configured",              severity: "low"    },
  { id: "V-220523", name: "AAA authentication for all mgmt access", severity: "high"   },
  { id: "V-220524", name: "Crypto algorithm — AES-256 for SSH",     severity: "high"   },
];

// ── NCMF: common firewall rule risk patterns ──────────────────────────────────
const RULE_RISKS: { pattern: RegExp; label: string; severity: string }[] = [
  { pattern: /permit\s+any\s+any|allow\s+0\.0\.0\.0\/0\s+0\.0\.0\.0\/0/i, label: "Permit any-to-any — all traffic allowed", severity: "critical" },
  { pattern: /permit\s+tcp\s+any\s+any\s+eq\s+23\b/i, label: "Telnet open to any — plaintext remote access", severity: "high" },
  { pattern: /permit\s+tcp\s+any\s+any\s+eq\s+21\b/i, label: "FTP open to any — plaintext file transfer", severity: "high" },
  { pattern: /permit\s+tcp\s+any\s+any\s+eq\s+3389\b/i, label: "RDP open to any — lateral movement risk", severity: "high" },
  { pattern: /permit\s+udp\s+any\s+any\s+eq\s+161\b/i, label: "SNMP open to any — config read risk", severity: "medium" },
  { pattern: /deny\s+any/i, label: "Implicit deny-any present — explicit block", severity: "info" },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
export const ncmTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ncm_devices (
        id              SERIAL PRIMARY KEY,
        device_id       TEXT NOT NULL UNIQUE,
        hostname        TEXT NOT NULL,
        device_type     TEXT NOT NULL DEFAULT 'router',  -- router|switch|firewall|loadbalancer|vpn|wireless
        vendor          TEXT,
        model           TEXT,
        os_version      TEXT,
        management_ip   TEXT,
        location        TEXT,
        criticality     TEXT NOT NULL DEFAULT 'medium',  -- low|medium|high|critical
        is_active       BOOLEAN NOT NULL DEFAULT TRUE,
        baseline_hash   TEXT,
        last_checked    TIMESTAMPTZ,
        stig_score      INTEGER,
        drift_score     INTEGER NOT NULL DEFAULT 0,
        receipt_crta    TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ncm_baselines (
        id           SERIAL PRIMARY KEY,
        baseline_id  TEXT NOT NULL UNIQUE,
        device_id    TEXT NOT NULL,
        config_text  TEXT NOT NULL,
        config_hash  TEXT NOT NULL,
        version      INTEGER NOT NULL DEFAULT 1,
        captured_by  TEXT,
        is_current   BOOLEAN NOT NULL DEFAULT TRUE,
        receipt_crta TEXT,
        captured_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ncm_changes (
        id            SERIAL PRIMARY KEY,
        change_id     TEXT NOT NULL UNIQUE,
        device_id     TEXT NOT NULL,
        title         TEXT NOT NULL,
        description   TEXT,
        change_type   TEXT NOT NULL DEFAULT 'config_update',  -- config_update|firmware_upgrade|rule_change|baseline_reset
        status        TEXT NOT NULL DEFAULT 'pending',  -- pending|approved|denied|implemented|rolled_back
        risk_level    TEXT NOT NULL DEFAULT 'medium',   -- low|medium|high|critical
        requestor     TEXT,
        approver      TEXT,
        implemented_at TIMESTAMPTZ,
        receipt_crta  TEXT,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ncm_drift_events (
        id            SERIAL PRIMARY KEY,
        event_id      TEXT NOT NULL UNIQUE,
        device_id     TEXT NOT NULL,
        drift_score   INTEGER NOT NULL,
        diffs         JSONB,
        baseline_id   TEXT,
        detected_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        acknowledged  BOOLEAN NOT NULL DEFAULT FALSE,
        receipt_crta  TEXT
      );
      CREATE TABLE IF NOT EXISTS ncm_stig_results (
        id           SERIAL PRIMARY KEY,
        device_id    TEXT NOT NULL,
        check_id     TEXT NOT NULL,
        result       TEXT NOT NULL DEFAULT 'not_reviewed',  -- pass|fail|not_applicable|not_reviewed
        notes        TEXT,
        checked_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (device_id, check_id)
      );
      CREATE INDEX IF NOT EXISTS ncm_devices_type_idx      ON ncm_devices (device_type);
      CREATE INDEX IF NOT EXISTS ncm_devices_criticality_idx ON ncm_devices (criticality);
      CREATE INDEX IF NOT EXISTS ncm_baselines_device_idx  ON ncm_baselines (device_id);
      CREATE INDEX IF NOT EXISTS ncm_baselines_current_idx ON ncm_baselines (is_current);
      CREATE INDEX IF NOT EXISTS ncm_changes_status_idx    ON ncm_changes (status);
      CREATE INDEX IF NOT EXISTS ncm_drift_device_idx      ON ncm_drift_events (device_id);
      CREATE INDEX IF NOT EXISTS ncm_stig_device_idx       ON ncm_stig_results (device_id);
    `);
    console.log("[NCM] tables ready");
  } catch (err) {
    console.error("[NCM] table bootstrap error:", err);
  }
})();

// ── Routes ────────────────────────────────────────────────────────────────────

router.get("/ncm/spec", (_req, res) => {
  res.json({
    family: "FAM-NCM", name: "Network Configuration Monitor", patent: "GP-NP-161 (preparing)",
    inventions: [
      { id: "NCMA", gp: "GP-#2545", name: "Network Device Inventory",     route: "GET/POST /ncm/devices" },
      { id: "NCMB", gp: "GP-#2546", name: "Config Baseline Engine",       route: "POST /ncm/devices/:id/baseline" },
      { id: "NCMC", gp: "GP-#2547", name: "Drift Detection Engine",       route: "POST /ncm/devices/:id/check-drift + GET /ncm/drift" },
      { id: "NCMD", gp: "GP-#2548", name: "STIG Alignment Scorer",        route: "GET/POST /ncm/stig/:deviceId" },
      { id: "NCME", gp: "GP-#2549", name: "Config Change Control",        route: "GET/POST/PATCH /ncm/changes" },
      { id: "NCMF", gp: "GP-#2550", name: "Firewall/ACL Rule Reviewer",   route: "POST /ncm/review-rules" },
      { id: "NCMG", gp: "GP-#2551", name: "Config Compliance Map",        route: "GET /ncm/compliance/:deviceId" },
      { id: "NCMH", gp: "GP-#2552", name: "Config History & Audit Trail", route: "GET /ncm/baselines/:deviceId" },
      { id: "NCMI", gp: "GP-#2553", name: "Network Posture Brief",        route: "GET /ncm/brief" },
      { id: "NCMJ", gp: "GP-#2554", name: "Config Evidence Bundle",       route: "GET /ncm/evidence/:deviceId" },
    ],
    stig_checks: STIG_CHECKS.length,
    regulatory: ["NIST SP 800-53 CM-1–CM-11","CMMC CM.2.061/CM.2.062","DISA STIG Network","PCI DSS 1.1/1.2","CIS Control 11"],
  });
});

// NCMA: device inventory
router.post("/ncm/devices", async (req: Request, res: Response) => {
  await ncmTableReady;
  const { hostname, device_type = "router", vendor, model, os_version, management_ip, location, criticality = "medium" } = req.body as {
    hostname?: string; device_type?: string; vendor?: string; model?: string; os_version?: string;
    management_ip?: string; location?: string; criticality?: string;
  };
  if (!hostname) return void res.status(400).json({ error: "hostname required" });

  const deviceId = `DEV-${sha256(hostname + (management_ip ?? "")).slice(0,10).toUpperCase()}`;
  const crta = buildCrta({ deviceId, hostname, device_type });

  try {
    await pool.query(`
      INSERT INTO ncm_devices (device_id, hostname, device_type, vendor, model, os_version, management_ip, location, criticality, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (device_id) DO UPDATE SET
        hostname=EXCLUDED.hostname, os_version=EXCLUDED.os_version, management_ip=EXCLUDED.management_ip, updated_at=NOW()`,
      [deviceId, hostname, device_type, vendor ?? null, model ?? null, os_version ?? null, management_ip ?? null, location ?? null, criticality, crta]
    );
    res.json({ device_id: deviceId, hostname, device_type, criticality, receipt_crta: crta });
  } catch { res.status(500).json({ error: "device creation failed" }); }
});

router.get("/ncm/devices", async (req: Request, res: Response) => {
  await ncmTableReady;
  const device_type  = req.query.type as string | undefined;
  const criticality  = req.query.criticality as string | undefined;
  const limit        = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const where: string[] = ["is_active=TRUE"];
    const vals: unknown[] = [];
    if (device_type)  { vals.push(device_type);  where.push(`device_type=$${vals.length}`); }
    if (criticality)  { vals.push(criticality);  where.push(`criticality=$${vals.length}`); }
    vals.push(limit);
    const r = await pool.query(
      `SELECT * FROM ncm_devices WHERE ${where.join(" AND ")} ORDER BY criticality DESC, hostname LIMIT $${vals.length}`, vals
    );
    res.json({ devices: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// NCMB: capture baseline
router.post("/ncm/devices/:id/baseline", async (req: Request, res: Response) => {
  await ncmTableReady;
  const { config_text, captured_by } = req.body as { config_text?: string; captured_by?: string };
  if (!config_text) return void res.status(400).json({ error: "config_text required" });

  const configHash = sha256(config_text);
  const bsId = `BSL-${req.params.id}-${Date.now()}`;
  const crta = buildCrta({ bsId, deviceId: req.params.id, hash: configHash.slice(0,16) });

  try {
    // Deactivate prior baseline
    await pool.query(`UPDATE ncm_baselines SET is_current=FALSE WHERE device_id=$1`, [req.params.id]);
    // Get version number
    const vr = await pool.query<{ max: string }>(`SELECT MAX(version) AS max FROM ncm_baselines WHERE device_id=$1`, [req.params.id]);
    const version = Number(vr.rows[0]?.max ?? 0) + 1;

    await pool.query(`
      INSERT INTO ncm_baselines (baseline_id, device_id, config_text, config_hash, version, captured_by, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [bsId, req.params.id, config_text, configHash, version, captured_by ?? null, crta]
    );
    await pool.query(`UPDATE ncm_devices SET baseline_hash=$1, last_checked=NOW(), drift_score=0, updated_at=NOW() WHERE device_id=$2`,
      [configHash, req.params.id]);

    res.json({ baseline_id: bsId, device_id: req.params.id, version, config_hash: configHash, receipt_crta: crta });
  } catch { res.status(500).json({ error: "baseline capture failed" }); }
});

// NCMC: drift detection
router.post("/ncm/devices/:id/check-drift", async (req: Request, res: Response) => {
  await ncmTableReady;
  const { current_config } = req.body as { current_config?: string };
  if (!current_config) return void res.status(400).json({ error: "current_config required" });

  try {
    const bsl = await pool.query<{ config_text: string; config_hash: string; baseline_id: string }>(
      `SELECT config_text, config_hash, baseline_id FROM ncm_baselines WHERE device_id=$1 AND is_current=TRUE`, [req.params.id]
    );
    if (!bsl.rows.length) return void res.status(404).json({ error: "no baseline captured for this device" });

    const { config_text: bslText, config_hash: bslHash, baseline_id } = bsl.rows[0];
    const currentHash = sha256(current_config);
    const isDrifted = currentHash !== bslHash;

    // Simple line-diff
    const bslLines = new Set(bslText.split("\n").map(l => l.trim()).filter(Boolean));
    const curLines = new Set(current_config.split("\n").map(l => l.trim()).filter(Boolean));
    const added   = [...curLines].filter(l => !bslLines.has(l)).slice(0, 10);
    const removed = [...bslLines].filter(l => !curLines.has(l as string)).slice(0, 10);
    const driftScore = Math.min(100, (added.length + removed.length) * 5);

    const diffs = { added, removed, added_count: added.length, removed_count: removed.length };
    const crta = buildCrta({ type: "NCMC", deviceId: req.params.id, driftScore, isDrifted });

    if (isDrifted) {
      const evtId = `DRIFT-${Date.now()}`;
      await pool.query(`
        INSERT INTO ncm_drift_events (event_id, device_id, drift_score, diffs, baseline_id, receipt_crta)
        VALUES ($1,$2,$3,$4,$5,$6)`,
        [evtId, req.params.id, driftScore, JSON.stringify(diffs), baseline_id, crta]
      ).catch(() => {});
      await pool.query(`UPDATE ncm_devices SET drift_score=$1, last_checked=NOW(), updated_at=NOW() WHERE device_id=$2`,
        [driftScore, req.params.id]).catch(() => {});
    }

    res.json({ device_id: req.params.id, is_drifted: isDrifted, drift_score: driftScore, diffs, baseline_hash: bslHash, current_hash: currentHash, receipt_crta: crta });
  } catch { res.status(500).json({ error: "drift check failed" }); }
});

router.get("/ncm/drift", async (req: Request, res: Response) => {
  await ncmTableReady;
  const limit = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT e.*, d.hostname FROM ncm_drift_events e LEFT JOIN ncm_devices d ON d.device_id=e.device_id ORDER BY e.detected_at DESC LIMIT $1`, [limit]
    );
    res.json({ drift_events: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// NCMD: STIG alignment
router.get("/ncm/stig/:deviceId", async (req: Request, res: Response) => {
  await ncmTableReady;
  try {
    const results = await pool.query<{ check_id: string; result: string }>(
      `SELECT check_id, result FROM ncm_stig_results WHERE device_id=$1`, [req.params.deviceId]
    );
    const resultMap: Record<string, string> = {};
    results.rows.forEach(r => { resultMap[r.check_id] = r.result; });

    const checks = STIG_CHECKS.map(c => ({ ...c, result: resultMap[c.id] ?? "not_reviewed" }));
    const pass   = checks.filter(c => c.result === "pass").length;
    const fail   = checks.filter(c => c.result === "fail").length;
    const na     = checks.filter(c => c.result === "not_applicable").length;
    const nr     = checks.filter(c => c.result === "not_reviewed").length;
    const score  = checks.length > 0 ? Math.round(pass / (pass + fail + nr) * 100) : 0;

    res.json({
      device_id: req.params.deviceId, total: checks.length, pass, fail,
      not_applicable: na, not_reviewed: nr, stig_score: score, checks,
      nist_ref: "SP 800-53 CM-6 (Configuration Settings)",
    });
  } catch { res.status(500).json({ error: "STIG query failed" }); }
});

router.post("/ncm/stig/:deviceId", async (req: Request, res: Response) => {
  await ncmTableReady;
  const { check_id, result, notes } = req.body as { check_id?: string; result?: string; notes?: string };
  if (!check_id || !result) return void res.status(400).json({ error: "check_id and result required" });
  const validResults = ["pass","fail","not_applicable","not_reviewed"];
  if (!validResults.includes(result)) return void res.status(400).json({ error: `result must be: ${validResults.join("|")}` });

  try {
    await pool.query(`
      INSERT INTO ncm_stig_results (device_id, check_id, result, notes) VALUES ($1,$2,$3,$4)
      ON CONFLICT (device_id, check_id) DO UPDATE SET result=EXCLUDED.result, notes=EXCLUDED.notes, checked_at=NOW()`,
      [req.params.deviceId, check_id, result, notes ?? null]
    );
    // Update device stig_score
    const sr = await pool.query<{ pass: string; fail: string; nr: string }>(
      `SELECT SUM(CASE WHEN result='pass' THEN 1 ELSE 0 END) AS pass,
              SUM(CASE WHEN result='fail' THEN 1 ELSE 0 END) AS fail,
              SUM(CASE WHEN result='not_reviewed' THEN 1 ELSE 0 END) AS nr
       FROM ncm_stig_results WHERE device_id=$1`, [req.params.deviceId]
    );
    const s = sr.rows[0];
    const score = (Number(s.pass) + Number(s.fail) + Number(s.nr)) > 0
      ? Math.round(Number(s.pass) / (Number(s.pass) + Number(s.fail) + Number(s.nr)) * 100) : 0;
    await pool.query(`UPDATE ncm_devices SET stig_score=$1 WHERE device_id=$2`, [score, req.params.deviceId]);
    res.json({ ok: true, device_id: req.params.deviceId, check_id, result, stig_score: score });
  } catch { res.status(500).json({ error: "STIG update failed" }); }
});

// NCME: change control
router.post("/ncm/changes", async (req: Request, res: Response) => {
  await ncmTableReady;
  const { device_id, title, description, change_type = "config_update", risk_level = "medium", requestor } = req.body as {
    device_id?: string; title?: string; description?: string; change_type?: string; risk_level?: string; requestor?: string;
  };
  if (!device_id || !title) return void res.status(400).json({ error: "device_id and title required" });
  const changeId = `CHG-${Date.now()}`;
  const crta = buildCrta({ changeId, deviceId: device_id, title: title.slice(0,60) });
  try {
    await pool.query(`
      INSERT INTO ncm_changes (change_id, device_id, title, description, change_type, risk_level, requestor, receipt_crta)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [changeId, device_id, title, description ?? null, change_type, risk_level, requestor ?? null, crta]
    );
    res.json({ change_id: changeId, device_id, title, risk_level, status: "pending", receipt_crta: crta });
  } catch { res.status(500).json({ error: "change creation failed" }); }
});

router.patch("/ncm/changes/:id", async (req: Request, res: Response) => {
  await ncmTableReady;
  const { status, approver } = req.body as { status?: string; approver?: string };
  const valid = ["approved","denied","implemented","rolled_back"];
  if (!status || !valid.includes(status)) return void res.status(400).json({ error: `status must be: ${valid.join("|")}` });
  try {
    await pool.query(
      `UPDATE ncm_changes SET status=$1, approver=$2 ${status === "implemented" ? ", implemented_at=NOW()" : ""} WHERE change_id=$3`,
      [status, approver ?? null, req.params.id]
    );
    res.json({ ok: true, change_id: req.params.id, status });
  } catch { res.status(500).json({ error: "change update failed" }); }
});

router.get("/ncm/changes", async (req: Request, res: Response) => {
  await ncmTableReady;
  const status = req.query.status as string | undefined;
  const limit  = Math.min(50, Number(req.query.limit ?? 20));
  try {
    const r = await pool.query(
      `SELECT c.*, d.hostname FROM ncm_changes c LEFT JOIN ncm_devices d ON d.device_id=c.device_id ${status ? "WHERE c.status=$1" : ""} ORDER BY c.created_at DESC LIMIT ${status ? "$2" : "$1"}`,
      status ? [status, limit] : [limit]
    );
    res.json({ changes: r.rows, total: r.rowCount });
  } catch { res.status(500).json({ error: "query failed" }); }
});

// NCMF: firewall/ACL rule review
router.post("/ncm/review-rules", (req: Request, res: Response) => {
  const { rules, device_id } = req.body as { rules?: string; device_id?: string };
  if (!rules) return void res.status(400).json({ error: "rules required" });

  const findings = RULE_RISKS.filter(r => r.pattern.test(rules)).map(r => ({
    severity: r.severity, label: r.label,
  }));
  const critical = findings.filter(f => f.severity === "critical").length;
  const high     = findings.filter(f => f.severity === "high").length;
  const riskScore = Math.min(100, critical * 40 + high * 20 + findings.filter(f => f.severity === "medium").length * 10);

  const crta = buildCrta({ type: "NCMF", deviceId: device_id, riskScore });
  res.json({
    device_id, finding_count: findings.length, critical, high, risk_score: riskScore,
    findings, receipt_crta: crta,
    nist_ref: "SP 800-41 Rev 1 (Firewall Guidelines)",
    cmmc_ref: "CM.3.068",
  });
});

// NCMG: compliance map
router.get("/ncm/compliance/:deviceId", async (req: Request, res: Response) => {
  await ncmTableReady;
  try {
    const [dev, stig, changes, drift] = await Promise.all([
      pool.query(`SELECT * FROM ncm_devices WHERE device_id=$1`, [req.params.deviceId]),
      pool.query<{ pass: string; fail: string }>(
        `SELECT SUM(CASE WHEN result='pass' THEN 1 ELSE 0 END) AS pass, SUM(CASE WHEN result='fail' THEN 1 ELSE 0 END) AS fail FROM ncm_stig_results WHERE device_id=$1`,
        [req.params.deviceId]
      ),
      pool.query<{ total: string; implemented: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN status='implemented' THEN 1 ELSE 0 END) AS implemented FROM ncm_changes WHERE device_id=$1`,
        [req.params.deviceId]
      ),
      pool.query<{ unacked: string }>(
        `SELECT SUM(CASE WHEN NOT acknowledged THEN 1 ELSE 0 END) AS unacked FROM ncm_drift_events WHERE device_id=$1`,
        [req.params.deviceId]
      ),
    ]);
    if (!dev.rows.length) return void res.status(404).json({ error: "device not found" });
    const d = dev.rows[0] as { stig_score: number | null; drift_score: number };
    const stigScore = d.stig_score ?? 0;
    const driftScore = d.drift_score ?? 0;
    const changeCompliance = Number(changes.rows[0]?.total ?? 0) > 0
      ? Math.round(Number(changes.rows[0]?.implemented ?? 0) / Number(changes.rows[0]?.total ?? 1) * 100) : 100;
    const configScore = Math.round((stigScore + changeCompliance + Math.max(0, 100 - driftScore)) / 3);

    res.json({
      device_id: req.params.deviceId, device: dev.rows[0],
      stig_score: stigScore, drift_score: driftScore,
      change_compliance_pct: changeCompliance, unacknowledged_drifts: Number(drift.rows[0]?.unacked ?? 0),
      config_compliance_score: configScore,
      frameworks: {
        "NIST CM-6": stigScore >= 80 ? "covered" : "partial",
        "CMMC CM.2.061": changeCompliance >= 90 ? "covered" : "partial",
        "CMMC CM.2.062": driftScore < 20 ? "covered" : "partial",
        "PCI DSS 2.2": stigScore >= 70 ? "covered" : "partial",
        "CIS Control 11": configScore >= 70 ? "covered" : "partial",
      },
    });
  } catch { res.status(500).json({ error: "compliance map failed" }); }
});

// NCMH: config history
router.get("/ncm/baselines/:deviceId", async (req: Request, res: Response) => {
  await ncmTableReady;
  try {
    const r = await pool.query(
      `SELECT baseline_id, device_id, config_hash, version, is_current, captured_by, captured_at FROM ncm_baselines WHERE device_id=$1 ORDER BY version DESC LIMIT 10`,
      [req.params.deviceId]
    );
    res.json({ device_id: req.params.deviceId, baselines: r.rows });
  } catch { res.status(500).json({ error: "history query failed" }); }
});

// NCMI: network posture brief
router.get("/ncm/brief", async (_req: Request, res: Response) => {
  await ncmTableReady;
  try {
    const [devStats, driftStats, changeStats, stigStats] = await Promise.all([
      pool.query<{ total: string; active: string; avg_stig: string; avg_drift: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN is_active THEN 1 ELSE 0 END) AS active,
           ROUND(AVG(stig_score),1) AS avg_stig, ROUND(AVG(drift_score),1) AS avg_drift FROM ncm_devices`
      ),
      pool.query<{ total: string; unacked: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN NOT acknowledged THEN 1 ELSE 0 END) AS unacked FROM ncm_drift_events`
      ),
      pool.query<{ total: string; pending: string }>(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending FROM ncm_changes`
      ),
      pool.query<{ fail_count: string }>(
        `SELECT COUNT(*) AS fail_count FROM ncm_stig_results WHERE result='fail'`
      ),
    ]);
    const ds = devStats.rows[0];
    const crta = buildCrta({ type: "NCMI", total: ds?.total });
    res.json({
      device_count: Number(ds?.total ?? 0), active_devices: Number(ds?.active ?? 0),
      avg_stig_score: Number(ds?.avg_stig ?? 0), avg_drift_score: Number(ds?.avg_drift ?? 0),
      total_drift_events: Number(driftStats.rows[0]?.total ?? 0),
      unacknowledged_drifts: Number(driftStats.rows[0]?.unacked ?? 0),
      total_changes: Number(changeStats.rows[0]?.total ?? 0),
      pending_changes: Number(changeStats.rows[0]?.pending ?? 0),
      stig_fail_count: Number(stigStats.rows[0]?.fail_count ?? 0),
      regulatory_refs: ["NIST SP 800-53 CM-1–CM-11","DISA STIG Network Devices","CMMC CM.2.061/CM.2.062","CIS Control 11"],
      receipt_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "brief failed" }); }
});

// NCMJ: evidence bundle
router.get("/ncm/evidence/:deviceId", async (req: Request, res: Response) => {
  await ncmTableReady;
  try {
    const [dev, bsl, stig, drift, changes] = await Promise.all([
      pool.query(`SELECT * FROM ncm_devices WHERE device_id=$1`, [req.params.deviceId]),
      pool.query(`SELECT baseline_id, config_hash, version, is_current, captured_at FROM ncm_baselines WHERE device_id=$1 ORDER BY version DESC LIMIT 5`, [req.params.deviceId]),
      pool.query(`SELECT check_id, result FROM ncm_stig_results WHERE device_id=$1`, [req.params.deviceId]),
      pool.query(`SELECT event_id, drift_score, detected_at, acknowledged FROM ncm_drift_events WHERE device_id=$1 ORDER BY detected_at DESC LIMIT 10`, [req.params.deviceId]),
      pool.query(`SELECT change_id, title, status, risk_level, created_at FROM ncm_changes WHERE device_id=$1 ORDER BY created_at DESC LIMIT 10`, [req.params.deviceId]),
    ]);
    if (!dev.rows.length) return void res.status(404).json({ error: "device not found" });
    const crta = buildCrta({ type: "NCMJ", deviceId: req.params.deviceId });
    res.json({
      bundle_id: `EVID-NCM-${req.params.deviceId}`,
      device: dev.rows[0], baselines: bsl.rows, stig_results: stig.rows,
      drift_events: drift.rows, change_history: changes.rows,
      stig_check_catalog: STIG_CHECKS,
      nist_refs: ["SP 800-53 CM-1–CM-11","SP 800-53 CM-6 (Config Settings)"],
      cmmc_practices: ["CM.2.061","CM.2.062","CM.3.068"],
      bundle_crta: crta, generated_at: new Date().toISOString(),
    });
  } catch { res.status(500).json({ error: "evidence failed" }); }
});

// GET /ncm/stats
router.get("/ncm/stats", async (_req: Request, res: Response) => {
  await ncmTableReady;
  try {
    const [d, dr, ch] = await Promise.all([
      pool.query<{ total: string; avg_stig: string; avg_drift: string }>(
        `SELECT COUNT(*) AS total, ROUND(AVG(stig_score),1) AS avg_stig, ROUND(AVG(drift_score),1) AS avg_drift FROM ncm_devices WHERE is_active=TRUE`
      ),
      pool.query<{ unacked: string }>(`SELECT SUM(CASE WHEN NOT acknowledged THEN 1 ELSE 0 END) AS unacked FROM ncm_drift_events`),
      pool.query<{ pending: string }>(`SELECT SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending FROM ncm_changes`),
    ]);
    res.json({
      total_devices: Number(d.rows[0]?.total ?? 0),
      avg_stig_score: Number(d.rows[0]?.avg_stig ?? 0),
      avg_drift_score: Number(d.rows[0]?.avg_drift ?? 0),
      unacknowledged_drifts: Number(dr.rows[0]?.unacked ?? 0),
      pending_changes: Number(ch.rows[0]?.pending ?? 0),
    });
  } catch { res.status(500).json({ error: "stats failed" }); }
});

export default router;
