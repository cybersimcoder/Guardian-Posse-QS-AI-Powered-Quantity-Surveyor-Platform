import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { pool } from "@workspace/db";
import { requirePiTelemetryOwner } from "./pi-telemetry.js";

export type PipelineMode = "on" | "passthrough" | "off";

export interface PipelineSubsystemFlags {
  nucleusCompressionEnabled: boolean;
  codewordsEnabled: boolean;
  pcmGovernanceEnabled: boolean;
  rtosDispatchEnabled: boolean;
}

export interface PipelineControlState extends PipelineSubsystemFlags {
  targetId: string;
  mode: PipelineMode;
  reason: string;
  updatedBy: string;
  updatedAt: string;
  receiptHash: string;
  prevReceiptHash: string;
}

export interface PipelineControlHistoryEntry extends PipelineControlState {
  id: number;
  action: "set" | "reset_override";
}

export const PIPELINE_MODES: readonly PipelineMode[] = ["on", "passthrough", "off"] as const;

export function flagsForPipelineMode(mode: PipelineMode): PipelineSubsystemFlags {
  switch (mode) {
    case "on":
      return {
        nucleusCompressionEnabled: true,
        codewordsEnabled: true,
        pcmGovernanceEnabled: true,
        rtosDispatchEnabled: true,
      };
    case "passthrough":
      return {
        nucleusCompressionEnabled: false,
        codewordsEnabled: false,
        pcmGovernanceEnabled: true,
        rtosDispatchEnabled: false,
      };
    case "off":
      return {
        nucleusCompressionEnabled: false,
        codewordsEnabled: false,
        pcmGovernanceEnabled: false,
        rtosDispatchEnabled: false,
      };
  }
}

