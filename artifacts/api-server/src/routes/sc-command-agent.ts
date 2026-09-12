/**
 * System Command Agent — FAM-SCA · Inventions SCAP/SCAE/SCAD/SCAF/SCAL (GP-#1095–#1100)
 * Propose → review → execute shell commands and SQL maintenance on the local machine.
 * Every executed command is hashed and stored for the GP chain.
 */
import { Router } from "express";
import { exec as nodeExec } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import os from "node:os";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";
import { verifyToken } from "../middleware/security.js";
import { recordInternalAgentActivity, recordInternalActivityInvocation, type InternalActivityEvent } from "../services/internalAgentActivityRecorder.js";

const execAsync = promisify(nodeExec);
const router = Router();

export async function ledgerScope(req: any, projectId: unknown) {
  if (projectId === undefined || projectId === null || projectId === "") return null;
  const id = Number(projectId);
  if (!Number.isInteger(id) || id <= 0) { const error: any = new Error("invalid_project_id"); error.status = 400; throw error; }
  const header = req.headers.authorization as string | undefined;
  const token = header?.startsWith("Bearer ") ? verifyToken(header.slice(7)) : null;
  if (!token) { const error: any = new Error("authentication_required"); error.status = 401; throw error; }
  const project = await pool.query("SELECT owner_email FROM qs_projects WHERE id=$1", [id]);
  if (!project.rows[0]) { const error: any = new Error("project_not_found"); error.status = 404; throw error; }
  if (!token.isAdmin && String(project.rows[0].owner_email ?? "").toLowerCase() !== token.email.toLowerCase()) { const error: any = new Error("project_owner_required"); error.status = 403; throw error; }
  return { projectId: id, actor: token.email };
}
type ActivityScope = { projectId: number; actor: string; route: string; toolRef: "tool:sc-command-propose" | "tool:sc-command-execute"; operationId: string; runId: string; correlationId: string; startedAt: string };
/** Scoped callers may supply `operationId` in the JSON body (or the
 * x-agent-operation-id header) to correlate retry attempts. It is never an
 * idempotency key: every HTTP execution receives a new run/attempt ID. */
export function clientCorrelation(req: any, bodyOperationId: unknown) {
  const value = bodyOperationId ?? req.headers["x-agent-operation-id"];
  if (value === undefined || value === null || value === "") return randomUUID();
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    const error: any = new Error("invalid_operation_id"); error.status = 400; throw error;
  }
  return value.toLowerCase();
}
export async function startActivity(scope: { projectId: number; actor: string } | null, route: ActivityScope["route"], toolRef: ActivityScope["toolRef"], correlationId: string) {
  if (!scope) return null;
  const operation: ActivityScope = { ...scope, route, toolRef, operationId: randomUUID(), runId: randomUUID(), correlationId, startedAt: new Date().toISOString() };
  await recordInternalActivityInvocation(operation);
  await recordInternalAgentActivity({ ...operation, events: [{ occurredAt: operation.startedAt, actionType: "RUN_STARTED", status: "SUCCESS" }] });
  return operation;
}
const activity = (scope: ActivityScope | null, events: Omit<InternalActivityEvent, "occurredAt">[]) =>
  scope ? recordInternalAgentActivity({ ...scope, events: events.map(event => ({ ...event, occurredAt: new Date().toISOString() })) }) : Promise.resolve(undefined);
async function invalidOperationAttempt(scope: { projectId: number; actor: string }, route: ActivityScope["route"], toolRef: ActivityScope["toolRef"]) {
  const operation = await startActivity(scope, route, toolRef, randomUUID());
  await activity(operation, [{ actionType:"ERROR",status:"FAILURE",errorCode:"INVALID_OPERATION_ID" }, { actionType:"RUN_COMPLETED",status:"FAILURE",errorCode:"INVALID_OPERATION_ID" }]);
}

