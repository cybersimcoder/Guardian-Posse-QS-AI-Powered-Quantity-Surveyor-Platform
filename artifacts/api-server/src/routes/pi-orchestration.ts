import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { and, asc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { db, fpePiCommands, fpePiNodes } from "@workspace/db";
import { requireAdmin, requireAuth } from "../middleware/security.js";
import { extractJsonObject, resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import {
  canonicalCommand,
  createNodeCredential,
  decryptNodeCredential,
  encryptNodeCredential,
  parseOperation,
  safeEqual,
  sha256,
  signCommand,
  type PiCommandEnvelope,
} from "./pi-orchestration-protocol.js";

const router = Router();
const NODE_ID_RE = /^[a-zA-Z0-9_.:-]{3,128}$/;

function bearer(req: Request): string {
  return String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
}

async function authenticateNode(req: Request, res: Response) {
  const nodeId = String(req.headers["x-gp-node-id"] ?? "");
  if (!NODE_ID_RE.test(nodeId)) {
    res.status(401).json({ ok: false, error: "invalid_node_identity" });
    return null;
  }
  const [node] = await db.select().from(fpePiNodes).where(eq(fpePiNodes.nodeId, nodeId)).limit(1);
  if (!node?.orchestrationCredentialHash) {
    res.status(401).json({ ok: false, error: "node_not_enrolled" });
    return null;
  }
  const credential = bearer(req);
  if (!node.orchestrationCredentialCiphertext) {
    res.status(401).json({ ok: false, error: "node_reenrollment_required" });
    return null;
  }
  const expected = decryptNodeCredential(node.orchestrationCredentialCiphertext);
  if (!credential || !safeEqual(credential, expected) || !safeEqual(sha256(credential), node.orchestrationCredentialHash)) {
    res.status(401).json({ ok: false, error: "invalid_node_credential" });
    return null;
  }
  return { node, credential };
}

router.post("/pi/v1/enroll", async (req, res) => {
  const bootstrap = process.env.PI_ENROLLMENT_TOKEN ?? "";
  const supplied = String(req.headers["x-pi-bootstrap-token"] ?? "");
  if (!bootstrap) return res.status(503).json({ ok: false, error: "enrollment_not_configured" });
  if (!supplied || !safeEqual(supplied, bootstrap)) {
    return res.status(401).json({ ok: false, error: "invalid_enrollment_token" });
  }
  const nodeId = String(req.body?.nodeId ?? "");
  if (!NODE_ID_RE.test(nodeId)) return res.status(400).json({ ok: false, error: "invalid_node_id" });
  const hostname = String(req.body?.hostname ?? "").slice(0, 255) || null;
  const version = 1;
  const existing = await db.select().from(fpePiNodes).where(eq(fpePiNodes.nodeId, nodeId)).limit(1);
  if (existing[0]?.orchestrationCredentialHash) {
    return res.status(409).json({ ok: false, error: "node_already_enrolled" });
  }
  const credential = createNodeCredential();
  const credentialHash = sha256(credential);
  const credentialCiphertext = encryptNodeCredential(credential);
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim() || null;
  if (existing.length) {
    await db.update(fpePiNodes).set({
      hostname,
      ipAddress: ip,
      lastSeenAt: new Date(),
      orchestrationCredentialHash: credentialHash,
      orchestrationCredentialCiphertext: credentialCiphertext,
      orchestrationCredentialVersion: version,
    }).where(eq(fpePiNodes.nodeId, nodeId));
  } else {
    await db.insert(fpePiNodes).values({
      nodeId,
      hostname,
      tier: String(req.body?.tier ?? "home").slice(0, 40),
      ipAddress: ip,
      orchestrationCredentialHash: credentialHash,
      orchestrationCredentialCiphertext: credentialCiphertext,
      orchestrationCredentialVersion: version,
      crtaReceipt: `PIENR-CR-${sha256(`${nodeId}|${hostname ?? ""}`).slice(0, 16).toUpperCase()}`,
    });
  }
  res.status(existing.length ? 200 : 201).json({
    ok: true,
    version: "gp.pi-node.v1",
    nodeId,
    credential,
    pollPath: "/api/pi/v1/commands/pull",
    heartbeatPath: "/api/pi/v1/heartbeat",
    intervalSeconds: 15,
  });
});

router.post("/pi/v1/heartbeat", async (req, res) => {
  const auth = await authenticateNode(req, res);
  if (!auth) return;
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim() || null;
  await db.update(fpePiNodes).set({
    lastSeenAt: new Date(),
    ipAddress: ip,
    hostname: String(req.body?.hostname ?? auth.node.hostname ?? "").slice(0, 255) || null,
    osVersion: String(req.body?.version ?? auth.node.osVersion ?? "").slice(0, 120) || null,
  }).where(eq(fpePiNodes.nodeId, auth.node.nodeId));
  res.json({ ok: true, nodeId: auth.node.nodeId, serverTime: new Date().toISOString() });
});

router.get("/pi/v1/commands/pull", async (req, res) => {
  const auth = await authenticateNode(req, res);
  if (!auth) return;
  const leaseToken = crypto.randomUUID();
  const leased = await db.execute(sql`
    WITH candidate AS (
      SELECT id FROM fpe_pi_commands
      WHERE node_id = ${auth.node.nodeId}
        AND expires_at > NOW()
        AND (
          status = 'pending'
          OR (status = 'delivered' AND lease_expires_at < NOW())
        )
      ORDER BY sequence ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE fpe_pi_commands AS command
    SET status = 'delivered',
        delivered_at = COALESCE(command.delivered_at, NOW()),
        lease_token = ${leaseToken},
        lease_expires_at = NOW() + INTERVAL '60 seconds'
    FROM candidate
    WHERE command.id = candidate.id
    RETURNING command.*
  `);
  const raw = leased.rows[0] as Record<string, unknown> | undefined;
  const row = raw ? {
    commandId: String(raw.command_id),
    nodeId: String(raw.node_id),
    sequence: Number(raw.sequence),
    operation: String(raw.operation),
    parameters: raw.parameters,
    issuedAt: new Date(String(raw.issued_at)),
    expiresAt: new Date(String(raw.expires_at)),
    approvalReference: String(raw.approval_reference),
    proposalHash: raw.proposal_hash ? String(raw.proposal_hash) : null,
  } : null;
  if (!row) return res.status(204).end();
  const command = {
    version: "gp.pi-command.v1",
    commandId: row.commandId,
    nodeId: row.nodeId,
    sequence: row.sequence,
    operation: row.operation,
    parameters: row.parameters as Record<string, unknown>,
    issuedAt: row.issuedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    approvalReference: row.approvalReference,
    proposalHash: row.proposalHash,
  } as PiCommandEnvelope;
  res.json({ ok: true, command, leaseToken, signature: signCommand(command, auth.credential) });
});

router.post("/pi/v1/commands/ack", async (req, res) => {
  const auth = await authenticateNode(req, res);
  if (!auth) return;
  const commandId = String(req.body?.commandId ?? "");
  const status = String(req.body?.status ?? "");
  const leaseToken = String(req.body?.leaseToken ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(commandId) ||
      !["accepted", "succeeded", "failed", "rejected", "indeterminate"].includes(status) ||
      (status === "accepted" && leaseToken !== "" && !/^[0-9a-f-]{36}$/i.test(leaseToken))) {
    return res.status(400).json({ ok: false, error: "invalid_ack" });
  }
  const resultSummary = JSON.stringify(req.body?.result ?? {}).slice(0, 4000);
  const terminal = status !== "accepted";
  const terminalPredicate = status === "rejected" && leaseToken === ""
    ? and(
        eq(fpePiCommands.commandId, commandId),
        eq(fpePiCommands.nodeId, auth.node.nodeId),
        or(
          eq(fpePiCommands.status, "accepted"),
          and(
            inArray(fpePiCommands.status, ["pending", "delivered"]),
            sql`${fpePiCommands.expiresAt} <= NOW()`,
          ),
        ),
      )
    : and(
        eq(fpePiCommands.commandId, commandId),
        eq(fpePiCommands.nodeId, auth.node.nodeId),
        eq(fpePiCommands.status, "accepted"),
      );
  const updated = await db.update(fpePiCommands).set({
    status,
    acknowledgedAt: terminal ? new Date() : null,
    resultSummary,
    resultHash: sha256(resultSummary),
    leaseExpiresAt: null,
  }).where(terminal
    ? terminalPredicate
    : and(
        eq(fpePiCommands.commandId, commandId),
        eq(fpePiCommands.nodeId, auth.node.nodeId),
        eq(fpePiCommands.status, "delivered"),
        eq(fpePiCommands.leaseToken, leaseToken),
        sql`${fpePiCommands.leaseExpiresAt} > NOW()`,
        sql`${fpePiCommands.expiresAt} > NOW()`,
      )
  ).returning({ commandId: fpePiCommands.commandId });
  if (!updated.length && status === "accepted" && leaseToken === "") {
    const existing = await db.select({ commandId: fpePiCommands.commandId })
      .from(fpePiCommands)
      .where(and(
        eq(fpePiCommands.commandId, commandId),
        eq(fpePiCommands.nodeId, auth.node.nodeId),
        eq(fpePiCommands.status, "accepted"),
        sql`${fpePiCommands.expiresAt} > NOW()`,
      )).limit(1);
    if (existing.length) return res.json({ ok: true, commandId, status: "accepted", idempotent: true });
  }
  if (!updated.length) return res.status(409).json({ ok: false, error: "unknown_or_final_command" });
  res.json({ ok: true, commandId, resultHash: sha256(resultSummary) });
});

router.post("/pi/v1/commands", requireAuth, requireAdmin, async (req, res) => {
  try {
    const nodeId = String(req.body?.nodeId ?? "");
    if (!NODE_ID_RE.test(nodeId)) {
      return res.status(400).json({ ok: false, error: "valid nodeId is required" });
    }
    const parsed = parseOperation(req.body?.operation, req.body?.parameters);
    const ttlSeconds = Math.min(3600, Math.max(30, Number(req.body?.ttlSeconds ?? 300)));
    const proposalHash = req.body?.proposalHash ? String(req.body.proposalHash) : null;
    if (proposalHash && !/^[a-f0-9]{64}$/i.test(proposalHash)) {
      return res.status(400).json({ ok: false, error: "proposalHash must be SHA-256 hex" });
    }
    const requestedBy = String((req as Request & { verifiedEmail?: string }).verifiedEmail ?? "authenticated-admin");
    const result = await db.transaction(async tx => {
      const [node] = await tx.update(fpePiNodes).set({
        lastCommandSequence: sql`${fpePiNodes.lastCommandSequence} + 1`,
      }).where(and(
        eq(fpePiNodes.nodeId, nodeId),
        isNotNull(fpePiNodes.orchestrationCredentialHash),
      )).returning({ sequence: fpePiNodes.lastCommandSequence });
      if (!node) throw new Error("node_not_enrolled");
      const sequence = node.sequence;
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + ttlSeconds * 1000);
      const commandId = crypto.randomUUID();
      const approvalReference = `GP-PI-APR-${sha256(JSON.stringify({
        commandId,
        expiresAt: expiresAt.toISOString(),
        issuedAt: issuedAt.toISOString(),
        nodeId,
        operation: parsed.operation,
        parameters: parsed.parameters,
        proposalHash,
        requestedBy,
        sequence,
      })).toUpperCase()}`;
      const command: PiCommandEnvelope = {
        version: "gp.pi-command.v1",
        commandId,
        nodeId,
        sequence,
        operation: parsed.operation,
        parameters: parsed.parameters,
        issuedAt: issuedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        approvalReference,
        proposalHash,
      };
      const commandHash = sha256(canonicalCommand(command));
      await tx.insert(fpePiCommands).values({
        commandId: command.commandId,
        nodeId,
        sequence,
        operation: command.operation,
        parameters: command.parameters,
        requestedBy,
        approvalReference,
        proposalHash,
        commandHash,
        issuedAt,
        expiresAt,
      });
      return { command, commandHash };
    });
    res.status(201).json({ ok: true, ...result, status: "pending" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "queue_failed";
    res.status(message === "node_not_enrolled" ? 404 : 400).json({ ok: false, error: message });
  }
});

router.post("/pi/v1/advisory/plan", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const objective = String(req.body?.objective ?? "").trim();
  const fleet = req.body?.fleet;
  if (!objective || objective.length > 4000 || JSON.stringify(fleet ?? {}).length > 64_000) {
    return res.status(400).json({ ok: false, error: "bounded objective and fleet summary required" });
  }
  const endpoint = resolveOpenAICompatEndpoint();
  const prompt = `Return JSON only. You are an advisory fleet planner with no execution authority.
Allowed operations: status.collect, diagnostic.run, telemetry.flush, config.validate, agent.restart, package.verify, model.inventory, model.warm.
Never request shell commands, credentials, secrets, policy changes, or direct actuation.
Schema: {"summary":"string","proposedActions":[{"nodeId":"string","operation":"allowed operation","parameters":{},"reason":"string","risk":"low|medium|high"}],"uncertainties":["string"],"requiresApproval":true}
Objective: ${objective}
Sanitized fleet summary: ${JSON.stringify(fleet ?? {})}`;
  const response = await fetch(`${endpoint.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${endpoint.apiKey}` },
    body: JSON.stringify({ model: endpoint.model, messages: [{ role: "user", content: prompt }], max_tokens: 1400, temperature: 0 }),
    signal: AbortSignal.timeout(endpoint.isLocal ? 120_000 : 45_000),
  });
  if (!response.ok) return res.status(502).json({ ok: false, error: "advisory_model_failed", status: response.status });
  const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = body.choices?.[0]?.message?.content ?? "";
  let proposal: unknown;
  try { proposal = extractJsonObject(content); }
  catch { return res.status(502).json({ ok: false, error: "invalid_advisory_proposal" }); }
  res.json({
    ok: true,
    authority: "advisory_only",
    provider: endpoint.isLocal ? "local" : "hosted",
    model: endpoint.model,
    objectiveHash: sha256(objective),
    proposalHash: sha256(JSON.stringify(proposal)),
    proposal,
  });
});

export default router;