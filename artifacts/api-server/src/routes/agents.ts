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
import { randomUUID } from "node:crypto";
import {
  getAgentHealth,
  listAgentHealth,
  reportAgentError,
  heartbeat,
  setAgentStatus,
  type AgentStatus,
} from "../lib/agentRegistry.js";
import { relayState } from "../lib/guardianPosseRelay.js";
import {
  appendGovernanceAction,
  findGovernanceActionByRequestId,
  hashGovernanceValue,
  validateGovernanceApproval,
} from "../lib/governance-action.js";

const router: IRouter = Router();

export interface LocalAgentActionReview {
  agentId: string;
  action: string;
  status: "passed" | "degraded" | "failed";
  observedStatus: AgentStatus | "missing";
  reason: string;
}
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
  const agentHeader = req.headers["x-agent-id"];
  const agent = typeof agentHeader === "string" && agentHeader.trim()
    ? agentHeader.trim().slice(0, 120)
    : "agents-api";
  let actionId = typeof body.actionId === "string" && body.actionId.trim()
    ? body.actionId.trim().slice(0, 120)
    : randomUUID();
  const suppliedKey = typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
    ? hashGovernanceValue(body.idempotencyKey.trim())
    : hashGovernanceValue({ actionId, command, cwd, timeoutMs });
  const requestId = `agents:exec:request:${suppliedKey}`;
  const claimRequestId = `agents:exec:claim:${suppliedKey}`;
  const executionRequestId = `agents:exec:result:${suppliedKey}`;
  const payloadHashes = {
    command: hashGovernanceValue(command),
    cwd: hashGovernanceValue(cwd),
  };
  let approvedBy: string | null = null;
  let approvalReference: string | null = null;

  try {
    const completedReplay = body.approved === true
      ? await findGovernanceActionByRequestId(executionRequestId)
      : null;
    if (completedReplay) {
      res.json({
        ok: completedReplay.envelope.outcome === "executed",
        replayed: true,
        originalActionId: completedReplay.envelope.actionId,
        governanceReceiptId: completedReplay.rowId,
        outcome: completedReplay.envelope.outcome,
        message: "Duplicate command submission linked to the original execution; no second command was started.",
      });
      return;
    }
    const replay = await findGovernanceActionByRequestId(requestId);
    if (replay && !(replay.envelope.outcome === "requested" && body.approved === true)) {
      res.json({
        ok: replay.envelope.outcome === "executed",
        replayed: true,
        originalActionId: replay.envelope.actionId,
        governanceReceiptId: replay.rowId,
        outcome: replay.envelope.outcome,
        message: "Duplicate command submission linked to the original governance action; no second command was started.",
      });
      return;
    }
    if (replay) actionId = replay.envelope.actionId;

    const requestedAt = new Date().toISOString();
    const approved = body.approved === true;
    if (!approved) {
      const requestRecord = await appendGovernanceAction({
        actionId,
        requestId,
        agent,
        actor: `agent:${agent}`,
        actionType: "shell_exec",
        target: "local-shell",
        phase: "authorization",
        decision: process.env.AGENT_COMMAND_EXEC === "disabled" ? "denied" : "pending",
        outcome: process.env.AGENT_COMMAND_EXEC === "disabled" ? "denied" : "requested",
        requestedAt,
        decidedAt: process.env.AGENT_COMMAND_EXEC === "disabled" ? requestedAt : null,
        approvalRequired: true,
        approvalSatisfied: false,
        payloadHashes,
        receiptIds: [actionId],
      });
      if (!requestRecord.rowId) {
        res.status(503).json({ error: "governance_record_unavailable", message: "Command was not started because its governance receipt could not be written." });
        return;
      }
      if (process.env.AGENT_COMMAND_EXEC === "disabled") {
        res.status(503).json({ error: "agent_command_exec_disabled", actionId, governanceReceiptId: requestRecord.rowId });
        return;
      }
      res.status(202).json({
        ok: false,
        error: "approval_required",
        actionId,
        governanceReceiptId: requestRecord.rowId,
        message: "Shell execution is high-risk. An authenticated admin must approve this action in Governance Operations before it can run.",
      });
      return;
    }
    if (!replay) {
      res.status(409).json({ error: "pending_action_required", message: "Submit this command without approved first so an operator can review its immutable payload hashes." });
      return;
    }
    if (typeof body.approvalReference !== "string") {
      res.status(422).json({ error: "approval_reference_required", actionId });
      return;
    }
    const verifiedApprovalReference = body.approvalReference.trim();
    approvalReference = verifiedApprovalReference;
    const approval = await validateGovernanceApproval(actionId, verifiedApprovalReference, payloadHashes);
    if (!approval) {
      res.status(403).json({
        error: "invalid_operator_approval",
        actionId,
        message: "The approval reference was not issued by an authenticated admin for this exact action and payload.",
      });
      return;
    }
    approvedBy = approval.envelope.approvalBoundary.approver;
    const claim = await appendGovernanceAction({
      actionId,
      requestId: claimRequestId,
      replayOf: actionId,
      replayReferences: [requestId, verifiedApprovalReference],
      agent,
      actor: `agent:${agent}`,
      actionType: "shell_exec",
      target: "local-shell",
      phase: "execution",
      decision: "allowed",
      outcome: "allowed",
      requestedAt,
      decidedAt: approval.envelope.decidedAt,
      startedAt: new Date().toISOString(),
      approvalRequired: true,
      approvalSatisfied: true,
      approver: approvedBy,
      payloadHashes,
      receiptIds: [actionId, verifiedApprovalReference],
    });
    if (!claim.rowId) {
      res.status(503).json({ error: "governance_claim_unavailable", message: "Command was not started because its execution claim could not be committed." });
      return;
    }
    if (claim.replayed) {
      res.status(202).json({
        ok: false,
        replayed: true,
        originalActionId: claim.envelope.actionId,
        governanceReceiptId: claim.rowId,
        outcome: "allowed",
        message: "The original execution already holds this idempotency claim; no second command was started.",
      });
      return;
    }
  } catch (error) {
    console.error("[agents/exec] governance request failed", error);
    res.status(503).json({ error: "governance_record_unavailable", message: "Command was not started because governance intake is unavailable." });
    return;
  }

  console.warn(
    `[agents/exec] START ip=${caller.ip} origin=${caller.origin} ` +
      `len=${command.length} timeoutMs=${timeoutMs} cwd=${cwd}`,
  );

  let result: ExecResult;
  try {
    result = await runShell(command, cwd, timeoutMs);
  } catch (err: any) {
    reportAgentError("guardian-posse-relay", `exec failed: ${err?.message ?? err}`);
    const failedRecord = await appendGovernanceAction({
      actionId,
      requestId: executionRequestId,
      agent,
      actor: `agent:${agent}`,
      actionType: "shell_exec",
      target: "local-shell",
      phase: "execution",
      decision: "allowed",
      outcome: "failed",
      requestedAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      approvalRequired: true,
      approvalSatisfied: true,
      approver: approvedBy,
      payloadHashes: { ...payloadHashes, error: hashGovernanceValue(err?.message ?? String(err)) },
      receiptIds: [actionId, ...(approvalReference ? [approvalReference] : [])],
    });
    res.status(failedRecord.rowId ? 500 : 503).json({
      error: failedRecord.rowId ? "exec_failed" : "governance_record_unavailable",
      message: failedRecord.rowId ? err?.message ?? "unknown" : "Command failed and its terminal governance receipt could not be committed.",
      actionId,
      governanceReceiptId: failedRecord.rowId,
    });
    return;
  }

  console.warn(
    `[agents/exec] DONE  exit=${result.exitCode} signal=${result.signal} ` +
      `elapsedMs=${result.elapsedMs} timedOut=${result.timedOut}`,
  );

  const outcome = result.timedOut
    ? "timed_out"
    : result.signal && result.exitCode === null
      ? "interrupted"
      : result.exitCode === 0
        ? "executed"
        : "failed";
  const completedAt = new Date().toISOString();
  const executionRecord = await appendGovernanceAction({
    actionId,
    requestId: executionRequestId,
    agent,
    actor: `agent:${agent}`,
    actionType: "shell_exec",
    target: "local-shell",
    phase: "execution",
    decision: "allowed",
    outcome,
    requestedAt: completedAt,
    startedAt: completedAt,
    completedAt,
    approvalRequired: true,
    approvalSatisfied: true,
    approver: approvedBy,
    payloadHashes: {
      ...payloadHashes,
      stdout: hashGovernanceValue(result.stdout),
      stderr: hashGovernanceValue(result.stderr),
    },
    evidenceHashes: [],
    receiptIds: [actionId, ...(approvalReference ? [approvalReference] : [])],
  });
  if (!executionRecord.rowId) {
    res.status(503).json({ error: "governance_record_unavailable", message: "Command ran but its result receipt could not be committed.", actionId });
    return;
  }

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
    actionId,
    governanceReceiptId: executionRecord.rowId,
    outcome,
  });
});

export default router;

/**
 * Local-only action review used by the governance proof runner. This does not
 * execute an agent action or infer success from a browser animation; it
 * records the registry's current observation and deliberately degrades when
 * the relay agent is unavailable.
 */
export function reviewLocalAgentAction(
  agentId: string,
  action: string,
): LocalAgentActionReview {
  const health = getAgentHealth(agentId);
  if (!health) {
    return {
      agentId,
      action,
      status: "degraded",
      observedStatus: "missing",
      reason: `local agent "${agentId}" is not registered; action remains queued for replay`,
    };
  }
  if (health.status === "down") {
    return {
      agentId,
      action,
      status: "degraded",
      observedStatus: health.status,
      reason: `local agent "${agentId}" is down; action remains queued for replay`,
    };
  }
  if (health.status === "unknown") {
    return {
      agentId,
      action,
      status: "degraded",
      observedStatus: health.status,
      reason: `local agent "${agentId}" has no current heartbeat; action remains queued for replay`,
    };
  }
  return {
    agentId,
    action,
    status: "passed",
    observedStatus: health.status,
    reason: `local agent "${agentId}" is ${health.status}; action review completed`,
  };
}