let tablesReady = false;
async function ready() {
  if (tablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_command_history (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      task_description TEXT NOT NULL,
      proposed_command TEXT NOT NULL,
      executed BOOLEAN DEFAULT FALSE,
      stdout TEXT,
      stderr TEXT,
      exit_code INTEGER,
      output_hash TEXT,
      allowed BOOLEAN,
      deny_reason TEXT,
      duration_ms INTEGER DEFAULT 0
    );
  `);
  tablesReady = true;
}

// ── Safety Gate ───────────────────────────────────────────────────────────────

const ALLOW_PATTERNS = [
  /^df\b/,
  /^free\b/,
  /^ps\b/,
  /^uptime\b/,
  /^uname\b/,
  /^hostname\b/,
  /^whoami\b/,
  /^id\b/,
  /^netstat\b/,
  /^ss\b/,
  /^lsof\b/,
  /^top\s+-bn?\d/,
  /^systemctl\s+status\b/,
  /^journalctl\b/,
  /^iptables\s+-[Lnv]/,
  /^ip6tables\s+-[Lnv]/,
  /^ufw\s+status/,
  /^nft\s+list/,
  /^cat\s+\/etc\/(hosts|resolv\.conf|os-release|debian_version|redhat-release)\b/,
  /^vacuumdb\b/,
  /^pg_dump\b/,
  /^psql\b/,
  /^du\s+-[shc]/,
  /^ls\b/,
  /^find\s+\/var\/log/,
  /^tail\s+-[nf]/,
  /^head\b/,
  /^wc\b/,
  /^grep\b/,
  /^ping\s+-c/,
  /^curl\s+-[IsI]/,
];

const DENY_PATTERNS = [
  /rm\s+-[rf]/i,
  /mkfs/i,
  /dd\s+if=/i,
  />\s*\/dev\//,
  />\s*\/etc\//,
  /chmod\s+777/i,
  /DROP\s+DATABASE/i,
  /DROP\s+USER/i,
  /DROP\s+TABLE/i,
  /TRUNCATE\s+TABLE/i,
  /DELETE\s+FROM\s+\w+\s*;?\s*$/i,
  /:\s*\(\s*\)\s*\{/,            // fork bomb
  /shutdown\b/i,
  /reboot\b/i,
  /poweroff\b/i,
  /halt\b/i,
  /passwd\b/i,
  /useradd\b/i,
  /userdel\b/i,
  /visudo\b/i,
  /crontab\s+-[re]/i,
  /curl.*\|\s*(bash|sh)/i,
  /wget.*\|\s*(bash|sh)/i,
];

function checkCommand(cmd: string): { allowed: boolean; reason?: string } {
  const trimmed = cmd.trim();
  for (const deny of DENY_PATTERNS) {
    if (deny.test(trimmed)) {
      return { allowed: false, reason: `Matches deny pattern: ${deny.source}` };
    }
  }
  for (const allow of ALLOW_PATTERNS) {
    if (allow.test(trimmed)) return { allowed: true };
  }
  return { allowed: false, reason: "Command not on allow list — add it via the admin allow list or rephrase the task." };
}

function deterministicReadOnlyCommand(task: string): string {
  const normalized = task.toLowerCase();
  if (/(disk|storage|space|filesystem)/.test(normalized)) return "df -h";
  if (/(memory|ram)/.test(normalized)) return "free -h";
  if (/(uptime|load average|system load)/.test(normalized)) return "uptime";
  if (/(connection|listening port|network socket)/.test(normalized)) return "ss -tulpen";
  if (/(process|running service)/.test(normalized)) return "ps aux";
  if (/(recent log|system log|journal)/.test(normalized)) return "journalctl -n 100 --no-pager";
  if (/(host name|hostname)/.test(normalized)) return "hostname";
  if (/(operating system|os version|linux version)/.test(normalized)) return "cat /etc/os-release";
  return "";
}

// ── POST /api/spiderclaw/agent/command/propose ────────────────────────────────

router.post("/agent/command/propose", async (req, res) => {
  let scope: { projectId: number; actor: string } | null = null; let operation: ActivityScope | null = null;
  try {
    const { task, context = "", projectId, operationId } = req.body as { task?: string; context?: string; projectId?: number; operationId?: string };
    scope = await ledgerScope(req, projectId);
    let correlationId: string;
    try { correlationId = scope ? clientCorrelation(req, operationId) : randomUUID(); }
    catch (error) { if (scope) await invalidOperationAttempt(scope, "sc-command/propose", "tool:sc-command-propose"); return void res.status((error as any).status ?? 400).json({ error: (error as Error).message }); }
    operation = await startActivity(scope, "sc-command/propose", "tool:sc-command-propose", correlationId);
    if (!task?.trim()) { await activity(operation, [{ actionType:"ERROR",status:"FAILURE",errorCode:"TASK_REQUIRED"},{actionType:"RUN_COMPLETED",status:"FAILURE",errorCode:"TASK_REQUIRED"}]); return void res.status(400).json({ error: "task required" }); }

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const start = Date.now();

    let proposed = "";
    let proposalModel = ep.model;
    try {
      const r = await fetch(`${ep.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
        body: JSON.stringify({
          model: ep.model,
          messages: [
            {
              role: "system",
              content: `You are a cybersecurity-trained Linux/PostgreSQL system agent. Given a task description, propose EXACTLY ONE shell command that accomplishes it safely. Return ONLY the command — no explanation, no markdown, no newlines. The command must be safe, non-destructive, and ideally read-only. If the task requires a destructive operation, propose the safest equivalent (e.g., VACUUM ANALYZE instead of DROP).`,
            },
            {
              role: "user",
              content: context ? `Context: ${context}\n\nTask: ${task}` : `Task: ${task}`,
            },
          ],
          max_tokens: 150,
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!r.ok) throw new Error(`model_http_${r.status}`);
      const data = await r.json() as { choices?: { message?: { content?: string } }[] };
      proposed = (data.choices?.[0]?.message?.content ?? "").trim().replace(/^```\w*\n?/, "").replace(/\n?```$/, "").trim();
    } catch {
      proposed = deterministicReadOnlyCommand(task);
      proposalModel = "deterministic-readonly-command-v1";
    }

    const gate = checkCommand(proposed);

    await logInference({
      model: proposalModel,
      route: "sc-command/propose",
      prompt: task,
      response: proposed,
      durationMs: Date.now() - start,
    });
    await activity(operation, [
      { actionType: "PROMPT_SUBMITTED", status: "SUCCESS", prompt: task, input: context },
      { actionType: "POLICY_DECISION", status: gate.allowed ? "SUCCESS" : "DENIED", policyDecision: gate.allowed ? "ALLOWED" : "DENIED" },
      { actionType: "OUTPUT_PRODUCED", status: "SUCCESS", output: proposed }, { actionType: "RUN_COMPLETED", status: gate.allowed ? "SUCCESS" : "DENIED", latencyMs: Date.now() - start },
    ]);

    res.json({ proposed, gate, task });
  } catch (e) {
    await activity(operation, [{ actionType: "ERROR", status: "FAILURE", errorCode: "PROPOSE_FAILED" }, { actionType: "RUN_COMPLETED", status: "FAILURE", errorCode: "PROPOSE_FAILED" }]);
    res.status((e as any).status ?? 500).json({ error: (e as Error).message });
  }
});

