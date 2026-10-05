import { Router } from "express";
import { isIPv4, isIPv6 } from "node:net";
import { pool } from "@workspace/db";
import { requirePlatformAuth, requirePlatformSuperAdmin } from "../middleware/security.js";
import { verifyNucleusFieldReceipt } from "../lib/nucleusFieldReceiptVerification.js";
import { readMacHubProductInventory } from "../services/macHubProductInventory.js";

type Row = Record<string, unknown>;

function ipv6Words(address: string): number[] | null {
  let normalized = address;
  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    const ipv4Tail = normalized.slice(lastColon + 1);
    if (!isIPv4(ipv4Tail)) return null;
    const octets = ipv4Tail.split(".").map(Number);
    normalized = `${normalized.slice(0, lastColon)}:${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }

  const compression = normalized.indexOf("::");
  const words = compression >= 0
    ? (() => {
      const left = normalized.slice(0, compression).split(":").filter(Boolean);
      const right = normalized.slice(compression + 2).split(":").filter(Boolean);
      return [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
    })()
    : normalized.split(":");
  const parsed = words.map(word => Number.parseInt(word, 16));
  return parsed.length === 8 && parsed.every(value => Number.isInteger(value) && value >= 0 && value <= 0xffff)
    ? parsed
    : null;
}

export function isMacLocalHubEvidenceAccessAllowed(
  platform: string,
  localCommandsFlag: string | undefined,
  remoteAddress: string | undefined,
): boolean {
  if (platform !== "darwin" || localCommandsFlag !== "1" || !remoteAddress) return false;
  const address = remoteAddress.trim().toLowerCase().split("%")[0];
  if (isIPv4(address)) return Number(address.split(".")[0]) === 127;
  if (!isIPv6(address)) return false;
  const words = ipv6Words(address);
  if (!words) return false;
  const ipv6Loopback = words.slice(0, 7).every(word => word === 0) && words[7] === 1;
  const mappedIpv4Loopback = words.slice(0, 5).every(word => word === 0)
    && words[5] === 0xffff
    && (words[6] >> 8) === 127;
  return ipv6Loopback || mappedIpv4Loopback;
}

function numberValue(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function timestampValue(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
}

function nodeRole(mode: unknown): "encoder" | "decoder" | "other" {
  const normalized = typeof mode === "string" ? mode.toLowerCase() : "";
  if (normalized === "encoder") return "encoder";
  if (normalized === "decoder") return "decoder";
  return "other";
}

function inferenceKind(route: unknown): "rag" | "relay-chat" | "command-proposer" | "briefing" | "other" {
  const normalized = typeof route === "string" ? route.toLowerCase() : "";
  if (/(^|[/_-])rag($|[/_-])/.test(normalized)) return "rag";
  if (/relay[-_/]chat/.test(normalized)) return "relay-chat";
  if (/command[-_/]proposer|sc-command(?:-agent)?\/(?:propose|command-proposer)/.test(normalized)) {
    return "command-proposer";
  }
  if (/briefing/.test(normalized)) return "briefing";
  return "other";
}

export function createPlatformHubEvidenceRouter(
  hostAccessAllowed: (remoteAddress: string | undefined) => boolean = remoteAddress =>
    isMacLocalHubEvidenceAccessAllowed(
      process.platform,
      process.env.SPIDERCLAW_LOCAL_COMMANDS,
      remoteAddress,
    ),
): ReturnType<typeof Router> {
  const router = Router();
  router.get(
  "/platform/hub-evidence",
  requirePlatformAuth,
  requirePlatformSuperAdmin,
  async (req, res): Promise<void> => {
    if (!hostAccessAllowed(req.socket.remoteAddress)) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    const capturedAt = new Date();
    const productInventory = await readMacHubProductInventory();
    try {
      const existence = await pool.query(
        `SELECT to_regclass('nucleus_field_nodes') AS nodes,
                to_regclass('nucleus_field_receipts') AS receipts,
                to_regclass('nucleus_field_credentials') AS credentials,
                to_regclass('sc_inference_audit') AS inference`,
      );
      const tables = (existence.rows[0] ?? {}) as Row;
      const nucleusAvailable = tables.nodes != null && tables.receipts != null && tables.credentials != null;
      const inferenceAvailable = tables.inference != null;

      let nucleus: {
        state: "available" | "unavailable";
        totalNodes: number | null;
        truncated: boolean;
        nodes: Array<{
          role: "encoder" | "decoder" | "other";
          active: boolean;
          heartbeatStatus: "recent" | "stale" | "never";
          lastHeartbeatAt: string | null;
          sessionsTotal: number | null;
          blocksTotal: number | null;
          latestReceipt: null | {
            type: string;
            eventTs: string;
            verification: "verified" | "failed" | "unknown";
            failedBlocksCount: number | null;
            chainValid: boolean | null;
            compressionRatio: number | null;
          };
        }>;
      } = { state: "unavailable", totalNodes: null, truncated: false, nodes: [] };

      let inference: {
        state: "available" | "unavailable";
        total: number | null;
        events: Array<{
          createdAt: string;
          kind: "rag" | "relay-chat" | "command-proposer" | "briefing" | "other";
          flagged: boolean;
          durationMs: number | null;
          tokenCount: number | null;
        }>;
      } = { state: "unavailable", total: null, events: [] };

      if (nucleusAvailable) {
        try {
          const [countResult, nodesResult] = await Promise.all([
            pool.query("SELECT COUNT(*)::text AS total FROM nucleus_field_nodes"),
            pool.query(
              `SELECT n.mode,n.active,n.last_heartbeat_at AS "lastHeartbeatAt",
                      n.sessions_total AS "sessionsTotal",n.blocks_total AS "blocksTotal",
                      r.receipt_id AS "receiptId",r.type,r.event_ts AS "eventTs"
               FROM nucleus_field_nodes n
               LEFT JOIN LATERAL (
                 SELECT receipt_id,type,event_ts
                 FROM nucleus_field_receipts
                 WHERE node_id=n.node_id
                 ORDER BY sequence DESC
                 LIMIT 1
               ) r ON true
               ORDER BY n.node_id
               LIMIT 100`,
            ),
          ]);
          const totalNodes = numberValue((countResult.rows[0] as Row | undefined)?.total) ?? 0;
          const nodes = await Promise.all(nodesResult.rows.map(async (row: Row) => {
            const lastHeartbeatAt = timestampValue(row.lastHeartbeatAt);
            const heartbeatMs = lastHeartbeatAt === null ? NaN : Date.parse(lastHeartbeatAt);
            const heartbeatAge = capturedAt.getTime() - heartbeatMs;
            const receiptId = typeof row.receiptId === "string" ? row.receiptId : null;
            const verification = receiptId
              ? await verifyNucleusFieldReceipt(receiptId)
              : null;
            const verifiedReceipt = verification?.status === "verified" ? verification.receipt : null;
            return {
              role: nodeRole(row.mode),
              active: row.active === true,
              heartbeatStatus: lastHeartbeatAt === null
                ? "never" as const
                : row.active === true && heartbeatAge >= 0 && heartbeatAge <= 150_000
                  ? "recent" as const
                  : "stale" as const,
              lastHeartbeatAt,
              sessionsTotal: numberValue(row.sessionsTotal),
              blocksTotal: numberValue(row.blocksTotal),
              latestReceipt: receiptId ? {
                type: verifiedReceipt?.type ?? (typeof row.type === "string" ? row.type : ""),
                eventTs: verifiedReceipt?.eventTs ?? timestampValue(row.eventTs) ?? "",
                verification: verification?.status ?? "unknown",
                failedBlocksCount: verifiedReceipt?.failedBlocks?.length ?? null,
                chainValid: verifiedReceipt?.chainValid ?? null,
                compressionRatio: verifiedReceipt?.compressionRatio ?? null,
              } : null,
            };
          }));
          nucleus = {
            state: "available",
            totalNodes,
            truncated: totalNodes > nodes.length,
            nodes,
          };
        } catch {
          nucleus = { state: "unavailable", totalNodes: null, truncated: false, nodes: [] };
        }
      }

      if (inferenceAvailable) {
        try {
          const [countResult, eventsResult] = await Promise.all([
            pool.query("SELECT COUNT(*)::text AS total FROM sc_inference_audit"),
            pool.query(
              `SELECT created_at AS "createdAt",route,flagged,
                      duration_ms AS "durationMs",token_count AS "tokenCount"
               FROM sc_inference_audit
               ORDER BY created_at DESC
               LIMIT 20`,
            ),
          ]);
          inference = {
            state: "available",
            total: numberValue((countResult.rows[0] as Row | undefined)?.total) ?? 0,
            events: eventsResult.rows.map((row: Row) => ({
              createdAt: timestampValue(row.createdAt) ?? "",
              kind: inferenceKind(row.route),
              flagged: row.flagged === true,
              durationMs: numberValue(row.durationMs),
              tokenCount: numberValue(row.tokenCount),
            })),
          };
        } catch {
          inference = { state: "unavailable", total: null, events: [] };
        }
      }

      res.json({ capturedAt: capturedAt.toISOString(), nucleus, inference, productInventory });
    } catch {
      res.status(503).json({ error: "hub_evidence_unavailable" });
    }
    },
  );
  return router;
}

const router = createPlatformHubEvidenceRouter();
export default router;