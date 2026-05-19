/**
 * Intelligence Layer — agent health & command execution.
 *
 * Mounted at /api/agents and /api-server/api/agents.
 * Gated by `requireApiKey` + `requireParentOrigin` at mount time.
 *
 * SECURITY WARNING:
 *   POST /api/agents/exec runs an arbitrary shell command on the host.
 *   Anyone holding KOJIE_API_KEY can fully compromise the machine. Rotate
 *   the key on any suspicion of leak. Flip env AGENT_COMMAND_EXEC=disabled
 *   to instantly disable command execution without redeploy.
 */

import { Router, type IRouter, type Request, type Response } from "express";
import { spawn } from "node:child_process";
import { db, auditLogsTable } from "@workspace/db";
import {
  getAgentHealth,
  listAgentHealth,
  reportAgentError,
  heartbeat,
  setAgentStatus,
  type AgentStatus,
} from "../lib/agentRegistry.js";
import { relayState } from "../lib/guardianPosseRelay.js";

const router: IRouter = Router();

// ── helpers ───────────────────────────────────────────────────────────────────

function callerIdentity(req: Request) {
  // `trust proxy = 1` is set in app.ts, so req.ip is the verified
  // first-hop client behind the Replit proxy. We keep the raw forwarded
  // chain as supplemental, NOT authoritative, metadata.
  return {
    ip: req.ip ?? req.socket?.remoteAddress ?? null,
    forwardedRaw: (req.headers["x-forwarded-for"] as string) ?? null,
    origin: (req.headers["origin"] as string) ?? null,
    ua: (req.headers["user-agent"] as string)?.slice(0, 200) ?? null,
  };
}

async function auditAgentEvent(
  eventType: string,
  req: Request,
  statusCode: number,
  metadata: Record<string, unknown>,
): Promise<void> {
  try {
    await db.insert(auditLogsTable).values({
      eventType,
      userEmail: null,
      ipAddress: callerIdentity(req).ip,
      userAgent: (req.headers["user-agent"] as string) ?? null,
      method: req.method,
      path: req.path,
      statusCode,
      latencyMs: null,
      metadata: metadata as any,
    });
  } catch {
    /* never throw from audit */
  }
}

// Mirror live relay state into the registry on every health read so we surface
// the latest checkin/error/queue numbers without polluting the relay module.
function refreshRelayHealth(): void {
  heartbeat("guardian-posse-relay", {
    registered: relayState.registered,
    online: relayState.online,
    activeJobs: relayState.activeJobs,
    errors: relayState.errors,
    relayId: relayState.relayId ?? "",
  });
  if (relayState.lastCheckin) {
    // Treat last successful checkin as the heartbeat.
    heartbeat("guardian-posse-relay", {
      lastCheckinIso: relayState.lastCheckin.toISOString(),
    });
  }
  setAgentStatus(
    "guardian-posse-relay",
    relayState.online ? undefined : ("down" as AgentStatus),
  );
}

// ── GET /api/agents/health ────────────────────────────────────────────────────
router.get("/health", (_req: Request, res: Response) => {
  refreshRelayHealth();
  const agents = listAgentHealth();
  const summary = {
    total: agents.length,
    ok: agents.filter((a) => a.status === "ok").length,
    degraded: agents.filter((a) => a.status === "degraded").length,
    down: agents.filter((a) => a.status === "down").length,
    unknown: agents.filter((a) => a.status === "unknown").length,
  };
  res.json({
    ok: true,
    ts: new Date().toISOString(),
    uptimeSec: Math.floor(process.uptime()),
    nodeEnv: process.env.NODE_ENV ?? "development",
    commandExecEnabled: process.env.AGENT_COMMAND_EXEC !== "disabled",
    summary,
    agents,
  });
});

// ── GET /api/agents/:id/health ────────────────────────────────────────────────
router.get("/:id/health", (req: Request, res: Response) => {
  const id = String(req.params.id ?? "");
  if (id === "guardian-posse-relay") refreshRelayHealth();
  const health = getAgentHealth(id);
  if (!health) {
    res.status(404).json({ error: "agent_not_found", id });
    return;
  }
  res.json({ ok: true, ts: new Date().toISOString(), agent: health });
});

// ── POST /api/agents/exec ─────────────────────────────────────────────────────
// Arbitrary shell command execution. Per explicit user decision.
// Guardrails:
//   • AGENT_COMMAND_EXEC=disabled kill-switch → 503
//   • Default 30s timeout, hard max 300s
//   • Output truncated at 256 KB per stream
//   • Every invocation written to audit_logs with full command + exit code +
//     truncated stdout/stderr
//   • SIGTERM on timeout, then SIGKILL 5s later
const MAX_OUTPUT_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 300_000;

interface ExecResult {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
  timedOut: boolean;
  elapsedMs: number;
}