// ── POST /api/spiderclaw/agent/command/execute ────────────────────────────────

router.post("/agent/command/execute", async (req, res) => {
  let scope: { projectId: number; actor: string } | null = null; let operation: ActivityScope | null = null;
  try {
    const { command, task = "", projectId, operationId } = req.body as { command?: string; task?: string; projectId?: number; operationId?: string };
    scope = await ledgerScope(req, projectId);
    let correlationId: string;
    try { correlationId = scope ? clientCorrelation(req, operationId) : randomUUID(); }
    catch (error) { if (scope) await invalidOperationAttempt(scope, "sc-command/execute", "tool:sc-command-execute"); return void res.status((error as any).status ?? 400).json({ error: (error as Error).message }); }
    operation = await startActivity(scope, "sc-command/execute", "tool:sc-command-execute", correlationId);
    await ready();
    if (!command?.trim()) { await activity(operation,[{actionType:"ERROR",status:"FAILURE",errorCode:"COMMAND_REQUIRED"},{actionType:"RUN_COMPLETED",status:"FAILURE",errorCode:"COMMAND_REQUIRED"}]); return void res.status(400).json({ error: "command required" }); }

    const gate = checkCommand(command.trim());
    if (!gate.allowed) {
      await pool.query(
        `INSERT INTO sc_command_history (task_description, proposed_command, executed, allowed, deny_reason)
         VALUES ($1,$2,FALSE,FALSE,$3)`,
        [task || command, command, gate.reason]
      );
      await activity(operation, [
        { actionType: "POLICY_DECISION", status: "DENIED", policyDecision: "DENIED" },
        { actionType: "ERROR", status: "DENIED", errorCode: "COMMAND_BLOCKED", input: command }, { actionType: "RUN_COMPLETED", status: "DENIED", errorCode: "COMMAND_BLOCKED" },
      ]);
      return void res.status(403).json({ error: "Command blocked", reason: gate.reason });
    }

    const start = Date.now();
    let stdout = "";
    let stderr = "";
    let exitCode = 0;

    try {
      const result = await execAsync(command.trim(), { timeout: 30_000, maxBuffer: 1024 * 1024 });
      stdout = result.stdout;
      stderr = result.stderr;
    } catch (e: unknown) {
      const execErr = e as { stdout?: string; stderr?: string; code?: number; message?: string };
      stdout = execErr.stdout ?? "";
      stderr = execErr.stderr ?? execErr.message ?? "unknown error";
      exitCode = execErr.code ?? 1;
    }

    const durationMs = Date.now() - start;
    const outputRaw = `${stdout}\n${stderr}`.trim();
    const outputHash = createHash("sha256").update(outputRaw).digest("hex").slice(0, 16);

    const { rows: [row] } = await pool.query<{ id: number }>(
      `INSERT INTO sc_command_history
         (task_description, proposed_command, executed, stdout, stderr, exit_code, output_hash, allowed, duration_ms)
       VALUES ($1,$2,TRUE,$3,$4,$5,$6,TRUE,$7) RETURNING id`,
      [task || command, command, stdout.slice(0, 8000), stderr.slice(0, 2000), exitCode, outputHash, durationMs]
    );
    await activity(operation, [
      { actionType: "POLICY_DECISION", status: "SUCCESS", policyDecision: "ALLOWED" },
      { actionType: "TOOL_CALLED", status: "SUCCESS", input: command },
      { actionType: exitCode === 0 ? "OUTPUT_PRODUCED" : "ERROR", status: exitCode === 0 ? "SUCCESS" : "FAILURE", result: outputRaw, errorCode: exitCode === 0 ? undefined : "COMMAND_EXIT_NONZERO", latencyMs: durationMs },
      { actionType: "RUN_COMPLETED", status: exitCode === 0 ? "SUCCESS" : "FAILURE", errorCode: exitCode === 0 ? undefined : "COMMAND_EXIT_NONZERO", latencyMs: durationMs },
    ]);

    res.json({
      id: row.id,
      command,
      stdout: stdout.slice(0, 4000),
      stderr: stderr.slice(0, 1000),
      exitCode,
      outputHash,
      durationMs,
      receipt: `SCAE-${row.id}-${outputHash}`,
    });
  } catch (e) {
    await activity(operation, [{ actionType: "ERROR", status: "FAILURE", errorCode: "EXECUTE_FAILED" }, { actionType: "RUN_COMPLETED", status: "FAILURE", errorCode: "EXECUTE_FAILED" }]);
    res.status((e as any).status ?? 500).json({ error: (e as Error).message });
  }
});

