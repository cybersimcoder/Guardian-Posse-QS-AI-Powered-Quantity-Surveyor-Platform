/**
 * SpiderClaw Offline Business Ops — Agentic Automation Hub
 *
 * Runs on a Raspberry Pi on the local network. When OFFLINE, tasks are queued
 * and executed by the local Ollama agent. When ONLINE, Zapier webhooks and the
 * GP MCP server at gpcybersecurity.com are available for N8N-style automation.
 *
 * Network security is passive by default — the Pi discovers devices, flags
 * findings, and queues every remediation for human approval before acting.
 * Nothing on the network breaks without an explicit approve.
 *
 * Principles:
 *  - Offline-first: every operation degrades gracefully without internet
 *  - Human approval gate: any action that touches the network requires approval
 *  - Zapier + MCP only activate when online (MARKETING_API_KEY Bearer)
 *  - N8N-style workflows: trigger → steps → optional approval → execute
 */

import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import crypto from "node:crypto";
import net from "node:net";
import fs from "node:fs";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { sealProjectEnclave } from "./pqe-enclave.js";

const router = Router();

const MK = () => process.env.MARKETING_API_KEY ?? "";
const GP  = "https://gpcybersecurity.com";

function nanoid() { return crypto.randomBytes(8).toString("hex"); }
function nowIso() { return new Date().toISOString(); }

// ── Connectivity check ────────────────────────────────────────────────────────
async function isOnline(): Promise<boolean> {
  try {
    const r = await fetchWithTimeout(`${GP}/api/healthz`, { method: "HEAD" }, 3000);
    return r.ok || r.status < 500;
  } catch { return false; }
}

