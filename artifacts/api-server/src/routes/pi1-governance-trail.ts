import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { pool } from "@workspace/db";
import { requirePiTelemetryOwner } from "./pi-telemetry.js";
import { getEffectivePipelineMode } from "./nucleus-pipeline-control.js";
import { getHubAckKeyMaterial } from "../lib/hubAckSigner.js";
import { pcm4CodebookRegistry } from "../services/pcm4CodebookRegistry.js";

const NODE_ID_RE = /^[a-zA-Z0-9._:-]{1,96}$/;

const AssignPi1Body = z
  .object({
    nodeId: z.string().trim().regex(NODE_ID_RE, "Invalid nodeId"),
    keyId: z.string().trim().min(1).max(128),
    operatorLabel: z.string().trim().min(1).max(120).default("Sovereign Pi 1"),
    notes: z.string().trim().max(240).optional(),
  })
  .strict();

let bootstrapPromise: Promise<void> | undefined;
async function ensureAssignmentTable(): Promise<void> {
  bootstrapPromise ??= (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pi1_operator_assignments (
        owner_id text PRIMARY KEY,
        node_id text NOT NULL,
        key_id text NOT NULL,
        operator_label text NOT NULL,
        notes text NOT NULL DEFAULT '',
        assigned_by text NOT NULL,
        assigned_at timestamptz NOT NULL DEFAULT NOW(),
        assignment_digest text NOT NULL
      )
    `);
  })().catch((err) => {
    bootstrapPromise = undefined;
    throw err;
  });
  await bootstrapPromise;
}

function actorFromReq(req: Request): string {
  const anyReq = req as Request & {
    platformEmail?: string;
    user?: { email?: string };
    piTelemetryOwnerId?: string;
  };
  return (
    anyReq.platformEmail?.trim().toLowerCase() ||
    anyReq.user?.email?.trim().toLowerCase() ||
    anyReq.piTelemetryOwnerId ||
    "operator"
  );
}

export function createPi1GovernanceTrailRouter() {
  const router = Router();

  // Publicly readable Hub Ack Ed25519 public key so Pi 1 operators can pin it in agent.json
  router.get("/telemetry/hub-ack-key", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const key = getHubAckKeyMaterial();
    res.json({
      schema: "gp.hub.ack-key.v1",
      algorithm: "Ed25519",
      fingerprint: key.fingerprint,
      persistent: key.persistent,
      publicKeyPem: key.publicKeyPem,
      ...(key.configWarning ? { configWarning: key.configWarning } : {}),
    });
  });

  // Read-only signed PCM4 Codebook Full v2 distribution endpoint for Pi 1 sync.
  // Exposes only signed public artifact bytes + revocation digests (zero private keys).
  // Pi 1 verifies the detached Ed25519 signature locally against its pinned codebookSignerPublicKeyPem.
  router.get("/telemetry/codebook-sync", async (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const bundle = await pcm4CodebookRegistry.activeSyncBundle();
      res.json(bundle);
    } catch {
      res.json({
        schema: "gp.pcm4.codebook-sync.v1",
        evaluatedAt: new Date().toISOString(),
        active: null,
        revokedDigests: [],
      });
    }
  });

  // Owner-scoped end-to-end Pi 1 governance trail:
  // Receipt -> Operator Assignment -> Policy Evaluation -> Human Review -> Action / Outcome
  router.get("/telemetry/pi1-governance-trail/mine", requirePiTelemetryOwner, async (req: Request, res: Response) => {
    try {
      await ensureAssignmentTable();
      const ownerId = (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId;
      const requestedNodeId = typeof req.query.nodeId === "string" ? req.query.nodeId.trim() : null;

      // 1. Check explicit operator-bound Pi 1 assignment
      const { rows: assignRows } = await pool.query<{
        node_id: string;
        key_id: string;
        operator_label: string;
        notes: string;
        assigned_by: string;
        assigned_at: string | Date;
        assignment_digest: string;
      }>(
        `SELECT node_id, key_id, operator_label, notes, assigned_by, assigned_at, assignment_digest
         FROM pi1_operator_assignments WHERE owner_id = $1`,
        [ownerId],
      );
      const assignmentRow = assignRows[0] ?? null;
      const targetNodeId = requestedNodeId || assignmentRow?.node_id || null;

      // 2. Latest verified signed packet for this owner/node (gracefully handles absent table)
      let latestPacket: {
        id: number;
        node_id: string;
        epoch_seq: string;
        payload: Record<string, unknown>;
        receipt_hash: string | null;
        key_id: string | null;
        verified_at: string | null;
        received_at: string;
      } | null = null;
      try {
        const { rows: pktRows } = await pool.query(
          `SELECT p.id, COALESCE(k.public_node_id, p.node_id) AS node_id, p.epoch_seq,
                  p.payload, p.receipt_hash, COALESCE(k.public_key_id, p.key_id) AS key_id,
                  p.verified_at, p.received_at
           FROM pi_telemetry_packets p
           LEFT JOIN pi_telemetry_node_keys k ON k.key_id = p.key_id AND k.owner_id = p.owner_id
           WHERE p.owner_id = $1 AND p.verified = TRUE
             AND ($2::text IS NULL OR COALESCE(k.public_node_id, p.node_id) = $2)
           ORDER BY p.id DESC LIMIT 1`,
          [ownerId, targetNodeId],
        );
        if (pktRows[0]) latestPacket = pktRows[0];
      } catch {
        // Table not yet bootstrapped in a fresh test DB
      }

      const resolvedNodeId = targetNodeId || latestPacket?.node_id || "fleet";

      // 3. Policy evaluation from Master Pipeline Control
      const effectivePolicy = await getEffectivePipelineMode(ownerId, resolvedNodeId);

      // 4. Latest human review / operator decision from pipeline control history
      let latestHumanDecision: {
        id: number;
        target_id: string;
        action: string;
        mode: string;
        reason: string;
        updated_by: string;
        updated_at: string | Date;
        receipt_hash: string;
      } | null = null;
      try {
        const { rows: histRows } = await pool.query(
          `SELECT id, target_id, action, mode, reason, updated_by, updated_at, receipt_hash
           FROM nucleus_pipeline_control_history
           WHERE owner_id = $1 AND (target_id = $2 OR target_id = 'fleet')
           ORDER BY id DESC LIMIT 1`,
          [ownerId, resolvedNodeId],
        );
        if (histRows[0]) latestHumanDecision = histRows[0];
      } catch {
        // History table not yet created
      }

      const payload = latestPacket?.payload ?? {};
      const ack =
        payload && typeof payload.pipelineModeAck === "object" && payload.pipelineModeAck !== null
          ? (payload.pipelineModeAck as { mode?: string; source?: string; policyReceiptHash?: string })
          : null;
      const hasNucleusPayload = Boolean(payload && typeof payload.nucleusTelemetry === "object" && payload.nucleusTelemetry !== null);

      const assignmentConfirmed = Boolean(
        assignmentRow &&
          (!latestPacket ||
            (assignmentRow.node_id === latestPacket.node_id &&
              (!latestPacket.key_id || assignmentRow.key_id === latestPacket.key_id))),
      );

      const policyConverged = Boolean(
        effectivePolicy && ack?.mode && ack.mode === effectivePolicy.mode,
      );

      res.json({
        nodeId: resolvedNodeId === "fleet" ? null : resolvedNodeId,
        assignment: assignmentRow
          ? {
              confirmed: assignmentConfirmed,
              nodeId: assignmentRow.node_id,
              keyId: assignmentRow.key_id,
              operatorLabel: assignmentRow.operator_label,
              notes: assignmentRow.notes,
              assignedBy: assignmentRow.assigned_by,
              assignedAt:
                assignmentRow.assigned_at instanceof Date
                  ? assignmentRow.assigned_at.toISOString()
                  : String(assignmentRow.assigned_at),
              assignmentDigest: assignmentRow.assignment_digest,
            }
          : null,
        policyEvaluation: effectivePolicy
          ? {
              status: "evaluated",
              mode: effectivePolicy.mode,
              source: effectivePolicy.source,
              flags: effectivePolicy.flags,
              receiptHash: effectivePolicy.receiptHash,
              updatedAt: effectivePolicy.updatedAt,
            }
          : null,
        governanceDecision: latestHumanDecision
          ? {
              status: "recorded",
              targetId: latestHumanDecision.target_id,
              action: latestHumanDecision.action,
              mode: latestHumanDecision.mode,
              reason: latestHumanDecision.reason,
              receiptHash: latestHumanDecision.receipt_hash,
              decidedAt:
                latestHumanDecision.updated_at instanceof Date
                  ? latestHumanDecision.updated_at.toISOString()
                  : String(latestHumanDecision.updated_at),
            }
          : null,
        humanReview: latestHumanDecision
          ? {
              status: "attested",
              reviewer: latestHumanDecision.updated_by,
              reason: latestHumanDecision.reason,
              reviewedAt:
                latestHumanDecision.updated_at instanceof Date
                  ? latestHumanDecision.updated_at.toISOString()
                  : String(latestHumanDecision.updated_at),
              receiptHash: latestHumanDecision.receipt_hash,
            }
          : null,
        actionOutcome: latestPacket
          ? {
              status: policyConverged
                ? "converged"
                : ack?.mode
                  ? "pending_convergence"
                  : "receipt_only",
              latestEpochSeq: Number(latestPacket.epoch_seq),
              reportedMode: ack?.mode ?? null,
              policyReceiptHashAcked: ack?.policyReceiptHash ?? null,
              nucleusCompressed: hasNucleusPayload,
              receiptHash: latestPacket.receipt_hash,
              verifiedAt: latestPacket.verified_at,
            }
          : null,
        hubAckKey: {
          fingerprint: getHubAckKeyMaterial().fingerprint,
          persistent: getHubAckKeyMaterial().persistent,
        },
      });
    } catch (err) {
      console.error("[pi1-governance-trail] read failed:", err);
      res.status(503).json({ error: "pi1_governance_trail_unavailable" });
    }
  });

  // Explicitly bind an enrolled nodeId + keyId as the operator's assigned physical Pi 1
  router.put("/telemetry/pi1-governance-trail/assignment", requirePiTelemetryOwner, async (req: Request, res: Response) => {
    const parsed = AssignPi1Body.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "invalid_pi1_assignment",
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const ownerId = (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId;
    const assignedBy = actorFromReq(req);
    const assignedAt = new Date().toISOString();
    const { nodeId, keyId, operatorLabel, notes = "" } = parsed.data;
    const assignmentDigest = crypto
      .createHash("sha256")
      .update(JSON.stringify({ ownerId, nodeId, keyId, operatorLabel, notes, assignedBy, assignedAt }))
      .digest("hex");

    try {
      await ensureAssignmentTable();
      await pool.query(
        `INSERT INTO pi1_operator_assignments (
           owner_id, node_id, key_id, operator_label, notes, assigned_by, assigned_at, assignment_digest
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (owner_id) DO UPDATE SET
           node_id = EXCLUDED.node_id,
           key_id = EXCLUDED.key_id,
           operator_label = EXCLUDED.operator_label,
           notes = EXCLUDED.notes,
           assigned_by = EXCLUDED.assigned_by,
           assigned_at = EXCLUDED.assigned_at,
           assignment_digest = EXCLUDED.assignment_digest`,
        [ownerId, nodeId, keyId, operatorLabel, notes, assignedBy, assignedAt, assignmentDigest],
      );
      res.json({
        ok: true,
        assignment: {
          confirmed: true,
          nodeId,
          keyId,
          operatorLabel,
          notes,
          assignedBy,
          assignedAt,
          assignmentDigest,
        },
      });
    } catch (err) {
      console.error("[pi1-governance-trail] assignment failed:", err);
      res.status(503).json({ error: "pi1_assignment_save_failed" });
    }
  });

  return router;
}

export default createPi1GovernanceTrailRouter();