function runShell(
  command: string,
  cwd: string,
  timeoutMs: number,
): Promise<ExecResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    // detached:true puts the child in its own process group whose PGID == child.pid.
    // Killing -pid signals every descendant the command spawned (nohup foo &, etc.),
    // so timeout enforcement actually contains the workload instead of just orphaning it.
    const child = spawn("/bin/bash", ["-c", command], {
      cwd,
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });

    let stdoutBuf = Buffer.alloc(0);
    let stderrBuf = Buffer.alloc(0);
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let timedOut = false;

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdoutBuf.length >= MAX_OUTPUT_BYTES) {
        stdoutTruncated = true;
        return;
      }
      stdoutBuf = Buffer.concat([stdoutBuf, chunk]).subarray(0, MAX_OUTPUT_BYTES);
      if (stdoutBuf.length >= MAX_OUTPUT_BYTES) stdoutTruncated = true;
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrBuf.length >= MAX_OUTPUT_BYTES) {
        stderrTruncated = true;
        return;
      }
      stderrBuf = Buffer.concat([stderrBuf, chunk]).subarray(0, MAX_OUTPUT_BYTES);
      if (stderrBuf.length >= MAX_OUTPUT_BYTES) stderrTruncated = true;
    });

    const killGroup = (sig: NodeJS.Signals) => {
      if (child.pid == null) return;
      try {
        // Negative PID → signal the whole process group (every descendant).
        process.kill(-child.pid, sig);
      } catch {
        // Group may already be reaped; fall back to direct child kill.
        try { child.kill(sig); } catch { /* noop */ }
      }
    };

    const killTimer = setTimeout(() => {
      timedOut = true;
      killGroup("SIGTERM");
      setTimeout(() => killGroup("SIGKILL"), 5_000);
    }, timeoutMs);

    child.on("close", (code, signal) => {
      clearTimeout(killTimer);
      resolve({
        exitCode: code,
        signal,
        stdout: stdoutBuf.toString("utf8"),
        stderr: stderrBuf.toString("utf8"),
        stdoutTruncated,
        stderrTruncated,
        timedOut,
        elapsedMs: Date.now() - start,
      });
    });

    child.on("error", (err) => {
      clearTimeout(killTimer);
      resolve({
        exitCode: null,
        signal: null,
        stdout: "",
        stderr: `[spawn error] ${err.message}`,
        stdoutTruncated: false,
        stderrTruncated: false,
        timedOut: false,
        elapsedMs: Date.now() - start,
      });
    });
  });
}

router.post("/exec", async (req: Request, res: Response) => {
  if (process.env.AGENT_COMMAND_EXEC === "disabled") {
    await auditAgentEvent("agent_exec_blocked_killswitch", req, 503, {});
    res.status(503).json({ error: "agent_command_exec_disabled" });
    return;
  }

  const body = req.body ?? {};
  const command = typeof body.command === "string" ? body.command : "";
  const cwd =
    typeof body.cwd === "string" && body.cwd.length > 0
      ? body.cwd
      : process.cwd();
  const timeoutMs = Math.min(
    Math.max(Number(body.timeoutMs ?? DEFAULT_TIMEOUT_MS) | 0, 1_000),
    MAX_TIMEOUT_MS,
  );

  if (!command.trim()) {
    res.status(400).json({ error: "command_required" });
    return;
  }
  if (command.length > 16_384) {
    res.status(400).json({ error: "command_too_long", maxLen: 16_384 });
    return;
  }

  const caller = callerIdentity(req);
  console.warn(
    `[agents/exec] START ip=${caller.ip} origin=${caller.origin} ` +
      `len=${command.length} timeoutMs=${timeoutMs} cwd=${cwd}`,
  );

  let result: ExecResult;
  try {
    result = await runShell(command, cwd, timeoutMs);
  } catch (err: any) {
    reportAgentError("guardian-posse-relay", `exec failed: ${err?.message ?? err}`);
    await auditAgentEvent("agent_exec_error", req, 500, {
      command,
      cwd,
      timeoutMs,
      error: err?.message ?? String(err),
    });
    res.status(500).json({ error: "exec_failed", message: err?.message ?? "unknown" });
    return;
  }

  console.warn(
    `[agents/exec] DONE  exit=${result.exitCode} signal=${result.signal} ` +
      `elapsedMs=${result.elapsedMs} timedOut=${result.timedOut}`,
  );

  await auditAgentEvent("agent_exec", req, result.exitCode === 0 ? 200 : 200, {
    command,
    cwd,
    timeoutMs,
    exitCode: result.exitCode,
    signal: result.signal,
    timedOut: result.timedOut,
    elapsedMs: result.elapsedMs,
    stdoutBytes: result.stdout.length,
    stderrBytes: result.stderr.length,
    stdoutTruncated: result.stdoutTruncated,
    stderrTruncated: result.stderrTruncated,
    stdoutPreview: result.stdout.slice(0, 4_000),
    stderrPreview: result.stderr.slice(0, 4_000),
    callerIp: caller.ip,
    callerOrigin: caller.origin,
  });

  res.json({
    ok: result.exitCode === 0 && !result.timedOut,
    exitCode: result.exitCode,
    signal: result.signal,
    timedOut: result.timedOut,
    elapsedMs: result.elapsedMs,
    stdout: result.stdout,
    stderr: result.stderr,
    stdoutTruncated: result.stdoutTruncated,
    stderrTruncated: result.stderrTruncated,
  });
});

export default router;
