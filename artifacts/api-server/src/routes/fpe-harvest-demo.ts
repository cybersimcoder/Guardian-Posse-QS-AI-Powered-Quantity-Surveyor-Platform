/**
 * Governed FPE-HARVEST-Pi demonstration control plane.
 *
 * This router intentionally has no remote-execution capability. A verified
 * administrator may approve or deny a narrow set of demo actions after the
 * hub confirms an enrolled node with fresh, signed telemetry. Approval records
 * create an auditable simulated state and, for snapshot requests, a sanitized
 * advisory-only context for the AI Governer.
 */
import { Router, type Request, type Response } from "express";
import crypto from "crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  db,
  fpeHarvestDemoActions,
  fpeHarvestDemoSnapshots,
  fpeProjects,
  pool,
} from "@workspace/db";
import { requireAdmin, requireAuth } from "../middleware/security.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";

export const fpeHarvestDemoRouter = Router();

// ── Runtime table bootstrap ───────────────────────────────────────────────────
// Deployment builds only the API bundle; @workspace/db drizzle-kit push is not
// run in production. This guard creates the tables on first request if they are
// absent, mirroring the pattern used by pi-telemetry.ts and sc-daily-briefing.ts.
let harvestDemoTablesReady = false;
async function ensureHarvestDemoTables(): Promise<void> {
  if (harvestDemoTablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS fpe_harvest_demo_actions (
      id              SERIAL PRIMARY KEY,
      project_id      INTEGER NOT NULL
                        REFERENCES fpe_projects(id) ON DELETE CASCADE,
      node_id         TEXT    NOT NULL,
      action          TEXT    NOT NULL,
      status          TEXT    NOT NULL DEFAULT 'pending',
      requested_by    TEXT    NOT NULL,
      request_reason  TEXT    NOT NULL,
      request_receipt TEXT    NOT NULL,
      requested_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at      TIMESTAMPTZ NOT NULL,
      decided_by      TEXT,
      decision        TEXT,
      decision_reason TEXT,
      decided_at      TIMESTAMPTZ,
      decision_receipt TEXT
    );
    CREATE INDEX IF NOT EXISTS fpe_harvest_demo_actions_project_idx
      ON fpe_harvest_demo_actions(project_id, requested_at);
    CREATE INDEX IF NOT EXISTS fpe_harvest_demo_actions_node_idx
      ON fpe_harvest_demo_actions(node_id, status);

    CREATE TABLE IF NOT EXISTS fpe_harvest_demo_snapshots (
      id                SERIAL PRIMARY KEY,
      project_id        INTEGER NOT NULL
                          REFERENCES fpe_projects(id) ON DELETE CASCADE,
      node_id           TEXT    NOT NULL,
      action_id         INTEGER NOT NULL
                          REFERENCES fpe_harvest_demo_actions(id) ON DELETE CASCADE,
      sanitized_payload JSONB   NOT NULL,
      payload_hash      TEXT    NOT NULL,
      receipt           TEXT    NOT NULL,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS fpe_harvest_demo_snapshots_project_idx
      ON fpe_harvest_demo_snapshots(project_id, created_at);
    CREATE INDEX IF NOT EXISTS fpe_harvest_demo_snapshots_action_idx
      ON fpe_harvest_demo_snapshots(action_id);
  `);
  harvestDemoTablesReady = true;
}

const ACTIONS = [
  "start_collection",
  "pause_collection",
  "request_sanitized_snapshot",
  "run_governance_analysis",
] as const;
type DemoAction = (typeof ACTIONS)[number];

const ACTION_LABELS: Record<DemoAction, string> = {
  start_collection: "Start collection",
  pause_collection: "Pause collection",
  request_sanitized_snapshot: "Request a sanitized snapshot",
  run_governance_analysis: "Run advisory governance analysis",
};

function parseProjectId(req: Request): number | null {
  const raw = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function isDemoAction(value: unknown): value is DemoAction {
  return typeof value === "string" && (ACTIONS as readonly string[]).includes(value);
}

function hashRecord(value: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function operator(req: Request): string {
  return (req as Request & { verifiedEmail?: string }).verifiedEmail ?? "unknown-verified-operator";
}

function logInfo(req: Request, context: object, message: string): void {
  const requestLogger = (req as Request & {
    log?: { info: (context: object, message: string) => void };
  }).log;
  requestLogger?.info(context, message);
}

async function getNodeTrust(nodeId: string): Promise<{
  trusted: boolean;
  reason?: string;
  lastVerifiedAt?: string;
  keyId?: string;
}> {
  await ensurePiTelemetryTables();
  const result = await pool.query<{
    last_verified_at: Date | null;
    key_id: string;
  }>(
    `SELECT n.last_verified_at, k.key_id
     FROM pi_telemetry_nodes n
     JOIN pi_telemetry_node_keys k
       ON k.node_id = n.node_id
      AND k.status = 'active'
      AND k.algorithm = 'Ed25519'
     WHERE n.node_id = $1
       AND n.last_verified_at IS NOT NULL
       AND n.last_verified_at >= NOW() - INTERVAL '24 hours'
     ORDER BY n.last_verified_at DESC
     LIMIT 1`,
    [nodeId],
  );
  const trusted = result.rows[0];
  if (!trusted) {
    return {
      trusted: false,
      reason: "An active enrolled Ed25519 key and fresh verified telemetry are required. Legacy unsigned telemetry is never launch-ready.",
    };
  }
  return {
    trusted: true,
    lastVerifiedAt: trusted.last_verified_at?.toISOString(),
    keyId: trusted.key_id,
  };
}

function createSanitizedSnapshot(projectId: number, nodeId: string, actionId: number, decisionReceipt: string) {
  const payload = {
    schemaVersion: "fpe-harvest-sanitized-snapshot/v1",
    projectId,
    nodeId,
    sourceActionId: actionId,
    purpose: "advisory_governance_analysis_only",
    signals: [
      { category: "collection_state", value: "operator_approved_snapshot", confidence: "demonstration" },
      { category: "node_trust", value: "fresh_signed_telemetry_confirmed", confidence: "verified_transport" },
    ],
    exclusions: [
      "raw sensor values",
      "personnel identifiers",
      "plant or OT control data",
      "schedule or cost mutation instructions",
      "regulatory certification conclusions",
    ],
    approvalReceipt: decisionReceipt,
  };
  const payloadHash = hashRecord(payload);
  return {
    payload,
    payloadHash,
    receipt: `FPE-HARVEST-SNAPSHOT:${hashRecord({ payloadHash, decisionReceipt })}`,
  };
}

async function loadStatus(projectId: number) {
  const [project] = await db.select({ id: fpeProjects.id, name: fpeProjects.name })
    .from(fpeProjects)
    .where(eq(fpeProjects.id, projectId));
  if (!project) return null;

  const actions = await db.select()
    .from(fpeHarvestDemoActions)
    .where(eq(fpeHarvestDemoActions.projectId, projectId))
    .orderBy(desc(fpeHarvestDemoActions.requestedAt))
    .limit(30);
  const [snapshot] = await db.select()
    .from(fpeHarvestDemoSnapshots)
    .where(eq(fpeHarvestDemoSnapshots.projectId, projectId))
    .orderBy(desc(fpeHarvestDemoSnapshots.createdAt))
    .limit(1);
  const latestCollectionDecision = actions.find(
    (item) => item.status === "approved" && (item.action === "start_collection" || item.action === "pause_collection"),
  );
  const latestGovernanceApproval = actions.find(
    (item) => item.status === "approved" && item.action === "run_governance_analysis",
  );

  return {
    ok: true,
    project,
    controls: {
      mode: "operator_approved_demo_only",
      execution: "simulated_hub_state_only",
      forbidden: [
        "remote shell",
        "arbitrary scripts",
        "plant or OT controls",
        "schedule/cost mutation",
        "release authorization",
        "dose determination",
        "regulatory certification",
      ],
      allowedActions: ACTIONS.map((action) => ({ action, label: ACTION_LABELS[action] })),
    },
    collection: {
      state: latestCollectionDecision?.action === "start_collection" ? "simulated_collecting" : "simulated_paused",
      actionId: latestCollectionDecision?.id ?? null,
      approvedAt: latestCollectionDecision?.decidedAt?.toISOString() ?? null,
    },
    latestSanitizedSnapshot: snapshot
      ? {
          id: snapshot.id,
          nodeId: snapshot.nodeId,
          createdAt: snapshot.createdAt.toISOString(),
          payload: snapshot.sanitizedPayload,
          payloadHash: snapshot.payloadHash,
          receipt: snapshot.receipt,
        }
      : null,
    governance: {
      authorized: Boolean(latestGovernanceApproval && snapshot),
      approvalReceipt: latestGovernanceApproval?.decisionReceipt ?? null,
      note: "AI Governer output remains advisory. It is not an approval, certification, or project-controls mutation.",
    },
    actions: actions.map((item) => ({
      ...item,
      requestedAt: item.requestedAt.toISOString(),
      expiresAt: item.expiresAt.toISOString(),
      decidedAt: item.decidedAt?.toISOString() ?? null,
    })),
  };
}

fpeHarvestDemoRouter.get("/fpe/harvest-demo/projects/:projectId/status", requireAuth, async (req: Request, res: Response): Promise<void> => {
  await ensureHarvestDemoTables();
  const projectId = parseProjectId(req);
  if (!projectId) {
    res.status(400).json({ error: "invalid_project_id" });
    return;
  }
  const status = await loadStatus(projectId);
  if (!status) {
    res.status(404).json({ error: "project_not_found" });
    return;
  }
  res.json(status);
});

fpeHarvestDemoRouter.post(
  "/fpe/harvest-demo/projects/:projectId/actions",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    await ensureHarvestDemoTables();
    const projectId = parseProjectId(req);
    const nodeId = typeof req.body?.nodeId === "string" ? req.body.nodeId.trim() : "";
    const action = req.body?.action;
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!projectId || !nodeId || !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) || !isDemoAction(action) || !reason || reason.length > 500) {
      res.status(400).json({ error: "invalid_demo_action_request" });
      return;
    }

    const trust = await getNodeTrust(nodeId);
    if (!trust.trusted) {
      res.status(403).json({ error: "node_not_launch_ready", message: trust.reason });
      return;
    }
    const [project] = await db.select({ id: fpeProjects.id }).from(fpeProjects).where(eq(fpeProjects.id, projectId));
    if (!project) {
      res.status(404).json({ error: "project_not_found" });
      return;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);
    const requestReceipt = `FPE-HARVEST-REQUEST:${hashRecord({
      projectId, nodeId, action, requestedBy: operator(req), reason, issuedAt: now.toISOString(), keyId: trust.keyId,
    })}`;
    const [created] = await db.insert(fpeHarvestDemoActions).values({
      projectId,
      nodeId,
      action,
      status: "pending",
      requestedBy: operator(req),
      requestReason: reason,
      requestReceipt,
      requestedAt: now,
      expiresAt,
    }).returning();

    logInfo(req, { projectId, nodeId, action, actionId: created.id }, "FPE-HARVEST demo action queued for human decision");
    res.status(201).json({
      ok: true,
      action: {
        ...created,
        requestedAt: created.requestedAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
      },
      nodeTrust: trust,
      note: "Queued only. No node, schedule, cost, OT, or plant state was changed.",
    });
  },
);

fpeHarvestDemoRouter.post(
  "/fpe/harvest-demo/actions/:actionId/decision",
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response): Promise<void> => {
    await ensureHarvestDemoTables();
    const rawId = Array.isArray(req.params.actionId) ? req.params.actionId[0] : req.params.actionId;
    const actionId = Number(rawId);
    const decision = req.body?.decision;
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!Number.isSafeInteger(actionId) || actionId < 1 || !["approved", "denied"].includes(decision) || !reason || reason.length > 500) {
      res.status(400).json({ error: "invalid_human_decision" });
      return;
    }

    const [pending] = await db.select()
      .from(fpeHarvestDemoActions)
      .where(eq(fpeHarvestDemoActions.id, actionId));
    if (!pending) {
      res.status(404).json({ error: "demo_action_not_found" });
      return;
    }
    if (pending.status !== "pending") {
      res.status(409).json({ error: "demo_action_already_decided" });
      return;
    }
    if (pending.expiresAt.getTime() <= Date.now()) {
      await db.update(fpeHarvestDemoActions).set({ status: "expired" }).where(eq(fpeHarvestDemoActions.id, actionId));
      res.status(409).json({ error: "demo_action_expired" });
      return;
    }

    const trust = await getNodeTrust(pending.nodeId);
    if (!trust.trusted) {
      res.status(403).json({ error: "node_not_launch_ready", message: trust.reason });
      return;
    }
    const decidedAt = new Date();
    const decisionReceipt = `FPE-HARVEST-DECISION:${hashRecord({
      actionId,
      decision,
      reason,
      decidedBy: operator(req),
      decidedAt: decidedAt.toISOString(),
      requestReceipt: pending.requestReceipt,
      keyId: trust.keyId,
    })}`;
    const [updated] = await db.update(fpeHarvestDemoActions).set({
      status: decision,
      decision,
      decisionReason: reason,
      decidedBy: operator(req),
      decidedAt,
      decisionReceipt,
    }).where(and(eq(fpeHarvestDemoActions.id, actionId), eq(fpeHarvestDemoActions.status, "pending"))).returning();
    if (!updated) {
      res.status(409).json({ error: "demo_action_already_decided" });
      return;
    }

    let snapshot: { id: number; payloadHash: string; receipt: string } | null = null;
    if (decision === "approved" && pending.action === "request_sanitized_snapshot") {
      const evidence = createSanitizedSnapshot(pending.projectId, pending.nodeId, pending.id, decisionReceipt);
      const [createdSnapshot] = await db.insert(fpeHarvestDemoSnapshots).values({
        projectId: pending.projectId,
        nodeId: pending.nodeId,
        actionId: pending.id,
        sanitizedPayload: evidence.payload,
        payloadHash: evidence.payloadHash,
        receipt: evidence.receipt,
      }).returning();
      snapshot = {
        id: createdSnapshot.id,
        payloadHash: createdSnapshot.payloadHash,
        receipt: createdSnapshot.receipt,
      };
    }

    logInfo(req, { actionId, decision, projectId: updated.projectId }, "FPE-HARVEST demo action human decision recorded");
    res.json({
      ok: true,
      action: {
        ...updated,
        requestedAt: updated.requestedAt.toISOString(),
        expiresAt: updated.expiresAt.toISOString(),
        decidedAt: updated.decidedAt?.toISOString() ?? null,
      },
      snapshot,
      nodeTrust: trust,
      note: decision === "approved"
        ? "Approved simulated demo state only. No remote execution or project-controls mutation occurred."
        : "Denied. No remote execution or project-controls mutation occurred.",
    });
  },
);