import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-ATS — AI Task Scheduler (GP-#2325–#2334)
 * Patent GP-NP-141 · "Sovereign AI Workload Scheduler — Priority-Queue Task Dispatch
 *                      and CRTA-Sealed Execution Tracking for Distributed Pi Node Fleets"
 *
 * Ten modules:
 *   ATSA GP-#2325 Task Registry          — define/register named AI task types with
 *                                           priority class, deadline policy, Pi capability req
 *   ATSB GP-#2326 Task Submission        — submit a task instance with payload + routing hints
 *   ATSC GP-#2327 Scheduler Engine       — priority-queue assigns task to best available Pi node
 *                                           based on capability match + load score
 *   ATSD GP-#2328 Execution Dispatch     — dispatch task to target Pi via LAP intent;
 *                                           returns CRTA-sealed dispatch receipt
 *   ATSE GP-#2329 Progress Tracker       — Pi reports progress updates; hub stores heartbeat + %
 *   ATSF GP-#2330 Result Ingestion       — Pi submits result; hub stores + CRTA-seals outcome
 *   ATSG GP-#2331 Deadline Monitor       — marks overdue tasks; emits LCH alert
 *   ATSH GP-#2332 Load Balancer Report   — real-time load scores across registered Pi nodes
 *   ATSI GP-#2333 Audit Trail            — CRTA-chained full log: submit→schedule→dispatch→result
 *   ATSQ GP-#2334 Compliance Receipt     — CRTA-sealed proof of completed AI task execution
 *
 * PUBLIC routes (Pi-agent-facing, no user auth required):
 *   GET  /api/ats/spec          — ATSA: scheduler specification document
 *   GET  /api/ats/task-types    — ATSA: list registered task types
 *   POST /api/ats/tasks         — ATSB: submit a new task
 *   POST /api/ats/progress      — ATSE: Pi reports progress on a running task
 *   POST /api/ats/result        — ATSF: Pi submits final result for a task
 *   GET  /api/ats/load          — ATSH: public load report (no Pi credentials needed)
 *
 * PROTECTED routes (admin/hub):
 *   GET  /api/ats/tasks                — list all tasks
 *   GET  /api/ats/tasks/:id            — get task detail
 *   POST /api/ats/tasks/:id/dispatch   — ATSD: manually dispatch task to a Pi agent
 *   POST /api/ats/task-types           — ATSA: register a new task type (admin)
 *   GET  /api/ats/executions           — list all executions
 *   POST /api/ats/monitor              — ATSG: run deadline monitor pass
 *   GET  /api/ats/audit                — ATSI: full CRTA-chained audit log
 *   GET  /api/ats/receipt/:taskId      — ATSQ: compliance receipt for a completed task
 */
import { Router, Request, Response } from "express";
import { pool } from "@workspace/db";
import { pushCeaEvidence } from "./compliance-evidence-audit.js";
import crypto from "node:crypto";

// ── ATS constants ─────────────────────────────────────────────────────────────
const ATS_VERSION = "1.0.0";
const ATS_FAMILY  = "FAM-ATS";
const ATS_PATENT  = "GP-NP-141 (pending)";

// ── ATS spec document ─────────────────────────────────────────────────────────
const ATS_SPEC = {
  protocol:    "ATS",
  version:     ATS_VERSION,
  family:      ATS_FAMILY,
  invention:   "GP-#2325–#2334",
  patent:      ATS_PATENT,
  description: "Sovereign AI Workload Scheduler. Routes AI inference and compliance tasks " +
               "to the best available Pi node in the fleet using priority-queue scheduling, " +
               "capability matching, and load scoring. Every task lifecycle event is " +
               "CRTA-sealed and auditable.",
  priorityClasses: ["critical", "high", "normal", "low", "background"],
  deadlinePolicies: ["strict", "best-effort", "none"],
  capabilities: ["inference", "compliance-scan", "evidence-collect", "network-scan",
                 "firmware-attest", "vuln-assess", "log-harvest", "key-rotate"],
  compliance: ["NIST AU-2", "NIST CM-3", "CMMC AU.L2-3.3.1", "EO 14028 §4", "NIST AI RMF"],
  modules: [
    { id: "ATSA", gp: "GP-#2325", name: "Task Registry",       route: "GET /api/ats/task-types" },
    { id: "ATSB", gp: "GP-#2326", name: "Task Submission",     route: "POST /api/ats/tasks" },
    { id: "ATSC", gp: "GP-#2327", name: "Scheduler Engine",    route: "POST /api/ats/tasks/:id/dispatch" },
    { id: "ATSD", gp: "GP-#2328", name: "Execution Dispatch",  route: "POST /api/ats/tasks/:id/dispatch" },
    { id: "ATSE", gp: "GP-#2329", name: "Progress Tracker",    route: "POST /api/ats/progress" },
    { id: "ATSF", gp: "GP-#2330", name: "Result Ingestion",    route: "POST /api/ats/result" },
    { id: "ATSG", gp: "GP-#2331", name: "Deadline Monitor",    route: "POST /api/ats/monitor" },
    { id: "ATSH", gp: "GP-#2332", name: "Load Balancer Report",route: "GET /api/ats/load" },
    { id: "ATSI", gp: "GP-#2333", name: "Audit Trail",         route: "GET /api/ats/audit" },
    { id: "ATSQ", gp: "GP-#2334", name: "Compliance Receipt",  route: "GET /api/ats/receipt/:taskId" },
  ],
};

// ── Bootstrap tables ──────────────────────────────────────────────────────────
export const atsTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ats_task_types (
        id           SERIAL PRIMARY KEY,
        type_key     TEXT UNIQUE NOT NULL,          -- e.g. "inference.llm-scan"
        display_name TEXT NOT NULL,
        description  TEXT,
        capability   TEXT NOT NULL,                 -- required Pi capability
        priority     TEXT NOT NULL DEFAULT 'normal',
        deadline_policy TEXT NOT NULL DEFAULT 'best-effort',
        deadline_minutes INT,                       -- null = no deadline
        payload_schema JSONB,                       -- optional JSON Schema hint
        created_at   TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ats_tasks (
        id           SERIAL PRIMARY KEY,
        type_key     TEXT NOT NULL,
        title        TEXT NOT NULL,
        payload      JSONB,
        priority     TEXT NOT NULL DEFAULT 'normal',
        status       TEXT NOT NULL DEFAULT 'queued', -- queued|scheduled|dispatched|in-progress|completed|failed|overdue
        target_agent TEXT,                           -- LAP agentId hint (optional)
        assigned_agent TEXT,                         -- actual Pi agent assigned
        deadline_at  TIMESTAMPTZ,
        submitted_by TEXT DEFAULT 'system',
        crta_tag     TEXT,                           -- submission seal
        submitted_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at   TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ats_executions (
        id           SERIAL PRIMARY KEY,
        task_id      INT NOT NULL REFERENCES ats_tasks(id),
        agent_id     TEXT NOT NULL,
        dispatch_crta TEXT,                          -- ATSD dispatch receipt
        progress_pct INT DEFAULT 0,
        progress_note TEXT,
        result_data  JSONB,
        result_crta  TEXT,                           -- ATSF result seal
        status       TEXT NOT NULL DEFAULT 'dispatched', -- dispatched|in-progress|completed|failed
        dispatched_at TIMESTAMPTZ DEFAULT NOW(),
        completed_at  TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS ats_audit (
        id           SERIAL PRIMARY KEY,
        task_id      INT,
        event        TEXT NOT NULL,                  -- submit|schedule|dispatch|progress|result|overdue|receipt
        actor        TEXT,
        detail       JSONB,
        prev_crta    TEXT,
        crta_tag     TEXT NOT NULL,
        ts           TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log("[ATS] tables ready");
  } catch (err) {
    console.error("[ATS] table bootstrap error:", err);
  }
})();

// ── Helpers ───────────────────────────────────────────────────────────────────
function crtaSeal(...parts: string[]): string {
  return crypto.createHash("sha256").update(parts.join(":")).digest("hex");
}

// ── Row types ─────────────────────────────────────────────────────────────────
type LapAgentRow = { agent_id: string; agent_name: string; capabilities: string; last_seen_at: string };
type LoadRow     = { agent_id: string; active_count: string };
type ScoredAgent = { agentId: string; load: number; lastSeen: number };

// ATSC — Scheduler engine: score available Pi agents and return best match
async function schedulerPick(capability: string, priority: string, targetHint?: string): Promise<{
  agentId: string | null;
  loadScore: number;
  reason: string;
}> {
  // 1. Pull all active LAP agents with matching capability
  const { rows: agents } = await pool.query<LapAgentRow>(
    `SELECT agent_id, agent_name, capabilities, last_seen_at
     FROM lap_agents
     WHERE status='active'
       AND last_seen_at > NOW() - INTERVAL '90 seconds'`,
  );

  if (agents.length === 0) {
    return { agentId: null, loadScore: 0, reason: "No active Pi agents available" };
  }

  // 2. Filter to agents that declare the required capability
  const capable = agents.filter((a: LapAgentRow) => {
    try {
      const caps: string[] = typeof a.capabilities === "string"
        ? JSON.parse(a.capabilities) : (a.capabilities as string[]);
      return caps.includes(capability) || caps.includes("execute");
    } catch { return false; }
  });

  // 3. If caller hinted a specific agent and it's available, prefer it
  if (targetHint && capable.some((a: LapAgentRow) => a.agent_id === targetHint)) {
    return { agentId: targetHint, loadScore: 0, reason: `Requested agent ${targetHint} is available` };
  }

  const pool2: LapAgentRow[] = capable.length > 0 ? capable : agents; // fall back to any agent

  // 4. Load score: count dispatched/in-progress executions per agent
  const { rows: loads } = await pool.query<LoadRow>(
    `SELECT agent_id, COUNT(*) as active_count
     FROM ats_executions
     WHERE status IN ('dispatched','in-progress')
       AND agent_id = ANY($1)
     GROUP BY agent_id`,
    [pool2.map((a: LapAgentRow) => a.agent_id)],
  );
  const loadMap = new Map<string, number>(loads.map((l: LoadRow) => [l.agent_id, parseInt(l.active_count)] as [string, number]));

  // 5. Pick agent with lowest active load; break ties by most recently seen
  const scored: ScoredAgent[] = pool2.map((a: LapAgentRow) => ({
    agentId: a.agent_id,
    load:    loadMap.get(a.agent_id) ?? 0,
    lastSeen: new Date(a.last_seen_at).getTime(),
  }));
  scored.sort((a: ScoredAgent, b: ScoredAgent) => a.load !== b.load ? a.load - b.load : b.lastSeen - a.lastSeen);

  const best = scored[0];
  return {
    agentId:   best.agentId,
    loadScore: best.load,
    reason:    `Assigned by load-balanced scheduler (load=${best.load}, capability=${capability})`,
  };
}

// Audit log helper — CRTA-chained
let _prevCrta = "0".repeat(64);
async function appendAts(event: string, taskId: number | null, actor: string, detail: object): Promise<string> {
  const tag = crtaSeal(_prevCrta, event, String(taskId ?? ""), actor, JSON.stringify(detail), Date.now().toString());
  await pool.query(
    `INSERT INTO ats_audit (task_id, event, actor, detail, prev_crta, crta_tag)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [taskId, event, actor, JSON.stringify(detail), _prevCrta, tag],
  );
  _prevCrta = tag;
  return tag;
}

// On startup: restore chain head from latest audit row
if (!CLOUD_PILOT_BUILD) atsTableReady.then(async () => {
  try {
    const { rows } = await pool.query<{ crta_tag: string }>(
      `SELECT crta_tag FROM ats_audit ORDER BY id DESC LIMIT 1`
    );
    if (rows.length > 0) _prevCrta = rows[0].crta_tag;
  } catch { /* table may not exist yet on first boot */ }
});

// ── Public router ─────────────────────────────────────────────────────────────
export const atsPublicRouter = Router();

// ATSA · GET /api/ats/spec ────────────────────────────────────────────────────
atsPublicRouter.get(
  ["/api/ats/spec", "/api-server/api/ats/spec"],
  (_req, res: Response) => { res.json(ATS_SPEC); },
);

// ATSA · GET /api/ats/task-types ─────────────────────────────────────────────
atsPublicRouter.get(
  ["/api/ats/task-types", "/api-server/api/ats/task-types"],
  async (_req, res: Response) => {
    try {
      await atsTableReady;
      const { rows } = await pool.query(
        `SELECT id, type_key, display_name, description, capability,
                priority, deadline_policy, deadline_minutes, created_at
         FROM ats_task_types ORDER BY priority DESC, display_name ASC`
      );
      // Seed defaults on first call if empty
      if (rows.length === 0) {
        const defaults = [
          ["inference.llm-scan",      "LLM Compliance Scan",       "Run an LLM-assisted compliance analysis on Pi-local data", "inference",        "high",     "best-effort", 60],
          ["inference.vulnerability", "Vulnerability Assessment",   "Assess local software stack for known CVEs",               "vuln-assess",      "high",     "strict",      30],
          ["compliance.evidence",     "Evidence Collection",        "Gather and seal compliance evidence from local systems",   "evidence-collect", "normal",   "best-effort", 120],
          ["compliance.network",      "Network Sovereignty Scan",   "ARP/mDNS sweep and device reconciliation",                 "network-scan",     "normal",   "best-effort", 45],
          ["attest.firmware",         "Firmware Attestation",       "Hash and attest installed firmware against known-good",    "firmware-attest",  "critical", "strict",      20],
          ["logs.harvest",            "Log Harvest",                "Collect and forward audit logs to hub",                    "log-harvest",      "low",      "none",       null],
          ["crypto.key-rotate",       "Key Rotation",               "Rotate post-quantum session keys on Pi node",             "key-rotate",       "critical", "strict",      15],
          ["inference.general",       "General AI Task",            "General-purpose AI inference task routed to Pi fleet",    "inference",        "normal",   "best-effort", 90],
        ];
        for (const [key, name, desc, cap, pri, dp, dm] of defaults) {
          await pool.query(
            `INSERT INTO ats_task_types (type_key, display_name, description, capability, priority, deadline_policy, deadline_minutes)
             VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (type_key) DO NOTHING`,
            [key, name, desc, cap, pri, dp, dm],
          );
        }
        const { rows: seeded } = await pool.query(
          `SELECT id, type_key, display_name, description, capability,
                  priority, deadline_policy, deadline_minutes, created_at
           FROM ats_task_types ORDER BY priority DESC, display_name ASC`
        );
        return res.json({ taskTypes: seeded, count: seeded.length, seeded: true });
      }
      res.json({ taskTypes: rows, count: rows.length });
    } catch (err) {
      console.error("[ATS] task-types error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

// ATSB · POST /api/ats/tasks ─────────────────────────────────────────────────
atsPublicRouter.post(
  ["/api/ats/tasks", "/api-server/api/ats/tasks"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const {
        typeKey, title, payload = {}, priority, targetAgent, deadlineMinutes, submittedBy = "system",
      } = req.body as {
        typeKey: string; title?: string; payload?: object;
        priority?: string; targetAgent?: string; deadlineMinutes?: number; submittedBy?: string;
      };

      if (!typeKey) { res.status(400).json({ error: "typeKey is required" }); return; }

      // Resolve task type defaults
      const { rows: [tt] } = await pool.query(
        `SELECT * FROM ats_task_types WHERE type_key=$1`, [typeKey]
      );

      const effectivePriority = priority ?? tt?.priority ?? "normal";
      const effectiveTitle    = title ?? tt?.display_name ?? typeKey;
      const dmins = deadlineMinutes ?? tt?.deadline_minutes ?? null;
      const deadlineAt        = dmins ? new Date(Date.now() + dmins * 60000).toISOString() : null;
      const capability        = tt?.capability ?? "execute";

      const submitTag = crtaSeal("ats:submit", typeKey, effectiveTitle, submittedBy, Date.now().toString());

      const { rows: [task] } = await pool.query<{ id: number }>(
        `INSERT INTO ats_tasks (type_key, title, payload, priority, status, target_agent, deadline_at, submitted_by, crta_tag)
         VALUES ($1,$2,$3,$4,'queued',$5,$6,$7,$8) RETURNING id`,
        [typeKey, effectiveTitle, JSON.stringify(payload), effectivePriority, targetAgent ?? null, deadlineAt, submittedBy, submitTag],
      );

      const auditTag = await appendAts("submit", task.id, submittedBy, {
        typeKey, priority: effectivePriority, deadlineAt,
      });

      // ATSC — immediately try to auto-schedule
      const { agentId, loadScore, reason } = await schedulerPick(capability, effectivePriority, targetAgent);
      let scheduledAgent: string | null = null;
      if (agentId) {
        await pool.query(
          `UPDATE ats_tasks SET status='scheduled', assigned_agent=$1, updated_at=NOW() WHERE id=$2`,
          [agentId, task.id]
        );
        scheduledAgent = agentId;
        await appendAts("schedule", task.id, "scheduler", { agentId, loadScore, reason });
      }

      console.log(`[ATS] task ${task.id} submitted type=${typeKey} priority=${effectivePriority} scheduled=${scheduledAgent ?? "queued"}`);
      res.status(201).json({
        ok: true,
        taskId:         task.id,
        typeKey,
        title:          effectiveTitle,
        priority:       effectivePriority,
        status:         scheduledAgent ? "scheduled" : "queued",
        assignedAgent:  scheduledAgent,
        scheduleReason: reason,
        deadlineAt,
        crtaTag:        submitTag,
        auditTag,
        atsVersion:     ATS_VERSION,
        certification:  "ATS-SUBMITTED · GP-#2325–#2334 · GP-NP-141",
      });
    } catch (err) {
      console.error("[ATS] submit error:", err);
      res.status(500).json({ error: "submission failed" });
    }
  },
);

// ATSE · POST /api/ats/progress ───────────────────────────────────────────────
atsPublicRouter.post(
  ["/api/ats/progress", "/api-server/api/ats/progress"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const { taskId, agentId, progressPct = 0, note = "" } = req.body as {
        taskId: number; agentId: string; progressPct?: number; note?: string;
      };
      if (!taskId || !agentId) { res.status(400).json({ error: "taskId and agentId required" }); return; }

      await pool.query(
        `UPDATE ats_executions SET progress_pct=$1, progress_note=$2, status='in-progress'
         WHERE task_id=$3 AND agent_id=$4`,
        [Math.min(100, Math.max(0, progressPct)), note, taskId, agentId]
      );
      await pool.query(
        `UPDATE ats_tasks SET status='in-progress', updated_at=NOW() WHERE id=$1`, [taskId]
      );
      const tag = await appendAts("progress", taskId, agentId, { progressPct, note });
      res.json({ ok: true, taskId, progressPct, crtaTag: tag });
    } catch (err) {
      console.error("[ATS] progress error:", err);
      res.status(500).json({ error: "progress update failed" });
    }
  },
);

// ATSF · POST /api/ats/result ─────────────────────────────────────────────────
atsPublicRouter.post(
  ["/api/ats/result", "/api-server/api/ats/result"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const { taskId, agentId, resultData = {}, success = true } = req.body as {
        taskId: number; agentId: string; resultData?: object; success?: boolean;
      };
      if (!taskId || !agentId) { res.status(400).json({ error: "taskId and agentId required" }); return; }

      const resultCrta = crtaSeal("ats:result", String(taskId), agentId, JSON.stringify(resultData), Date.now().toString());
      const finalStatus = success ? "completed" : "failed";

      await pool.query(
        `UPDATE ats_executions SET result_data=$1, result_crta=$2, status=$3, progress_pct=100, completed_at=NOW()
         WHERE task_id=$4 AND agent_id=$5`,
        [JSON.stringify(resultData), resultCrta, finalStatus, taskId, agentId]
      );
      await pool.query(
        `UPDATE ats_tasks SET status=$1, updated_at=NOW() WHERE id=$2`, [finalStatus, taskId]
      );

      const auditTag = await appendAts("result", taskId, agentId, { success, resultCrta });

      // ATSQ — emit compliance receipt to LCH
      const receiptCrta = crtaSeal("ats:receipt", String(taskId), agentId, resultCrta, Date.now().toString());
      try {
        await pool.query(
          `INSERT INTO lch_messages (channel, sender_process, message, priority, crta_tag, subscriber_count)
           VALUES ('ats', $1, $2, 'normal', $3, 0)`,
          [agentId, `[ATS-ATSQ] Task ${taskId} ${finalStatus} — receipt sealed`, receiptCrta],
        );
      } catch { /* lch table optional */ }

      // ATSQ→CEA — feed completed task receipt into compliance evidence store
      const ceaReceiptId = `ats-task-${taskId}`;
      if (success) {
        try {
          pushCeaEvidence({
            receiptId:  ceaReceiptId,
            op:         "ATSQ-CR",
            crtaTag:    receiptCrta,
            issuedAt:   new Date().toISOString(),
            operatorId: agentId,
          });
        } catch { /* non-blocking */ }
      }

      console.log(`[ATS] task ${taskId} result=${finalStatus} agent=${agentId}`);
      res.json({
        ok:             true,
        taskId,
        status:         finalStatus,
        resultCrta,
        receiptCrta,
        ceaEvidenceRef: success ? ceaReceiptId : null,
        auditTag,
        certification:  "ATS-COMPLETE · ATSQ-CR · GP-#2334 · GP-NP-141",
      });
    } catch (err) {
      console.error("[ATS] result error:", err);
      res.status(500).json({ error: "result ingestion failed" });
    }
  },
);

// ATSH · GET /api/ats/load ───────────────────────────────────────────────────
atsPublicRouter.get(
  ["/api/ats/load", "/api-server/api/ats/load"],
  async (_req, res: Response) => {
    try {
      await atsTableReady;
      type AgentLoadRow = LapAgentRow & { active_tasks: string; completed_tasks: string };
      const { rows: agents } = await pool.query<AgentLoadRow>(
        `SELECT a.agent_id, a.agent_name, a.capabilities, a.last_seen_at,
                COUNT(e.id) FILTER (WHERE e.status IN ('dispatched','in-progress')) as active_tasks,
                COUNT(e.id) FILTER (WHERE e.status = 'completed') as completed_tasks
         FROM lap_agents a
         LEFT JOIN ats_executions e ON e.agent_id = a.agent_id
         WHERE a.status='active'
         GROUP BY a.agent_id, a.agent_name, a.capabilities, a.last_seen_at
         ORDER BY active_tasks ASC, a.last_seen_at DESC`
      );

      const { rows: [summary] } = await pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status='queued')       as queued,
           COUNT(*) FILTER (WHERE status='scheduled')    as scheduled,
           COUNT(*) FILTER (WHERE status='in-progress')  as in_progress,
           COUNT(*) FILTER (WHERE status='completed')    as completed,
           COUNT(*) FILTER (WHERE status='failed')       as failed,
           COUNT(*) FILTER (WHERE status='overdue')      as overdue
         FROM ats_tasks`
      );

      res.json({
        atsVersion: ATS_VERSION,
        generatedAt: new Date().toISOString(),
        taskSummary: summary,
        agents: agents.map((a: AgentLoadRow) => ({
          agentId:        a.agent_id,
          agentName:      a.agent_name,
          capabilities:   (() => { try { return JSON.parse(a.capabilities); } catch { return []; } })(),
          lastSeenAt:     a.last_seen_at,
          activeTasks:    parseInt(a.active_tasks) || 0,
          completedTasks: parseInt(a.completed_tasks) || 0,
          loadScore:      parseInt(a.active_tasks) || 0,
          status:         new Date(a.last_seen_at).getTime() > Date.now() - 90000 ? "live" : "stale",
        })),
        module: "ATSH · GP-#2332",
      });
    } catch (err) {
      console.error("[ATS] load error:", err);
      res.status(500).json({ error: "load report failed" });
    }
  },
);