export function computeControlReceiptHash(input: {
  ownerId: string;
  targetId: string;
  action: "set" | "reset_override";
  mode: PipelineMode;
  flags: PipelineSubsystemFlags;
  reason: string;
  updatedBy: string;
  updatedAt: string;
  prevReceiptHash: string;
}): string {
  const canonical = JSON.stringify({
    action: input.action,
    codewordsEnabled: input.flags.codewordsEnabled,
    mode: input.mode,
    nucleusCompressionEnabled: input.flags.nucleusCompressionEnabled,
    ownerId: input.ownerId,
    pcmGovernanceEnabled: input.flags.pcmGovernanceEnabled,
    prevReceiptHash: input.prevReceiptHash,
    reason: input.reason,
    rtosDispatchEnabled: input.flags.rtosDispatchEnabled,
    targetId: input.targetId,
    updatedAt: input.updatedAt,
    updatedBy: input.updatedBy,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

const TARGET_ID_RE = /^[a-zA-Z0-9._:-]{1,96}$/;

const UpdatePipelineControlBody = z
  .object({
    targetId: z.string().trim().regex(TARGET_ID_RE, "Invalid targetId").default("fleet"),
    mode: z.enum(["on", "passthrough", "off"]),
    reason: z.string().trim().max(240).optional(),
  })
  .strict();

let bootstrapPromise: Promise<void> | undefined;
async function ensureTables(): Promise<void> {
  bootstrapPromise ??= (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS nucleus_pipeline_controls (
        owner_id text NOT NULL,
        target_id text NOT NULL,
        mode text NOT NULL,
        nucleus_compression_enabled boolean NOT NULL,
        codewords_enabled boolean NOT NULL,
        pcm_governance_enabled boolean NOT NULL,
        rtos_dispatch_enabled boolean NOT NULL,
        reason text NOT NULL DEFAULT '',
        updated_by text NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        prev_receipt_hash text NOT NULL DEFAULT 'genesis',
        receipt_hash text NOT NULL,
        PRIMARY KEY (owner_id, target_id)
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS nucleus_pipeline_control_history (
        id bigserial PRIMARY KEY,
        owner_id text NOT NULL,
        target_id text NOT NULL,
        action text NOT NULL DEFAULT 'set',
        mode text NOT NULL,
        nucleus_compression_enabled boolean NOT NULL,
        codewords_enabled boolean NOT NULL,
        pcm_governance_enabled boolean NOT NULL,
        rtos_dispatch_enabled boolean NOT NULL,
        reason text NOT NULL DEFAULT '',
        updated_by text NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        prev_receipt_hash text NOT NULL DEFAULT 'genesis',
        receipt_hash text NOT NULL
      )
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_nucleus_pipeline_history_owner_id
      ON nucleus_pipeline_control_history (owner_id, id DESC)
    `);
  })().catch((err) => {
    bootstrapPromise = undefined;
    throw err;
  });
  await bootstrapPromise;
}

type ControlRow = {
  target_id: string;
  mode: string;
  nucleus_compression_enabled: boolean;
  codewords_enabled: boolean;
  pcm_governance_enabled: boolean;
  rtos_dispatch_enabled: boolean;
  reason: string;
  updated_by: string;
  updated_at: string | Date;
  prev_receipt_hash: string;
  receipt_hash: string;
};

type HistoryRow = ControlRow & { id: string | number; action: string };

function mapRow(r: ControlRow): PipelineControlState {
  const mode: PipelineMode =
    r.mode === "on" || r.mode === "passthrough" || r.mode === "off" ? r.mode : "off";
  return {
    targetId: r.target_id,
    mode,
    nucleusCompressionEnabled: Boolean(r.nucleus_compression_enabled),
    codewordsEnabled: Boolean(r.codewords_enabled),
    pcmGovernanceEnabled: Boolean(r.pcm_governance_enabled),
    rtosDispatchEnabled: Boolean(r.rtos_dispatch_enabled),
    reason: r.reason ?? "",
    updatedBy: r.updated_by,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    prevReceiptHash: r.prev_receipt_hash,
    receiptHash: r.receipt_hash,
  };
}

function defaultFleetState(): PipelineControlState {
  const flags = flagsForPipelineMode("on");
  return {
    targetId: "fleet",
    mode: "on",
    ...flags,
    reason: "Default governed Nucleus + PCM + RTOS posture",
    updatedBy: "system-default",
    updatedAt: new Date(0).toISOString(),
    prevReceiptHash: "genesis",
    receiptHash: "default",
  };
}

function actorFromRequest(req: Request): string {
  const anyReq = req as Request & {
    platformEmail?: string;
    user?: { email?: string; id?: string };
    piTelemetryOwnerId?: string;
  };
  return (
    anyReq.platformEmail?.trim().toLowerCase() ||
    anyReq.user?.email?.trim().toLowerCase() ||
    anyReq.piTelemetryOwnerId ||
    "operator"
  );
}

/**
 * Resolve the effective operator-authorized pipeline mode for a specific node.
 * Precedence: per-node override > fleet master switch > default ("on").
 * Never throws on DB error; callers should treat null as unavailable.
 */
export async function getEffectivePipelineMode(
  ownerId: string | null | undefined,
  nodeId: string,
): Promise<{
  mode: PipelineMode;
  source: "node_override" | "fleet_master" | "default";
  flags: PipelineSubsystemFlags;
  updatedAt: string;
  receiptHash: string;
} | null> {
  if (!ownerId) return null;
  try {
    await ensureTables();
    const { rows } = await pool.query<ControlRow>(
      `SELECT target_id, mode, nucleus_compression_enabled, codewords_enabled,
              pcm_governance_enabled, rtos_dispatch_enabled, reason, updated_by,
              updated_at, prev_receipt_hash, receipt_hash
       FROM nucleus_pipeline_controls
       WHERE owner_id = $1 AND target_id IN ($2, 'fleet')`,
      [ownerId, nodeId],
    );
    const nodeRow = rows.find((r) => r.target_id === nodeId);
    if (nodeRow) {
      const mapped = mapRow(nodeRow);
      return {
        mode: mapped.mode,
        source: "node_override",
        flags: flagsForPipelineMode(mapped.mode),
        updatedAt: mapped.updatedAt,
        receiptHash: mapped.receiptHash,
      };
    }
    const fleetRow = rows.find((r) => r.target_id === "fleet");
    if (fleetRow) {
      const mapped = mapRow(fleetRow);
      return {
        mode: mapped.mode,
        source: "fleet_master",
        flags: flagsForPipelineMode(mapped.mode),
        updatedAt: mapped.updatedAt,
        receiptHash: mapped.receiptHash,
      };
    }
    const def = defaultFleetState();
    return {
      mode: def.mode,
      source: "default",
      flags: flagsForPipelineMode(def.mode),
      updatedAt: def.updatedAt,
      receiptHash: def.receiptHash,
    };
  } catch {
    return null;
  }
}

export function createNucleusPipelineControlRouter() {
  const router = Router();

  router.get("/nucleus/pipeline-control", requirePiTelemetryOwner, async (req: Request, res: Response) => {
    try {
      await ensureTables();
      const ownerId = (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId;
      const [{ rows: controlRows }, { rows: historyRows }] = await Promise.all([
        pool.query<ControlRow>(
          `SELECT target_id, mode, nucleus_compression_enabled, codewords_enabled,
                  pcm_governance_enabled, rtos_dispatch_enabled, reason, updated_by,
                  updated_at, prev_receipt_hash, receipt_hash
           FROM nucleus_pipeline_controls
           WHERE owner_id = $1
           ORDER BY CASE WHEN target_id = 'fleet' THEN 0 ELSE 1 END, target_id ASC`,
          [ownerId],
        ),
        pool.query<HistoryRow>(
          `SELECT id, target_id, action, mode, nucleus_compression_enabled, codewords_enabled,
                  pcm_governance_enabled, rtos_dispatch_enabled, reason, updated_by,
                  updated_at, prev_receipt_hash, receipt_hash
           FROM nucleus_pipeline_control_history
           WHERE owner_id = $1
           ORDER BY id DESC
           LIMIT 25`,
          [ownerId],
        ),
      ]);

      const fleetRow = controlRows.find((r) => r.target_id === "fleet");
      const fleet = fleetRow ? mapRow(fleetRow) : defaultFleetState();
      const overrides = controlRows.filter((r) => r.target_id !== "fleet").map(mapRow);
      const history: PipelineControlHistoryEntry[] = historyRows.map((r) => ({
        ...mapRow(r),
        id: Number(r.id),
        action: r.action === "reset_override" ? "reset_override" : "set",
      }));

      // Verify hash linkage across the returned history window
      let chainValid = true;
      for (let i = 0; i < history.length - 1; i++) {
        if (history[i]!.prevReceiptHash !== history[i + 1]!.receiptHash) {
          chainValid = false;
          break;
        }
      }

      res.json({
        fleet,
        overrides,
        history,
        chainValid,
      });
    } catch (err) {
      console.error("[nucleus-pipeline-control] read failed:", err);
      res.status(503).json({ error: "pipeline_control_unavailable" });
    }
  });

  router.put("/nucleus/pipeline-control", requirePiTelemetryOwner, async (req: Request, res: Response) => {
    const parsed = UpdatePipelineControlBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "invalid_pipeline_control_request",
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const ownerId = (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId;
    const { targetId, mode } = parsed.data;
    const reason =
      parsed.data.reason?.trim() ||
      (mode === "on"
        ? "Operator enabled Nucleus + Codewords + PCM + RTOS"
        : mode === "passthrough"
          ? "Operator switched to passthrough (compression off, telemetry & PCM on)"
          : "Operator suspended Nucleus/PCM/RTOS pipeline");
    const updatedBy = actorFromRequest(req);
    const flags = flagsForPipelineMode(mode);
    const updatedAt = new Date().toISOString();

    const client = await pool.connect();
    try {
      await ensureTables();
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`nucleus_pipeline:${ownerId}`]);

      const { rows: prevRows } = await client.query<{ receipt_hash: string }>(
        `SELECT receipt_hash FROM nucleus_pipeline_control_history
         WHERE owner_id = $1 ORDER BY id DESC LIMIT 1`,
        [ownerId],
      );
      const prevReceiptHash = prevRows[0]?.receipt_hash ?? "genesis";
      const receiptHash = computeControlReceiptHash({
        ownerId,
        targetId,
        action: "set",
        mode,
        flags,
        reason,
        updatedBy,
        updatedAt,
        prevReceiptHash,
      });

      await client.query(
        `INSERT INTO nucleus_pipeline_controls (
           owner_id, target_id, mode, nucleus_compression_enabled, codewords_enabled,
           pcm_governance_enabled, rtos_dispatch_enabled, reason, updated_by,
           updated_at, prev_receipt_hash, receipt_hash
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (owner_id, target_id) DO UPDATE SET
           mode = EXCLUDED.mode,
           nucleus_compression_enabled = EXCLUDED.nucleus_compression_enabled,
           codewords_enabled = EXCLUDED.codewords_enabled,
           pcm_governance_enabled = EXCLUDED.pcm_governance_enabled,
           rtos_dispatch_enabled = EXCLUDED.rtos_dispatch_enabled,
           reason = EXCLUDED.reason,
           updated_by = EXCLUDED.updated_by,
           updated_at = EXCLUDED.updated_at,
           prev_receipt_hash = EXCLUDED.prev_receipt_hash,
           receipt_hash = EXCLUDED.receipt_hash`,
        [
          ownerId,
          targetId,
          mode,
          flags.nucleusCompressionEnabled,
          flags.codewordsEnabled,
          flags.pcmGovernanceEnabled,
          flags.rtosDispatchEnabled,
          reason,
          updatedBy,
          updatedAt,
          prevReceiptHash,
          receiptHash,
        ],
      );

      await client.query(
        `INSERT INTO nucleus_pipeline_control_history (
           owner_id, target_id, action, mode, nucleus_compression_enabled, codewords_enabled,
           pcm_governance_enabled, rtos_dispatch_enabled, reason, updated_by,
           updated_at, prev_receipt_hash, receipt_hash
         ) VALUES ($1,$2,'set',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          ownerId,
          targetId,
          mode,
          flags.nucleusCompressionEnabled,
          flags.codewordsEnabled,
          flags.pcmGovernanceEnabled,
          flags.rtosDispatchEnabled,
          reason,
          updatedBy,
          updatedAt,
          prevReceiptHash,
          receiptHash,
        ],
      );

      await client.query("COMMIT");

      const state: PipelineControlState = {
        targetId,
        mode,
        ...flags,
        reason,
        updatedBy,
        updatedAt,
        prevReceiptHash,
        receiptHash,
      };
      res.json({ ok: true, control: state });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      console.error("[nucleus-pipeline-control] update failed:", err);
      res.status(503).json({ error: "pipeline_control_update_failed" });
    } finally {
      client.release();
    }
  });

  router.delete(
    "/nucleus/pipeline-control/:nodeId",
    requirePiTelemetryOwner,
    async (req: Request, res: Response) => {
      const nodeId = String(req.params.nodeId ?? "").trim();
      if (!nodeId || nodeId === "fleet" || !TARGET_ID_RE.test(nodeId)) {
        res.status(400).json({ error: "invalid_override_node_id" });
        return;
      }

      const ownerId = (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId;
      const updatedBy = actorFromRequest(req);
      const updatedAt = new Date().toISOString();

      const client = await pool.connect();
      try {
        await ensureTables();
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`nucleus_pipeline:${ownerId}`]);

        const del = await client.query(
          `DELETE FROM nucleus_pipeline_controls WHERE owner_id = $1 AND target_id = $2`,
          [ownerId, nodeId],
        );
        if (!del.rowCount) {
          await client.query("ROLLBACK");
          res.status(404).json({ error: "node_override_not_found" });
          return;
        }

        const { rows: fleetRows } = await client.query<ControlRow>(
          `SELECT target_id, mode, nucleus_compression_enabled, codewords_enabled,
                  pcm_governance_enabled, rtos_dispatch_enabled, reason, updated_by,
                  updated_at, prev_receipt_hash, receipt_hash
           FROM nucleus_pipeline_controls WHERE owner_id = $1 AND target_id = 'fleet'`,
          [ownerId],
        );
        const inheritedMode: PipelineMode =
          fleetRows[0]?.mode === "passthrough" || fleetRows[0]?.mode === "off"
            ? fleetRows[0].mode
            : "on";
        const flags = flagsForPipelineMode(inheritedMode);
        const reason = `Cleared per-node override for ${nodeId}; inherited fleet mode (${inheritedMode})`;

        const { rows: prevRows } = await client.query<{ receipt_hash: string }>(
          `SELECT receipt_hash FROM nucleus_pipeline_control_history
           WHERE owner_id = $1 ORDER BY id DESC LIMIT 1`,
          [ownerId],
        );
        const prevReceiptHash = prevRows[0]?.receipt_hash ?? "genesis";
        const receiptHash = computeControlReceiptHash({
          ownerId,
          targetId: nodeId,
          action: "reset_override",
          mode: inheritedMode,
          flags,
          reason,
          updatedBy,
          updatedAt,
          prevReceiptHash,
        });

        await client.query(
          `INSERT INTO nucleus_pipeline_control_history (
             owner_id, target_id, action, mode, nucleus_compression_enabled, codewords_enabled,
             pcm_governance_enabled, rtos_dispatch_enabled, reason, updated_by,
             updated_at, prev_receipt_hash, receipt_hash
           ) VALUES ($1,$2,'reset_override',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            ownerId,
            nodeId,
            inheritedMode,
            flags.nucleusCompressionEnabled,
            flags.codewordsEnabled,
            flags.pcmGovernanceEnabled,
            flags.rtosDispatchEnabled,
            reason,
            updatedBy,
            updatedAt,
            prevReceiptHash,
            receiptHash,
          ],
        );

        await client.query("COMMIT");
        res.json({ ok: true, clearedNodeId: nodeId, inheritedMode, receiptHash });
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("[nucleus-pipeline-control] delete override failed:", err);
        res.status(503).json({ error: "pipeline_control_delete_failed" });
      } finally {
        client.release();
      }
    },
  );

  return router;
}

export default createNucleusPipelineControlRouter();