// ── GET /api/spiderclaw/agent/command/history ─────────────────────────────────

router.get("/agent/command/history", async (_req, res) => {
  try {
    await ready();
    const { rows } = await pool.query(
      `SELECT id, created_at, task_description, proposed_command, executed, exit_code,
              output_hash, allowed, deny_reason, duration_ms
       FROM sc_command_history ORDER BY created_at DESC LIMIT 50`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// ── GET /api/spiderclaw/agent/db-doctor ──────────────────────────────────────

router.get("/agent/db-doctor", async (_req, res) => {
  try {
    const [sizeRes, bloatRes, largestRes, unusedIdxRes, cxRes] = await Promise.allSettled([
      pool.query<{ db_size: string }>(
        `SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size`
      ),
      pool.query<{
        relname: string; n_live_tup: string; n_dead_tup: string;
        dead_pct: string; total_size: string;
      }>(`
        SELECT relname,
               n_live_tup::text,
               n_dead_tup::text,
               ROUND(n_dead_tup::numeric / NULLIF(n_live_tup + n_dead_tup, 0) * 100, 1)::text AS dead_pct,
               pg_size_pretty(pg_total_relation_size(relid)) AS total_size
        FROM pg_stat_user_tables
        WHERE n_dead_tup > 50
        ORDER BY n_dead_tup DESC
        LIMIT 15
      `),
      pool.query<{ relname: string; total_size: string }>(`
        SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS total_size
        FROM pg_stat_user_tables
        ORDER BY pg_total_relation_size(relid) DESC
        LIMIT 10
      `),
      pool.query<{ indexrelname: string; idx_scan: string; table_size: string }>(`
        SELECT i.indexrelname,
               i.idx_scan::text,
               pg_size_pretty(pg_relation_size(i.indexrelid)) AS table_size
        FROM pg_stat_user_indexes i
        WHERE i.idx_scan < 5
        ORDER BY pg_relation_size(i.indexrelid) DESC
        LIMIT 10
      `),
      pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM pg_stat_activity`),
    ]);

    const dbSize = sizeRes.status === "fulfilled" ? sizeRes.value.rows[0]?.db_size : "unknown";
    const bloatTables = bloatRes.status === "fulfilled" ? bloatRes.value.rows : [];
    const largestTables = largestRes.status === "fulfilled" ? largestRes.value.rows : [];
    const unusedIndexes = unusedIdxRes.status === "fulfilled" ? unusedIdxRes.value.rows : [];
    const activeConnections = cxRes.status === "fulfilled" ? parseInt(cxRes.value.rows[0]?.count ?? "0") : 0;

    const recommendations: string[] = [];
    if (bloatTables.length > 0) {
      recommendations.push(`VACUUM ANALYZE ${bloatTables[0].relname}; -- ${bloatTables[0].dead_pct}% dead tuples`);
    }
    if (unusedIndexes.length > 3) {
      recommendations.push(`-- Consider dropping unused indexes (${unusedIndexes.length} found with <5 scans)`);
    }
    if (activeConnections > 80) {
      recommendations.push(`-- High connection count (${activeConnections}) — consider pgBouncer`);
    }

    res.json({
      dbSize,
      activeConnections,
      bloatTables,
      largestTables,
      unusedIndexes,
      recommendations,
      health: bloatTables.length === 0 && unusedIndexes.length < 5 ? "good" : "needs-attention",
    });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// ── GET /api/spiderclaw/agent/firewall ────────────────────────────────────────

router.get("/agent/firewall", async (_req, res) => {
  try {
    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });

    let rulesRaw = "";
    let source = "unknown";

    // Try ufw first, then iptables, then nft
    for (const [cmd, src] of [
      ["ufw status verbose 2>/dev/null", "ufw"],
      ["iptables -L -n -v 2>/dev/null", "iptables"],
      ["nft list ruleset 2>/dev/null", "nft"],
    ] as [string, string][]) {
      try {
        const { stdout } = await execAsync(cmd, { timeout: 5_000 });
        if (stdout.trim().length > 10) { rulesRaw = stdout.trim(); source = src; break; }
      } catch { /* try next */ }
    }

    if (!rulesRaw) {
      return void res.json({ source: "none", rules: "", assessment: "Could not read firewall rules — may need elevated permissions.", recommendations: [] });
    }

    // AI assessment
    const start = Date.now();
    const r = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: JSON.stringify({
        model: ep.model,
        messages: [
          {
            role: "system",
            content: "You are a NIST/CMMC-trained cybersecurity analyst. Assess the firewall rules below. Output JSON with: { risk: 'low'|'medium'|'high', findings: string[], recommendations: string[] }. Be concise.",
          },
          { role: "user", content: `Firewall rules (${source}):\n${rulesRaw.slice(0, 3000)}` },
        ],
        max_tokens: 600,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(60_000),
    });

    const data = await r.json() as { choices?: { message?: { content?: string } }[] };
    let assessment: { risk?: string; findings?: string[]; recommendations?: string[] } = {};
    try {
      assessment = JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
    } catch { /* fallback */ }

    await logInference({ model: ep.model, route: "sc-command/firewall", prompt: rulesRaw.slice(0, 500), response: JSON.stringify(assessment), durationMs: Date.now() - start });

    res.json({ source, rules: rulesRaw.slice(0, 5000), ...assessment });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// ── GET /api/spiderclaw/agent/system-health ───────────────────────────────────

router.get("/agent/system-health", async (_req, res) => {
  try {
    const [load1, load5, load15] = os.loadavg();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedPct = Math.round((1 - freeMem / totalMem) * 100);
    const uptimeHrs = Math.round(os.uptime() / 3600);
    const cpuCount = os.cpus().length;

    let diskRaw = "";
    try {
      const { stdout } = await execAsync("df -h --output=target,size,used,avail,pcent 2>/dev/null || df -h", { timeout: 5_000 });
      diskRaw = stdout.trim();
    } catch { diskRaw = "unavailable"; }

    res.json({
      cpu: { load1, load5, load15, cores: cpuCount, loadPct: Math.round((load1 / cpuCount) * 100) },
      memory: { totalMb: Math.round(totalMem / 1e6), freeMb: Math.round(freeMem / 1e6), usedPct },
      uptimeHrs,
      platform: os.platform(),
      disk: diskRaw,
    });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
