/**
 * System Command Agent — FAM-SCA · Inventions SCAP/SCAE/SCAD/SCAF/SCAL (GP-#1095–#1100)
 * Propose → review → execute shell commands and SQL maintenance on the local machine.
 * Every executed command is hashed and stored for the GP chain.
 */
import { Router } from "express";
import { exec as nodeExec } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import os from "node:os";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";

const execAsync = promisify(nodeExec);
const router = Router();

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

// ── POST /api/spiderclaw/agent/command/propose ────────────────────────────────

router.post("/agent/command/propose", async (req, res) => {
  try {
    const { task, context = "" } = req.body as { task?: string; context?: string };
    if (!task?.trim()) return void res.status(400).json({ error: "task required" });

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const start = Date.now();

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

    const data = await r.json() as { choices?: { message?: { content?: string } }[] };
    const proposed = (data.choices?.[0]?.message?.content ?? "").trim().replace(/^```\w*\n?/, "").replace(/\n?```$/, "").trim();

    const gate = checkCommand(proposed);

    await logInference({
      model: ep.model,
      route: "sc-command/propose",
      prompt: task,
      response: proposed,
      durationMs: Date.now() - start,
    });

    res.json({ proposed, gate, task });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// ── POST /api/spiderclaw/agent/command/execute ────────────────────────────────

router.post("/agent/command/execute", async (req, res) => {
  try {
    await ready();
    const { command, task = "" } = req.body as { command?: string; task?: string };
    if (!command?.trim()) return void res.status(400).json({ error: "command required" });

    const gate = checkCommand(command.trim());
    if (!gate.allowed) {
      await pool.query(
        `INSERT INTO sc_command_history (task_description, proposed_command, executed, allowed, deny_reason)
         VALUES ($1,$2,FALSE,FALSE,$3)`,
        [task || command, command, gate.reason]
      );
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
    res.status(500).json({ error: (e as Error).message });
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