// ── Protected router ──────────────────────────────────────────────────────────
export const atsProtectedRouter = Router();

// GET /api/ats/tasks ──────────────────────────────────────────────────────────
atsProtectedRouter.get(
  ["/api/ats/tasks", "/api-server/api/ats/tasks"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const status = req.query.status as string | undefined;
      const limit  = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const where  = status ? `WHERE t.status=$1` : "";
      const params = status ? [status] : [];
      const { rows } = await pool.query(
        `SELECT t.id, t.type_key, t.title, t.priority, t.status, t.assigned_agent,
                t.submitted_by, t.deadline_at, t.submitted_at, t.updated_at, t.crta_tag,
                e.progress_pct, e.result_crta
         FROM ats_tasks t
         LEFT JOIN ats_executions e ON e.task_id = t.id
         ${where}
         ORDER BY
           CASE t.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3
                           WHEN 'low' THEN 4 ELSE 5 END,
           t.submitted_at DESC
         LIMIT $${params.length + 1}`,
        [...params, limit],
      );
      res.json({ tasks: rows, count: rows.length });
    } catch (err) {
      console.error("[ATS] tasks error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

// GET /api/ats/tasks/:id ──────────────────────────────────────────────────────
atsProtectedRouter.get(
  ["/api/ats/tasks/:id", "/api-server/api/ats/tasks/:id"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const id = parseInt(req.params["id"] as string);
      const { rows: [task] } = await pool.query(
        `SELECT t.*, e.progress_pct, e.progress_note, e.result_data, e.result_crta,
                e.dispatch_crta, e.dispatched_at, e.completed_at
         FROM ats_tasks t LEFT JOIN ats_executions e ON e.task_id=t.id
         WHERE t.id=$1`, [id]
      );
      if (!task) { res.status(404).json({ error: "Task not found" }); return; }

      const { rows: auditRows } = await pool.query(
        `SELECT event, actor, detail, crta_tag, ts FROM ats_audit
         WHERE task_id=$1 ORDER BY id ASC`, [id]
      );
      res.json({ ...task, auditTrail: auditRows });
    } catch (err) {
      console.error("[ATS] task detail error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

// ATSD · POST /api/ats/tasks/:id/dispatch ────────────────────────────────────
atsProtectedRouter.post(
  ["/api/ats/tasks/:id/dispatch", "/api-server/api/ats/tasks/:id/dispatch"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const id = parseInt(req.params["id"] as string);
      const { agentId: forceAgent } = req.body as { agentId?: string };

      const { rows: [task] } = await pool.query(
        `SELECT * FROM ats_tasks WHERE id=$1`, [id]
      );
      if (!task) { res.status(404).json({ error: "Task not found" }); return; }
      if (["completed", "failed"].includes(task.status)) {
        res.status(409).json({ error: `Task is already ${task.status}` }); return;
      }

      // ATSC — pick best agent (or use forced agent)
      const { rows: [tt] } = await pool.query(
        `SELECT capability FROM ats_task_types WHERE type_key=$1`, [task.type_key]
      );
      const capability = tt?.capability ?? "execute";
      const { agentId, loadScore, reason } = forceAgent
        ? { agentId: forceAgent, loadScore: 0, reason: `Manually forced to ${forceAgent}` }
        : await schedulerPick(capability, task.priority, task.assigned_agent ?? undefined);

      if (!agentId) {
        res.status(503).json({ error: "No active Pi agents available for dispatch", reason });
        return;
      }

      const dispatchCrta = crtaSeal("ats:dispatch", String(id), agentId, task.type_key, Date.now().toString());

      // Create execution record
      await pool.query(
        `INSERT INTO ats_executions (task_id, agent_id, dispatch_crta, status)
         VALUES ($1,$2,$3,'dispatched')
         ON CONFLICT DO NOTHING`,
        [id, agentId, dispatchCrta]
      );
      await pool.query(
        `UPDATE ats_tasks SET status='dispatched', assigned_agent=$1, updated_at=NOW() WHERE id=$2`,
        [agentId, id]
      );

      // Submit intent to LAP (best-effort — Pi may not be online)
      try {
        await pool.query(
          `INSERT INTO lag_actions (agent_id, action, capability, risk_score, risk_label, risk_category, status, crta_tag)
           VALUES ($1,$2,$3,$4,$5,$6,'pending',$7)`,
          [agentId, `ATS dispatch task ${id}: ${task.title}`, capability, 25, "LOW", "ats-dispatch", dispatchCrta]
        );
      } catch { /* lag table optional */ }

      const auditTag = await appendAts("dispatch", id, agentId, { dispatchCrta, loadScore, reason });

      console.log(`[ATS] task ${id} dispatched → agent=${agentId} capability=${capability}`);
      res.json({
        ok:           true,
        taskId:       id,
        agentId,
        dispatchCrta,
        loadScore,
        reason,
        auditTag,
        module:       "ATSD · GP-#2328",
        certification:"ATS-DISPATCHED · GP-#2325–#2334 · GP-NP-141",
      });
    } catch (err) {
      console.error("[ATS] dispatch error:", err);
      res.status(500).json({ error: "dispatch failed" });
    }
  },
);

// ATSA (admin) · POST /api/ats/task-types ────────────────────────────────────
atsProtectedRouter.post(
  ["/api/ats/task-types", "/api-server/api/ats/task-types"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const { typeKey, displayName, description, capability, priority = "normal",
              deadlinePolicy = "best-effort", deadlineMinutes } = req.body;
      if (!typeKey || !displayName || !capability) {
        res.status(400).json({ error: "typeKey, displayName, and capability are required" }); return;
      }
      const { rows: [tt] } = await pool.query(
        `INSERT INTO ats_task_types (type_key, display_name, description, capability, priority, deadline_policy, deadline_minutes)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (type_key) DO UPDATE SET display_name=$2, description=$3, capability=$4,
           priority=$5, deadline_policy=$6, deadline_minutes=$7
         RETURNING *`,
        [typeKey, displayName, description ?? null, capability, priority, deadlinePolicy, deadlineMinutes ?? null]
      );
      res.status(201).json({ ok: true, taskType: tt, module: "ATSA · GP-#2325" });
    } catch (err) {
      console.error("[ATS] task-type create error:", err);
      res.status(500).json({ error: "create failed" });
    }
  },
);

// GET /api/ats/executions ─────────────────────────────────────────────────────
atsProtectedRouter.get(
  ["/api/ats/executions", "/api-server/api/ats/executions"],
  async (_req, res: Response) => {
    try {
      await atsTableReady;
      const { rows } = await pool.query(
        `SELECT e.id, e.task_id, t.title, t.type_key, e.agent_id, e.status,
                e.progress_pct, e.dispatch_crta, e.result_crta, e.dispatched_at, e.completed_at
         FROM ats_executions e
         JOIN ats_tasks t ON t.id=e.task_id
         ORDER BY e.dispatched_at DESC LIMIT 100`
      );
      res.json({ executions: rows, count: rows.length });
    } catch (err) {
      console.error("[ATS] executions error:", err);
      res.status(500).json({ error: "query failed" });
    }
  },
);

// ATSG · POST /api/ats/monitor ────────────────────────────────────────────────
atsProtectedRouter.post(
  ["/api/ats/monitor", "/api-server/api/ats/monitor"],
  async (_req, res: Response) => {
    try {
      await atsTableReady;
      // Find tasks past their deadline that aren't terminal
      const { rows: overdue } = await pool.query(
        `UPDATE ats_tasks SET status='overdue', updated_at=NOW()
         WHERE deadline_at < NOW()
           AND status NOT IN ('completed','failed','overdue')
         RETURNING id, title, type_key, assigned_agent, deadline_at`
      );

      let lchAlerts = 0;
      for (const t of overdue) {
        const tag = await appendAts("overdue", t.id, "deadline-monitor", {
          title: t.title, deadline_at: t.deadline_at,
        });
        try {
          await pool.query(
            `INSERT INTO lch_messages (channel, sender_process, message, priority, crta_tag, subscriber_count)
             VALUES ('ats-alerts', 'ats-monitor', $1, 'urgent', $2, 0)`,
            [`[ATS-ATSG] OVERDUE: task ${t.id} "${t.title}" deadline was ${t.deadline_at}`, tag]
          );
          lchAlerts++;
        } catch { /* lch optional */ }
      }

      res.json({
        ok:         true,
        overdueMarked: overdue.length,
        lchAlerts,
        tasks:      overdue,
        module:     "ATSG · GP-#2331",
        runAt:      new Date().toISOString(),
      });
    } catch (err) {
      console.error("[ATS] monitor error:", err);
      res.status(500).json({ error: "monitor run failed" });
    }
  },
);

// ATSI · GET /api/ats/audit ───────────────────────────────────────────────────
atsProtectedRouter.get(
  ["/api/ats/audit", "/api-server/api/ats/audit"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
      const { rows } = await pool.query(
        `SELECT a.id, a.task_id, t.title, a.event, a.actor, a.detail,
                a.prev_crta, a.crta_tag, a.ts
         FROM ats_audit a
         LEFT JOIN ats_tasks t ON t.id=a.task_id
         ORDER BY a.id DESC LIMIT $1`, [limit]
      );
      const chainHead = rows.length > 0 ? rows[0].crta_tag : _prevCrta;
      res.json({
        audit:     rows,
        count:     rows.length,
        chainHead,
        integrity: "SHA-256 CRTA chain — each event seals the previous tag",
        module:    "ATSI · GP-#2333",
      });
    } catch (err) {
      console.error("[ATS] audit error:", err);
      res.status(500).json({ error: "audit query failed" });
    }
  },
);

// ATSQ · GET /api/ats/receipt/:taskId ────────────────────────────────────────
atsProtectedRouter.get(
  ["/api/ats/receipt/:taskId", "/api-server/api/ats/receipt/:taskId"],
  async (req: Request, res: Response) => {
    try {
      await atsTableReady;
      const id = parseInt(req.params["taskId"] as string);
      const { rows: [task] } = await pool.query(
        `SELECT t.*, e.result_crta, e.dispatch_crta, e.completed_at, e.agent_id as exec_agent
         FROM ats_tasks t
         LEFT JOIN ats_executions e ON e.task_id=t.id
         WHERE t.id=$1`, [id]
      );
      if (!task) { res.status(404).json({ error: "Task not found" }); return; }
      if (task.status !== "completed") {
        res.status(409).json({ error: `Task status is '${task.status}' — receipt only available for completed tasks` });
        return;
      }

      const { rows: auditRows } = await pool.query(
        `SELECT event, actor, crta_tag, ts FROM ats_audit WHERE task_id=$1 ORDER BY id ASC`, [id]
      );

      const receiptCrta = crtaSeal(
        "ats:compliance-receipt", String(id), task.exec_agent ?? "",
        task.result_crta ?? "", new Date(task.updated_at).getTime().toString(),
      );

      res.json({
        receiptType:   "ATS-COMPLIANCE-RECEIPT",
        taskId:        id,
        typeKey:       task.type_key,
        title:         task.title,
        assignedAgent: task.exec_agent,
        completedAt:   task.completed_at,
        dispatchCrta:  task.dispatch_crta,
        resultCrta:    task.result_crta,
        receiptCrta,
        auditChain:    auditRows,
        sealedAt:      new Date().toISOString(),
        module:        "ATSQ · GP-#2334",
        certification: "ATS-COMPLIANCE-RECEIPT · GP-#2325–#2334 · GP-NP-141",
        compliance:    ["NIST AU-2", "NIST CM-3", "CMMC AU.L2-3.3.1", "EO 14028 §4", "NIST AI RMF"],
      });
    } catch (err) {
      console.error("[ATS] receipt error:", err);
      res.status(500).json({ error: "receipt generation failed" });
    }
  },
);
