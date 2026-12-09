/**
 * System Command Agent — FAM-SCA · Inventions SCAP/SCAE/SCAD/SCAF/SCAL (GP-#1095–#1100)
 * Propose → review → execute shell commands and SQL maintenance on the local machine.
 * Every executed command is hashed and stored for the GP chain.
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { execFile as nodeExecFile } from "node:child_process";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import os from "node:os";
import cyberOverwatch from "@workspace/cyber-overwatch";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { authorizeSpiderclawInference } from "../lib/spiderclawInferencePolicy.js";
import { getUserEmail, requireAdmin, requireAuth, verifyToken } from "../middleware/security.js";
import { requireClerkAdminOrLegacyAuth } from "../middleware/clerkOrLegacyAdmin.js";
import { approvedReadOnlyCommand } from "../lib/spiderclaw-readonly-command.js";
import { recordInternalAgentActivity, recordInternalActivityInvocation, type InternalActivityEvent } from "../services/internalAgentActivityRecorder.js";
import {
  executeReadOnlySkill,
  getCatalog,
  getPublicCatalogEnvelope,
  getResponseReadiness,
} from "../services/cyberOverwatchCatalog.js";

const execFileAsync = promisify(nodeExecFile);
const router = Router();
// An unscoped request still needs a verified user. These routes must never
// expose host diagnostics or shell execution to an unauthenticated caller.
router.use("/agent", requireAuth);
router.use("/agent", (_req, res, next) => {
  if (process.env.SPIDERCLAW_LOCAL_COMMANDS !== "1") {
    return void res.status(503).json({ error: "Local Hub agent operations are not enabled on this host" });
  }
  next();
});

function requireLocalOverwatchActivation(req: Request, res: Response, next: NextFunction): void {
  const address = req.socket.remoteAddress?.replace(/^::ffff:/, "");
  const isLoopback = address === "127.0.0.1" || address === "::1";
  if (process.env.SPIDERCLAW_LOCAL_COMMANDS !== "1" || !isLoopback) {
    res.status(503).json({ error: "Local Cyber Overwatch activation is not available" });
    return;
  }
  next();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The public catalog is package-owned static data only. Keep both catalog
// routes ahead of the broad authentication wall in routes/index.ts.
router.get("/overwatch/catalog", (_req, res) => {
  try {
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(getPublicCatalogEnvelope());
  } catch {
    res.status(503).json({ error: "Shared Cyber Overwatch catalog is unavailable" });
  }
});

// Native GUI parity deliberately returns the package envelope unchanged.
router.get("/native/overwatch/catalog", (_req, res) => {
  try {
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(getCatalog());
  } catch {
    res.status(503).json({ error: "Shared Cyber Overwatch catalog is unavailable" });
  }
});

let hubHealthInProgress = false;
let lastHubCheck: Awaited<ReturnType<typeof cyberOverwatch.checkConfiguredHub>> | null = null;
const observerSha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const observerTable = `CREATE TABLE IF NOT EXISTS spiderclaw_observer_pairing (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  credential_hash TEXT NOT NULL,
  paired_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;

function loopbackBrowserFreeRequest(req: Request, res: Response): boolean {
  res.setHeader("Cache-Control", "no-store");
  if (!/^(?:127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.get("Host") ?? "")) {
    res.status(403).json({ error: "loopback_host_required" });
    return false;
  }
  if (req.get("Origin") || req.get("X-SpiderClaw-Pairing") !== "jacob") {
    res.status(403).json({ error: "desktop_app_pairing_required" });
    return false;
  }
  if (Object.keys(req.query).length || (req.body !== undefined && (!isRecord(req.body) || Object.keys(req.body).length))) {
    res.status(400).json({ error: "pairing_does_not_accept_parameters" });
    return false;
  }
  return true;
}

// One read-only observation reader may be paired per Hub. The credential is
// returned once and only its hash is kept. The first local caller wins, so the
// operator must pair before untrusted local programs run; revoke needs the
// credential itself, or the operator can delete the single row.
router.post("/overwatch/observer/pair", requireLocalOverwatchActivation, async (req, res) => {
  if (!loopbackBrowserFreeRequest(req, res)) return;
  try {
    await pool.query(observerTable);
    const credential = randomBytes(32).toString("base64url");
    const inserted = await pool.query(
      "INSERT INTO spiderclaw_observer_pairing (id, credential_hash) VALUES (1, $1) ON CONFLICT (id) DO NOTHING RETURNING id",
      [observerSha256(credential)],
    );
    if (!inserted.rows[0]) {
      res.status(409).json({ error: "observer_already_paired" });
      return;
    }
    res.status(201).json({ credential, credentialType: "observation-reader" });
  } catch {
    res.status(503).json({ error: "observer_pairing_unavailable" });
  }
});

router.delete("/overwatch/observer/pair", requireLocalOverwatchActivation, async (req, res) => {
  if (!loopbackBrowserFreeRequest(req, res)) return;
  const token = req.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!token) {
    res.status(401).json({ error: "observation_reader_required" });
    return;
  }
  try {
    await pool.query(observerTable);
    const removed = await pool.query(
      "DELETE FROM spiderclaw_observer_pairing WHERE id = 1 AND credential_hash = $1 RETURNING id",
      [observerSha256(token)],
    );
    if (!removed.rows[0]) {
      res.status(401).json({ error: "observation_reader_required" });
      return;
    }
    res.status(204).end();
  } catch {
    res.status(503).json({ error: "observer_pairing_unavailable" });
  }
});

async function observationReaderAllowed(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const expected = process.env.SPIDERCLAW_OBSERVATION_READ_TOKEN ?? "";
  if (/^[A-Za-z0-9_-]{43}$/.test(expected) && timingSafeEqual(Buffer.from(expected), Buffer.from(token))) return true;
  try {
    await pool.query(observerTable);
    const row = await pool.query("SELECT credential_hash FROM spiderclaw_observer_pairing WHERE id = 1");
    const hash = row.rows[0]?.credential_hash as string | undefined;
    return !!hash && /^[a-f0-9]{64}$/.test(hash)
      && timingSafeEqual(Buffer.from(hash), Buffer.from(observerSha256(token)));
  } catch {
    return false;
  }
}

router.get("/overwatch/latest-hub-check", requireLocalOverwatchActivation, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!/^(?:127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(req.get("Host") ?? "")) {
    res.status(403).json({ error: "loopback_host_required" });
    return;
  }
  const token = req.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!(await observationReaderAllowed(token))) {
    res.status(401).json({ error: "observation_reader_required" });
    return;
  }
  if (Object.keys(req.query).length) {
    res.status(400).json({ error: "observation_does_not_accept_parameters" });
    return;
  }
  const observation = lastHubCheck && Date.now() - Date.parse(lastHubCheck.checkedAt) < 60_000
    ? { checkedAt: lastHubCheck.checkedAt, status: lastHubCheck.status, signals: lastHubCheck.signals }
    : null;
  res.json({ source: "spiderclaw", observation, signedReceipt: false });
});

router.post(
  "/overwatch/hub-health",
  requireClerkAdminOrLegacyAuth,
  requireAdmin,
  requireLocalOverwatchActivation,
  async (req: Request, res: Response): Promise<void> => {
    if (Object.keys(req.query).length > 0
      || (req.body !== undefined && (!isRecord(req.body) || Object.keys(req.body).length > 0))) {
      res.status(400).json({ error: "This check uses the operator-configured Hub, not request data." });
      return;
    }
    const actor = getUserEmail(req);
    if (!actor || actor.startsWith("unverified:")) {
      res.status(401).json({ error: "verified_actor_required" });
      return;
    }
    if (hubHealthInProgress) {
      res.status(409).json({ error: "A configured Hub check is already running." });
      return;
    }
    hubHealthInProgress = true;
    try {
      lastHubCheck = null;
      const observation = await cyberOverwatch.checkConfiguredHub(process.env.SPIDERCLAW_HUB_API_BASE ?? "");
      lastHubCheck = observation;
      res.setHeader("Cache-Control", "no-store");
      res.json({ observation, signedReceipt: false });
    } catch {
      res.status(503).json({ error: "The configured Hub check could not be completed." });
    } finally {
      hubHealthInProgress = false;
    }
  },
);

router.post(
  "/overwatch/observe",
  requireClerkAdminOrLegacyAuth,
  requireAdmin,
  requireLocalOverwatchActivation,
  async (req: Request, res: Response): Promise<void> => {
    const body: unknown = req.body;
    if (!isRecord(body) || Object.keys(body).some((key) => !["skillId", "projectId"].includes(key))) {
      res.status(400).json({ error: "Only skillId and optional projectId are accepted" });
      return;
    }

    const skillId = body.skillId;
    if (typeof skillId !== "string") {
      res.status(400).json({ error: "skillId is required" });
      return;
    }
    const catalog = getCatalog();
    const skill = catalog.skills.find((entry) => entry.id === skillId);
    if (!skill) {
      res.status(400).json({ error: "unknown_skill_id" });
      return;
    }
    if (skill.access !== "read_only" || skill.executionStatus !== "available") {
      res.status(403).json({ error: "skill_unavailable", skillId });
      return;
    }
    if (!["host.processes", "host.listeners", "host.security-posture"].includes(skillId)) {
      res.status(403).json({ error: "skill_not_enabled_for_observation", skillId });
      return;
    }
    const actor = getUserEmail(req);
    if (!actor || actor.startsWith("unverified:")) {
      res.status(401).json({ error: "verified_actor_required" });
      return;
    }

    let projectScope: { projectId: number; ownerVerified: true } | null = null;
    if (body.projectId !== undefined) {
      const projectId = body.projectId;
      if (typeof projectId !== "number" || !Number.isSafeInteger(projectId) || projectId <= 0) {
        res.status(400).json({ error: "invalid_project_id" });
        return;
      }
      try {
        const { rows } = await pool.query<{ owner_email: string | null }>(
          "SELECT owner_email FROM qs_projects WHERE id = $1",
          [projectId],
        );
        if (!rows[0]) {
          res.status(404).json({ error: "project_not_found" });
          return;
        }
        if (String(rows[0].owner_email ?? "").trim().toLowerCase() !== actor.toLowerCase()) {
          res.status(403).json({ error: "project_owner_required" });
          return;
        }
        projectScope = { projectId, ownerVerified: true };
      } catch {
        res.status(503).json({ error: "project_scope_unavailable" });
        return;
      }
    }

    // The installer must explicitly enable local commands, and this API is
    // only a macOS-local activation surface. Cloud/Linux API hosts cannot
    // collect their own host state through this route.
    if (process.platform !== "darwin") {
      res.status(503).json({ error: "Local Cyber Overwatch observations require a Darwin host" });
      return;
    }

    try {
      const observation = await executeReadOnlySkill(skillId);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        source: {
          catalogVersion: catalog.version,
          catalogDigest: catalog.checksum,
          checksumAlgorithm: catalog.checksumAlgorithm,
          checksumIsSignature: false,
        },
        actor,
        project: projectScope,
        observation,
        readiness: getResponseReadiness(),
        cloudC2: {
          status: "unknown",
          reason: "No verified signed node record was supplied; cloud C2 state and model stages are not inferred.",
        },
      });
    } catch {
      res.status(503).json({ error: "Cyber Overwatch read-only observation failed" });
    }
  },
);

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

function checkCommand(cmd: string): { allowed: boolean; reason?: string } {
  return approvedReadOnlyCommand(cmd)
    ? { allowed: true }
    : { allowed: false, reason: "Only exact, reviewed read-only local diagnostic commands are permitted." };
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

    const inferenceInput = JSON.stringify({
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
        });
    const actor = spiderclawInferenceActor(req);
    const authorizationRequestId = await authorizeSpiderclawInference({
      actor, route: "sc-command/propose", requestBody: inferenceInput,
      provider: ep.isLocal ? "local" : "configured-hosted",
    });
    let proposed = "";
    let proposalModel = ep.model;
    try {
      const r = await fetch(`${ep.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
        body: inferenceInput,
        signal: AbortSignal.timeout(60_000),
      });
      if (!r.ok) throw new Error(`model_http_${r.status}`);
      const data = await r.json() as { choices?: { message?: { content?: string } }[] };
      proposed = (data.choices?.[0]?.message?.content ?? "").trim().replace(/^```\w*\n?/, "").replace(/\n?```$/, "").trim();
    } catch {
      await logInference({ userLabel: actor ?? "unattributed", model: ep.model,
        route: "sc-command/propose", prompt: inferenceInput, response: "MODEL_REQUEST_FAILED",
        durationMs: Date.now() - start, sourceKind: "model", outcome: "failed", authorizationRequestId });
      proposed = deterministicReadOnlyCommand(task);
      proposalModel = "deterministic-readonly-command-v1";
    }

    const gate = checkCommand(proposed);

    const inferenceAudit = await logInference({
      userLabel: actor ?? "unattributed",
      model: proposalModel,
      route: "sc-command/propose",
      prompt: inferenceInput || JSON.stringify({ task, context, mode: "deterministic-readonly-command-v1" }),
      response: proposed,
      durationMs: Date.now() - start,
      sourceKind: proposalModel === "deterministic-readonly-command-v1" ? "deterministic" : "model",
      ...(proposalModel !== "deterministic-readonly-command-v1" ? { authorizationRequestId } : {}),
    });
    if (inferenceAudit.status !== "RECORDED") {
      await activity(operation, [{ actionType: "ERROR", status: "FAILURE", errorCode: "AUDIT_RETENTION_UNAVAILABLE" },
        { actionType: "RUN_COMPLETED", status: "FAILURE", errorCode: "AUDIT_RETENTION_UNAVAILABLE" }]);
      return void res.status(503).json({ error: "Proposal audit could not be retained. No executable proposal is released.", inferenceAudit });
    }
    await activity(operation, [
      { actionType: "PROMPT_SUBMITTED", status: "SUCCESS", prompt: task, input: context },
      { actionType: "POLICY_DECISION", status: gate.allowed ? "SUCCESS" : "DENIED", policyDecision: gate.allowed ? "ALLOWED" : "DENIED" },
      { actionType: "OUTPUT_PRODUCED", status: "SUCCESS", output: proposed }, { actionType: "RUN_COMPLETED", status: gate.allowed ? "SUCCESS" : "DENIED", latencyMs: Date.now() - start },
    ]);

    res.json({ proposed, gate, task, inferenceAudit });
  } catch (e) {
    await activity(operation, [{ actionType: "ERROR", status: "FAILURE", errorCode: "PROPOSE_FAILED" }, { actionType: "RUN_COMPLETED", status: "FAILURE", errorCode: "PROPOSE_FAILED" }]);
    res.status((e as any).status ?? 500).json({ error: (e as Error).message });
  }
});

// ── POST /api/spiderclaw/agent/command/execute ────────────────────────────────

router.post("/agent/command/execute", async (req, res) => {
  let scope: { projectId: number; actor: string } | null = null; let operation: ActivityScope | null = null;
  let toolAttempt: { command: string; start: number } | undefined;
  let toolAuditAttempted = false;
  try {
    const { command, task = "", projectId, operationId } = req.body as { command?: string; task?: string; projectId?: number; operationId?: string };
    scope = await ledgerScope(req, projectId);
    let correlationId: string;
    try { correlationId = scope ? clientCorrelation(req, operationId) : randomUUID(); }
    catch (error) { if (scope) await invalidOperationAttempt(scope, "sc-command/execute", "tool:sc-command-execute"); return void res.status((error as any).status ?? 400).json({ error: (error as Error).message }); }
    operation = await startActivity(scope, "sc-command/execute", "tool:sc-command-execute", correlationId);
    await ready();
    if (!command?.trim()) { await activity(operation,[{actionType:"ERROR",status:"FAILURE",errorCode:"COMMAND_REQUIRED"},{actionType:"RUN_COMPLETED",status:"FAILURE",errorCode:"COMMAND_REQUIRED"}]); return void res.status(400).json({ error: "command required" }); }

    const gate = checkCommand(command);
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
      const actionAudit = await logInference({ userLabel: spiderclawInferenceActor(req) ?? "unattributed",
        model: "read-only-command", route: "sc-command/execute", sourceKind: "tool", outcome: "denied",
        prompt: command, response: JSON.stringify({ allowed: false, executed: false, code: "COMMAND_BLOCKED" }), durationMs: 0 });
      return void res.status(403).json({ error: "Command blocked", reason: gate.reason, actionAudit });
    }

    const start = Date.now();
    toolAttempt = { command, start };
    let stdout = "";
    let stderr = "";
    let exitCode = 0;

    try {
      const [file, ...args] = approvedReadOnlyCommand(command)!;
      const result = await execFileAsync(file, args, { timeout: 30_000, maxBuffer: 1024 * 1024, shell: false });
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

    const actionAudit = await logInference({ userLabel: spiderclawInferenceActor(req) ?? "unattributed",
      model: "read-only-command", route: "sc-command/execute", sourceKind: "tool",
      outcome: exitCode === 0 ? "succeeded" : "failed", prompt: command,
      response: JSON.stringify({ executed: true, exitCode, outputHash }), durationMs });
    toolAuditAttempted = true;
    if (actionAudit.status !== "RECORDED") return void res.status(503).json({
      error: "The read-only command ran, but its audit retention was not confirmed. Do not rerun it automatically.",
      executed: true, exitCode, actionAudit });
    res.json({
      id: row.id,
      command,
      stdout: stdout.slice(0, 4000),
      stderr: stderr.slice(0, 1000),
      exitCode,
      outputHash,
      durationMs,
      receipt: `SCAE-${row.id}-${outputHash}`,
      actionAudit,
    });
  } catch (e) {
    if (toolAttempt && !toolAuditAttempted) await logInference({
      userLabel: spiderclawInferenceActor(req) ?? "unattributed", model: "read-only-command",
      route: "sc-command/execute", sourceKind: "tool", outcome: "failed", prompt: toolAttempt.command,
      response: JSON.stringify({ completion: "unconfirmed" }), durationMs: Date.now() - toolAttempt.start });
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

router.get("/agent/firewall", async (req, res) => {
  const actor = spiderclawInferenceActor(req);
  if (!actor) return void res.status(401).json({ error: "Verified operator required" });
  let attempt: { model: string; prompt: string; start: number } | undefined;
  let modelCompleted = false;
  try {
    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });

    let rulesRaw = "";
    let source = "unknown";

    // Try ufw first, then iptables, then nft
    for (const [file, args, src] of [
      ["ufw", ["status", "verbose"], "ufw"],
      ["iptables", ["-L", "-n", "-v"], "iptables"],
      ["nft", ["list", "ruleset"], "nft"],
    ] as [string, string[], string][]) {
      try {
        const { stdout } = await execFileAsync(file, args, { timeout: 5_000, shell: false });
        if (stdout.trim().length > 10) { rulesRaw = stdout.trim(); source = src; break; }
      } catch { /* try next */ }
    }

    if (!rulesRaw) {
      return void res.json({ source: "none", rules: "", assessment: "Could not read firewall rules — may need elevated permissions.", recommendations: [] });
    }

    // AI assessment
    const start = Date.now();
    const prompt = JSON.stringify({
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
      });
    attempt = { model: ep.model, prompt, start };
    const r = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: prompt,
      signal: AbortSignal.timeout(60_000),
    });

    if (!r.ok) throw new Error("Local firewall model request failed");
    const data = await r.json() as { choices?: { message?: { content?: string } }[] };
    let assessment: { risk?: string; findings?: string[]; recommendations?: string[] } = {};
    try {
      assessment = JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
    } catch { throw new Error("Local firewall model returned an unusable answer"); }
    if (!assessment || typeof assessment !== "object" || Array.isArray(assessment) ||
        !["low", "medium", "high"].includes(assessment.risk ?? "") ||
        !Array.isArray(assessment.findings) || !Array.isArray(assessment.recommendations))
      throw new Error("Local firewall model returned an unusable answer");
    modelCompleted = true;
    const inferenceAudit = await logInference({ userLabel: actor, model: ep.model, route: "sc-command/firewall",
      sourceKind: "model", outcome: "succeeded", prompt, response: JSON.stringify(assessment), durationMs: Date.now() - start });
    if (inferenceAudit.status !== "RECORDED") return void res.status(503).json({
      error: "Firewall review audit could not be retained. No governed review is released.", inferenceAudit });

    res.json({ source, rules: rulesRaw.slice(0, 5000), ...assessment, inferenceAudit });
  } catch (e) {
    if (attempt && !modelCompleted) await logInference({ userLabel: actor, model: attempt.model,
      route: "sc-command/firewall", sourceKind: "model", outcome: "failed",
      prompt: attempt.prompt, response: "", durationMs: Date.now() - attempt.start });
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
      const { stdout } = await execFileAsync("df", ["-h"], { timeout: 5_000, shell: false });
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