// ── Table bootstrap ───────────────────────────────────────────────────────────
async function ensureTables() {
  await pool.query(`
    -- Task queue: offline tasks run via local AI; online tasks via Zapier/MCP
    CREATE TABLE IF NOT EXISTS offline_ops_tasks (
      id                TEXT PRIMARY KEY,
      title             TEXT NOT NULL,
      description       TEXT,
      task_type         TEXT NOT NULL DEFAULT 'ai_local',
      payload           JSONB NOT NULL DEFAULT '{}',
      status            TEXT NOT NULL DEFAULT 'queued',
      requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
      priority          TEXT NOT NULL DEFAULT 'normal',
      source            TEXT NOT NULL DEFAULT 'manual',
      workflow_id       TEXT,
      result            JSONB,
      approved_by       TEXT,
      approved_at       TIMESTAMPTZ,
      executed_at       TIMESTAMPTZ,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- N8N-style workflow definitions
    CREATE TABLE IF NOT EXISTS offline_ops_workflows (
      id             TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      description    TEXT,
      trigger_type   TEXT NOT NULL DEFAULT 'manual',
      trigger_config JSONB NOT NULL DEFAULT '{}',
      steps          JSONB NOT NULL DEFAULT '[]',
      active         BOOLEAN NOT NULL DEFAULT TRUE,
      run_offline    BOOLEAN NOT NULL DEFAULT TRUE,
      run_online     BOOLEAN NOT NULL DEFAULT TRUE,
      last_run_at    TIMESTAMPTZ,
      run_count      INT NOT NULL DEFAULT 0,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Network security findings — passive scan, human-approved remediation
    CREATE TABLE IF NOT EXISTS network_scan_findings (
      id              TEXT PRIMARY KEY,
      device_ip       TEXT,
      device_mac      TEXT,
      device_name     TEXT,
      finding_type    TEXT NOT NULL,
      severity        TEXT NOT NULL DEFAULT 'medium',
      description     TEXT NOT NULL,
      recommendation  TEXT NOT NULL,
      auto_fixable    BOOLEAN NOT NULL DEFAULT FALSE,
      status          TEXT NOT NULL DEFAULT 'pending',
      approved_by     TEXT,
      found_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at     TIMESTAMPTZ
    );

    -- Zapier webhook configs stored per workflow/trigger
    CREATE TABLE IF NOT EXISTS zapier_webhook_configs (
      id           TEXT PRIMARY KEY,
      name         TEXT NOT NULL,
      webhook_url  TEXT NOT NULL,
      event_type   TEXT NOT NULL DEFAULT 'task_complete',
      active       BOOLEAN NOT NULL DEFAULT TRUE,
      last_fired   TIMESTAMPTZ,
      fire_count   INT NOT NULL DEFAULT 0,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

// ── Seed default workflows if none exist ──────────────────────────────────────
async function seedDefaults() {
  const { rows } = await pool.query(`SELECT COUNT(*) FROM offline_ops_workflows`);
  if (parseInt((rows[0] as { count: string }).count) > 0) return;

  const defaults = [
    {
      id: nanoid(), name: "Network Security Baseline Scan",
      description: "Passive ARP scan on startup — discovers devices and flags new or risky entries for human review.",
      trigger_type: "online_restore", trigger_config: { interval_minutes: 60 },
      steps: JSON.stringify([
        { id: 1, type: "network_scan",    label: "Scan ARP table",           config: { passive: true }, requires_approval: false },
        { id: 2, type: "ai_local",        label: "Analyze findings (local AI)", config: { prompt: "Review network findings and summarize risk" }, requires_approval: false },
        { id: 3, type: "approval_gate",   label: "Human reviews findings",   config: { timeout_hours: 24 }, requires_approval: true },
        { id: 4, type: "notification",    label: "Notify via Zapier (online)", config: { event: "security_scan_complete" }, requires_approval: false },
      ]),
      run_offline: true, run_online: true,
    },
    {
      id: nanoid(), name: "Daily Compliance Briefing",
      description: "Local AI summarizes compliance posture from SpiderClaw evidence each morning. Syncs to GP when online.",
      trigger_type: "schedule", trigger_config: { cron: "0 8 * * *" },
      steps: JSON.stringify([
        { id: 1, type: "ai_local",   label: "Generate daily briefing (local AI)", config: { task: "compliance_summary" }, requires_approval: false },
        { id: 2, type: "zapier",     label: "Push to Zapier (online only)",       config: { event: "daily_briefing" }, requires_approval: false },
        { id: 3, type: "mcp",        label: "Sync to GP MCP server",             config: { tool: "compliance.ingest" }, requires_approval: false },
      ]),
      run_offline: true, run_online: true,
    },
    {
      id: nanoid(), name: "New Device Quarantine Check",
      description: "When a new device joins the network, AI assesses risk and queues a human approval before allowing full access.",
      trigger_type: "network_event", trigger_config: { event: "new_device" },
      steps: JSON.stringify([
        { id: 1, type: "ai_local",      label: "Assess device risk (local AI)",    config: { task: "device_risk_assessment" }, requires_approval: false },
        { id: 2, type: "approval_gate", label: "Admin approves or blocks device",  config: { default_action: "allow", timeout_hours: 1 }, requires_approval: true },
        { id: 3, type: "mcp",           label: "Log to GP MCP (online)",           config: { tool: "network.device_log" }, requires_approval: false },
      ]),
      run_offline: true, run_online: true,
    },
    {
      id: nanoid(), name: "Zapier Inbound → Local Task",
      description: "Receives a Zapier webhook from gpcybersecurity.com and creates a local task for the AI agent to handle offline.",
      trigger_type: "zapier_inbound", trigger_config: { source: "gpcybersecurity.com" },
      steps: JSON.stringify([
        { id: 1, type: "ai_local",   label: "Process inbound task (local AI)", config: { task: "execute_zapier_payload" }, requires_approval: false },
        { id: 2, type: "approval_gate", label: "Approve if action touches network", config: { condition: "network_action" }, requires_approval: true },
        { id: 3, type: "zapier",     label: "Reply with result (online)",       config: { event: "task_result" }, requires_approval: false },
      ]),
      run_offline: true, run_online: true,
    },
    {
      id: nanoid(), name: "MCP Tool Execution",
      description: "Invokes a tool on the GP MCP server when online; falls back to local AI equivalent when offline.",
      trigger_type: "manual", trigger_config: {},
      steps: JSON.stringify([
        { id: 1, type: "connectivity_check", label: "Check online status",             config: {}, requires_approval: false },
        { id: 2, type: "mcp",               label: "Call GP MCP tool (online)",        config: { tool: "auto" }, requires_approval: false },
        { id: 3, type: "ai_local",          label: "Local AI fallback (offline only)", config: { task: "mcp_fallback" }, requires_approval: false },
        { id: 4, type: "approval_gate",     label: "Human confirms result",            config: { optional: true }, requires_approval: true },
      ]),
      run_offline: true, run_online: true,
    },
  ];

  for (const w of defaults) {
    await pool.query(
      `INSERT INTO offline_ops_workflows
         (id, name, description, trigger_type, trigger_config, steps, run_offline, run_online)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
      [w.id, w.name, w.description, w.trigger_type,
       JSON.stringify(w.trigger_config), w.steps, w.run_offline, w.run_online]
    );
  }
}

// ── Network: read ARP table (passive — no packets sent) ───────────────────────
interface ArpEntry { ip: string; mac: string; iface: string; }

function readArpTable(): ArpEntry[] {
  try {
    const raw = fs.readFileSync("/proc/net/arp", "utf8");
    return raw.split("\n").slice(1)
      .map(line => {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 6 || parts[3] === "00:00:00:00:00:00") return null;
        return { ip: parts[0]!, mac: parts[3]!, iface: parts[5]! };
      })
      .filter((e): e is ArpEntry => e !== null);
  } catch {
    // Not Linux / no /proc/net/arp — simulate empty
    return [];
  }
}

// Passive TCP probe — attempt connect, close immediately, don't send any data
async function probePort(ip: string, port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise(resolve => {
    const s = new net.Socket();
    const done = (result: boolean) => { s.destroy(); resolve(result); };
    s.setTimeout(timeoutMs);
    s.on("connect",  () => done(true));
    s.on("timeout",  () => done(false));
    s.on("error",    () => done(false));
    s.connect(port, ip);
  });
}

const RISKY_PORTS: { port: number; name: string; severity: "low"|"medium"|"high"|"critical"; reason: string; recommendation: string }[] = [
  { port: 23,   name: "Telnet",        severity: "critical", reason: "Telnet transmits credentials in plaintext.",           recommendation: "Disable Telnet. Enable SSH with key-based auth." },
  { port: 21,   name: "FTP",           severity: "high",     reason: "FTP transmits data in plaintext.",                    recommendation: "Replace FTP with SFTP or FTPS." },
  { port: 80,   name: "HTTP",          severity: "medium",   reason: "HTTP traffic is unencrypted.",                        recommendation: "Redirect HTTP to HTTPS. Enable HSTS." },
  { port: 8080, name: "HTTP-Alt",      severity: "medium",   reason: "Alternate HTTP port — often unencrypted admin UI.",   recommendation: "Audit what service runs here. Enforce TLS." },
  { port: 445,  name: "SMB",           severity: "high",     reason: "SMB exposed on network — ransomware attack surface.", recommendation: "Restrict SMB to trusted hosts only via firewall." },
  { port: 3389, name: "RDP",           severity: "high",     reason: "RDP exposed — common brute-force target.",            recommendation: "Move RDP behind VPN or disable if not needed." },
  { port: 5900, name: "VNC",           severity: "high",     reason: "VNC exposed on network.",                             recommendation: "Restrict VNC to localhost; use SSH tunnel." },
  { port: 161,  name: "SNMP",          severity: "medium",   reason: "SNMP v1/v2 uses community strings.",                 recommendation: "Upgrade to SNMPv3 or disable SNMP." },
];

// ── GET /offline-ops/status ───────────────────────────────────────────────────
router.get("/offline-ops/status", async (_req, res) => {
  try {
    await ensureTables();
    await seedDefaults();
    const online = await isOnline();

    const [taskQ, wfQ, findingQ, zapQ] = await Promise.all([
      pool.query(`SELECT status, COUNT(*) FROM offline_ops_tasks GROUP BY status`),
      pool.query(`SELECT COUNT(*) FROM offline_ops_workflows WHERE active=TRUE`),
      pool.query(`SELECT COUNT(*) FROM network_scan_findings WHERE status='pending'`),
      pool.query(`SELECT COUNT(*) FROM zapier_webhook_configs WHERE active=TRUE`),
    ]);

    const tasksByStatus: Record<string, number> = {};
    for (const r of taskQ.rows as { status: string; count: string }[])
      tasksByStatus[r.status] = parseInt(r.count);

    res.json({
      online,
      mode: online ? "online" : "offline",
      mcpAvailable: online && !!MK(),
      zapierAvailable: online && !!MK(),
      tasks: tasksByStatus,
      activeWorkflows:  parseInt((wfQ.rows[0] as { count: string }).count),
      pendingFindings:  parseInt((findingQ.rows[0] as { count: string }).count),
      activeZapierHooks: parseInt((zapQ.rows[0] as { count: string }).count),
    });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── GET /offline-ops/tasks ────────────────────────────────────────────────────
router.get("/offline-ops/tasks", async (req, res) => {
  try {
    await ensureTables();
    const status = req.query.status as string | undefined;
    const { rows } = await pool.query(
      `SELECT * FROM offline_ops_tasks
       ${status ? "WHERE status=$1" : ""}
       ORDER BY
         CASE priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
         created_at DESC
       LIMIT 100`,
      status ? [status] : []
    );
    res.json({ tasks: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/task ────────────────────────────────────────────────────
router.post("/offline-ops/task", async (req, res) => {
  try {
    await ensureTables();
    const { title, description, task_type = "ai_local", payload = {},
            priority = "normal", source = "manual", workflow_id,
            requires_approval } = req.body as {
      title?: string; description?: string; task_type?: string;
      payload?: object; priority?: string; source?: string;
      workflow_id?: string; requires_approval?: boolean;
    };
    if (!title) return res.status(400).json({ error: "title required." });

    // Network-touching tasks always require approval
    const needsApproval = requires_approval ??
      ["network_change", "firewall", "device_block"].includes(task_type);
    const status = needsApproval ? "pending_approval" : "queued";

    const id = nanoid();
    await pool.query(
      `INSERT INTO offline_ops_tasks
         (id, title, description, task_type, payload, status, requires_approval, priority, source, workflow_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id, title, description ?? null, task_type, JSON.stringify(payload),
       status, needsApproval, priority, source, workflow_id ?? null]
    );
    res.json({ ok: true, taskId: id, status });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── PUT /offline-ops/task/:id/approve ────────────────────────────────────────
router.put("/offline-ops/task/:id/approve", async (req, res) => {
  try {
    await ensureTables();
    const approvedBy = (req.body as { approvedBy?: string }).approvedBy ?? "admin";
    await pool.query(
      `UPDATE offline_ops_tasks
       SET status='queued', approved_by=$1, approved_at=NOW()
       WHERE id=$2 AND status='pending_approval'`,
      [approvedBy, req.params.id]
    );
    res.json({ ok: true, taskId: req.params.id, status: "queued" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── PUT /offline-ops/task/:id/reject ─────────────────────────────────────────
router.put("/offline-ops/task/:id/reject", async (req, res) => {
  try {
    await ensureTables();
    await pool.query(
      `UPDATE offline_ops_tasks SET status='rejected' WHERE id=$1`, [req.params.id]
    );
    res.json({ ok: true, taskId: req.params.id, status: "rejected" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── GET /offline-ops/workflows ────────────────────────────────────────────────
router.get("/offline-ops/workflows", async (_req, res) => {
  try {
    await ensureTables();
    await seedDefaults();
    const { rows } = await pool.query(
      `SELECT * FROM offline_ops_workflows ORDER BY created_at ASC`
    );
    res.json({ workflows: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/workflow ────────────────────────────────────────────────
router.post("/offline-ops/workflow", async (req, res) => {
  try {
    await ensureTables();
    const { name, description, trigger_type = "manual", trigger_config = {},
            steps = [], run_offline = true, run_online = true } = req.body as {
      name?: string; description?: string; trigger_type?: string;
      trigger_config?: object; steps?: unknown[]; run_offline?: boolean; run_online?: boolean;
    };
    if (!name) return res.status(400).json({ error: "name required." });
    const id = nanoid();
    await pool.query(
      `INSERT INTO offline_ops_workflows
         (id, name, description, trigger_type, trigger_config, steps, run_offline, run_online)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, name, description ?? null, trigger_type, JSON.stringify(trigger_config),
       JSON.stringify(steps), run_offline, run_online]
    );
    res.json({ ok: true, workflowId: id });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── PUT /offline-ops/workflow/:id/toggle ─────────────────────────────────────
router.put("/offline-ops/workflow/:id/toggle", async (req, res) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `UPDATE offline_ops_workflows SET active = NOT active WHERE id=$1 RETURNING active`,
      [req.params.id]
    );
    res.json({ ok: true, active: (rows[0] as { active: boolean })?.active });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/workflow/:id/run ───────────────────────────────────────
router.post("/offline-ops/workflow/:id/run", async (req, res) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT * FROM offline_ops_workflows WHERE id=$1`, [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: "Workflow not found." });
    const wf = rows[0] as { id: string; name: string; steps: unknown[]; active: boolean };
    if (!wf.active) return res.status(400).json({ error: "Workflow is inactive." });

    const online = await isOnline();
    const steps: { type: string; label: string; requires_approval: boolean }[] =
      Array.isArray(wf.steps) ? wf.steps as { type: string; label: string; requires_approval: boolean }[] : [];

    // Create a task for each non-approval step
    const taskIds: string[] = [];
    for (const step of steps) {
      if (step.type === "approval_gate") continue; // surfaced as pending_approval on prior tasks
      const needsApproval = step.requires_approval ||
        step.type === "network_change" || step.type === "firewall";
      const skipWhenOffline = !online && (step.type === "zapier" || step.type === "mcp");

      const id = nanoid();
      await pool.query(
        `INSERT INTO offline_ops_tasks
           (id, title, task_type, payload, status, requires_approval, source, workflow_id)
         VALUES ($1,$2,$3,$4,$5,$6,'workflow',$7)`,
        [id, step.label, step.type,
         JSON.stringify({ workflowId: wf.id, skipOffline: skipWhenOffline }),
         needsApproval ? "pending_approval" : skipWhenOffline ? "queued_online_only" : "queued",
         needsApproval, wf.id]
      );
      taskIds.push(id);
    }

    await pool.query(
      `UPDATE offline_ops_workflows SET last_run_at=NOW(), run_count=run_count+1 WHERE id=$1`,
      [wf.id]
    );

    res.json({ ok: true, workflowId: wf.id, tasksCreated: taskIds.length, taskIds, online });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── GET /offline-ops/network-scan ─────────────────────────────────────────────
router.get("/offline-ops/network-scan", async (_req, res) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT * FROM network_scan_findings ORDER BY
         CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
         found_at DESC
       LIMIT 200`
    );
    res.json({ findings: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/network-scan/run ────────────────────────────────────────
// Passive ARP read + targeted port probes on discovered devices.
// Never modifies the network — only reads and reports.
router.post("/offline-ops/network-scan/run", async (req, res) => {
  try {
    await ensureTables();
    const devices = readArpTable();
    const newFindings: { id: string; ip: string; finding_type: string; severity: string }[] = [];

    // Track seen IPs for new-device detection
    const { rows: knownRows } = await pool.query(
      `SELECT DISTINCT device_ip FROM network_scan_findings`
    );
    const knownIps = new Set((knownRows as { device_ip: string }[]).map(r => r.device_ip));

    for (const device of devices) {
      // Flag new (previously unseen) devices
      if (!knownIps.has(device.ip)) {
        const id = nanoid();
        await pool.query(
          `INSERT INTO network_scan_findings
             (id, device_ip, device_mac, finding_type, severity, description, recommendation)
           VALUES ($1,$2,$3,'new_device','medium',$4,$5)
           ON CONFLICT DO NOTHING`,
          [id, device.ip, device.mac,
           `New device detected on network: ${device.ip} (MAC: ${device.mac})`,
           "Verify this is a known and authorized device. If unknown, isolate and investigate."]
        );
        newFindings.push({ id, ip: device.ip, finding_type: "new_device", severity: "medium" });
      }

      // Passive port probes — TCP connect only, no data sent
      const probeResults = await Promise.all(
        RISKY_PORTS.map(async p => ({ ...p, open: await probePort(device.ip, p.port) }))
      );

      for (const probe of probeResults.filter(p => p.open)) {
        // Check if we already have a pending finding for this
        const { rows: existing } = await pool.query(
          `SELECT id FROM network_scan_findings
           WHERE device_ip=$1 AND finding_type=$2 AND status='pending'`,
          [device.ip, `open_port_${probe.port}`]
        );
        if (existing.length > 0) continue;

        const id = nanoid();
        await pool.query(
          `INSERT INTO network_scan_findings
             (id, device_ip, device_mac, finding_type, severity, description, recommendation)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [id, device.ip, device.mac,
           `open_port_${probe.port}`, probe.severity,
           `${probe.name} (port ${probe.port}) is open on ${device.ip}. ${probe.reason}`,
           probe.recommendation]
        );
        newFindings.push({ id, ip: device.ip, finding_type: `open_port_${probe.port}`, severity: probe.severity });
      }
    }

    res.json({
      ok: true,
      devicesScanned: devices.length,
      newFindings: newFindings.length,
      findings: newFindings,
      note: "Passive scan only — no network modifications made. Remediation requires human approval.",
    });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── PUT /offline-ops/network-scan/:id/approve ────────────────────────────────
router.put("/offline-ops/network-scan/:id/approve", async (req, res) => {
  try {
    await ensureTables();
    const approvedBy = (req.body as { approvedBy?: string }).approvedBy ?? "admin";
    await pool.query(
      `UPDATE network_scan_findings
       SET status='approved_fix', approved_by=$1, resolved_at=NOW()
       WHERE id=$2`,
      [approvedBy, req.params.id]
    );
    res.json({ ok: true, id: req.params.id, status: "approved_fix" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── PUT /offline-ops/network-scan/:id/ignore ─────────────────────────────────
router.put("/offline-ops/network-scan/:id/ignore", async (req, res) => {
  try {
    await ensureTables();
    await pool.query(
      `UPDATE network_scan_findings SET status='ignored', resolved_at=NOW() WHERE id=$1`,
      [req.params.id]
    );
    res.json({ ok: true, id: req.params.id, status: "ignored" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/zapier/trigger ─────────────────────────────────────────
// Fire a named Zapier webhook. Only works when online + MARKETING_API_KEY set.
router.post("/offline-ops/zapier/trigger", async (req, res) => {
  const online = await isOnline();
  if (!online) {
    // Queue the trigger for when connectivity is restored
    const id = nanoid();
    await pool.query(
      `INSERT INTO offline_ops_tasks
         (id, title, task_type, payload, status, source)
       VALUES ($1,'Queued Zapier trigger (offline)','zapier',$2,'queued_online_only','zapier')`,
      [id, JSON.stringify(req.body)]
    );
    return res.json({ ok: false, queued: true, taskId: id, reason: "Offline — trigger queued for when connectivity restores." });
  }
  if (!MK()) return res.status(503).json({ error: "MARKETING_API_KEY not configured." });

  try {
    await ensureTables();
    const { webhookUrl, event, payload = {} } = req.body as {
      webhookUrl?: string; event?: string; payload?: object;
    };

    let targetUrl = webhookUrl;
    if (!targetUrl && event) {
      // Look up registered hook
      const { rows } = await pool.query(
        `SELECT webhook_url FROM zapier_webhook_configs WHERE event_type=$1 AND active=TRUE LIMIT 1`,
        [event]
      );
      targetUrl = (rows[0] as { webhook_url: string } | undefined)?.webhook_url;
    }
    if (!targetUrl) return res.status(400).json({ error: "No webhookUrl or registered event hook found." });

    const body = JSON.stringify({
      source: "guardian-posse-pi",
      event,
      timestamp: nowIso(),
      ...payload,
    });

    const r = await fetchWithTimeout(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${MK()}`,
        "X-GP-Source": "offline-ops",
      },
      body,
    }, 8000).catch(() => null);

    if (event) {
      await pool.query(
        `UPDATE zapier_webhook_configs SET last_fired=NOW(), fire_count=fire_count+1
         WHERE event_type=$1`, [event]
      );
    }

    res.json({ ok: r?.ok ?? false, status: r?.status ?? "unreachable", event, queued: false });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── GET /offline-ops/mcp/status ───────────────────────────────────────────────
router.get("/offline-ops/mcp/status", async (_req, res) => {
  try {
    const online = await isOnline();
    if (!online) return res.json({ available: false, reason: "offline" });
    if (!MK())   return res.json({ available: false, reason: "MARKETING_API_KEY not set" });

    const r = await fetchWithTimeout(`${GP}/api/mcp/status`, {
      headers: { "Authorization": `Bearer ${MK()}` },
    }, 4000).catch(() => null);

    res.json({
      available: r?.ok ?? false,
      status:    r?.status ?? "unreachable",
      endpoint:  `${GP}/api/mcp`,
    });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/mcp/invoke ─────────────────────────────────────────────
// Invoke a tool on the GP MCP server. Falls back to queuing if offline.
router.post("/offline-ops/mcp/invoke", async (req, res) => {
  const online = await isOnline();
  if (!online) {
    const id = nanoid();
    await pool.query(
      `INSERT INTO offline_ops_tasks
         (id, title, task_type, payload, status, source)
       VALUES ($1,'Queued MCP invocation (offline)','mcp',$2,'queued_online_only','mcp')`,
      [id, JSON.stringify(req.body)]
    );
    return res.json({ ok: false, queued: true, taskId: id, reason: "Offline — MCP call queued for when connectivity restores." });
  }
  if (!MK()) return res.status(503).json({ error: "MARKETING_API_KEY not configured." });

  try {
    const { tool, args = {} } = req.body as { tool?: string; args?: object };
    if (!tool) return res.status(400).json({ error: "tool required." });

    const r = await fetchWithTimeout(`${GP}/api/mcp/invoke`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${MK()}`,
        "X-GP-Source": "offline-ops-pi",
      },
      body: JSON.stringify({ tool, args, timestamp: nowIso() }),
    }, 10000).catch(() => null);

    const result = r?.ok ? await r.json().catch(() => null) : null;
    res.json({ ok: r?.ok ?? false, tool, result, status: r?.status ?? "unreachable" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── GET /offline-ops/zapier-hooks ─────────────────────────────────────────────
router.get("/offline-ops/zapier-hooks", async (_req, res) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(`SELECT * FROM zapier_webhook_configs ORDER BY created_at DESC`);
    res.json({ hooks: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/zapier-hooks ────────────────────────────────────────────
router.post("/offline-ops/zapier-hooks", async (req, res) => {
  try {
    await ensureTables();
    const { name, webhook_url, event_type = "task_complete" } = req.body as {
      name?: string; webhook_url?: string; event_type?: string;
    };
    if (!name || !webhook_url) return res.status(400).json({ error: "name and webhook_url required." });
    const id = nanoid();
    await pool.query(
      `INSERT INTO zapier_webhook_configs (id, name, webhook_url, event_type) VALUES ($1,$2,$3,$4)`,
      [id, name, webhook_url, event_type]
    );
    res.json({ ok: true, hookId: id });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ── POST /offline-ops/pi-disconnect-seal ─────────────────────────────────────
// Called by a Pi field node when it detects it has lost hub connectivity.
// Seals every initialized-but-not-yet-pi-sealed project IMMEDIATELY under
// ML-KEM-768 so local IP is protected while the device is offline or at risk.
// A completed audit task is recorded for each project so the AOSS-CR sync
// can report the seals when connectivity is restored.
// Requires ADMIN_KEY machine credential — Pi nodes must include x-admin-key header.
router.post("/offline-ops/pi-disconnect-seal", (req: Request, res: Response, next) => {
  const key = (req.headers["x-admin-key"] ?? "") as string;
  if (!key || key !== process.env.ADMIN_KEY) {
    res.status(401).json({ error: "x-admin-key credential required." });
    return;
  }
  next();
}, async (req, res) => {
  try {
    await ensureTables();
    const agentNode = (req.body as { agentNode?: string }).agentNode ?? "pi-offline";

    // Find all PQE-initialized projects that haven't been pi-auto-sealed yet
    const { rows: projects } = await pool.query<{ project_id: number; key_id: string }>(
      `SELECT project_id, key_id
         FROM pqe_project_keys
        WHERE pi_auto_sealed = FALSE
        ORDER BY project_id ASC
        LIMIT 50`
    ).catch(() => ({ rows: [] as { project_id: number; key_id: string }[] }));

    interface SealRecord { projectId: number; ok: boolean; receiptId?: string; error?: string; taskId: string; }
    const sealed: SealRecord[] = [];

    for (const p of projects) {
      // Seal immediately — do not defer to reconnect
      const result = await sealProjectEnclave(p.project_id, agentNode, agentNode);

      const id = nanoid();
      await pool.query(
        `INSERT INTO offline_ops_tasks
           (id, title, task_type, payload, status, source, priority, executed_at, result)
         VALUES ($1,$2,'pqe_auto_seal',$3,$4,'pi-disconnect','high',NOW(),$5)`,
        [
          id,
          `PQC auto-sealed project ${p.project_id} at disconnect (${agentNode})`,
          JSON.stringify({
            projectId:       p.project_id,
            keyId:           p.key_id,
            agentNode,
            pqe_auto_sealed: true,
          }),
          result.ok ? "completed" : "failed",
          JSON.stringify(result.ok
            ? { pqe_auto_sealed: true, receiptId: result.receipt.receiptId }
            : { error: (result as { ok: false; error: string }).error }),
        ]
      );
      sealed.push({
        projectId: p.project_id,
        ok:        result.ok,
        receiptId: result.ok ? result.receipt.receiptId : undefined,
        error:     result.ok ? undefined : (result as { ok: false; error: string }).error,
        taskId:    id,
      });
    }

    const sealOk   = sealed.filter(s => s.ok).length;
    const sealFail = sealed.filter(s => !s.ok).length;

    res.json({
      ok: true,
      agentNode,
      projectsSealed:  sealOk,
      projectsFailed:  sealFail,
      sealed,
      note: sealOk > 0
        ? `${sealOk} project(s) sealed under ML-KEM-768 at disconnect (PQCE-CR · GP-#1756).`
        : sealFail > 0
        ? `${sealFail} project(s) could not be sealed (keys not initialized).`
        : "No unsealed initialized projects found.",
    });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

export default router;
