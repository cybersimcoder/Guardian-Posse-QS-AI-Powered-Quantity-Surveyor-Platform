import { z } from "zod";

const time = z.string().refine((s) => Number.isFinite(Date.parse(s)), "Invalid source time");
const count = z.number().finite().int().nonnegative().safe();
export const nucleusFieldReceiptSchema = z.object({
  receiptId: z.string(), type: z.string(), sequence: z.number().int().nonnegative().nullable(),
  eventTs: z.union([time, z.literal(""), z.null()]),
  originalBytes: count.nullable(), compressionRatio: z.number().finite().nonnegative().nullable(),
  verification: z.enum(["verified", "failed", "unknown"]),
  chainValid: z.boolean().nullable(), failedBlocksCount: count.nullable(),
});
export const nucleusOwnerSnapshotSchema = z.object({
  ok: z.literal(true), scope: z.literal("owner"), capturedAt: time,
  freshnessSeconds: z.number().finite().positive(), truncated: z.boolean().optional(),
  nodes: z.array(z.object({
    nodeId: z.string(), nodeLabel: z.string(), mode: z.string(), active: z.boolean(),
    lastHeartbeatAt: time.nullable(), lastReceiptAt: time.nullable(),
    heartbeatStatus: z.enum(["recent", "stale", "never"]),
    latestReceipt: nucleusFieldReceiptSchema.nullable(),
  })).max(100),
});
const mirror = z.object({
  destination: z.string().url(), state: z.enum(["idle", "queued", "accepted", "delivery-error", "persistence-error"]),
  queuedEvents: count, accepted: z.object({ heartbeat: count, receipt: count }),
  issued: z.object({ heartbeat: count, receipt: count }), lastAcknowledgedAt: time.nullable(),
  errorCode: z.string().nullable(), acceptance: z.literal("receiver-acknowledgement-only"),
});
const service = z.object({
  up: z.boolean(), mode: z.string(),
  blocksEncoded: count.optional(),
  telemetryMirror: mirror.nullable().optional(),
});
export const nucleusRuntimeSnapshotSchema = z.object({
  ok: z.boolean(), mode: z.string(), ts: time,
  encoder: service, decoder: service, chainDepth: z.number().int().optional(),
});
export const lsoaRuntimeSnapshotSchema = z.object({
  ok: z.literal(true),
  runtime: z.object({
    ready: z.boolean(),
    manifest: z.object({
      codec: z.object({ id: z.string(), version: z.string(), fingerprint: z.string() }),
      codebook: z.object({ status: z.string(), sha256: z.string().nullable(), governanceOnly: z.boolean() }),
      rtosValidation: z.object({ status: z.string(), mode: z.string(), onTarget: z.boolean() }),
    }).nullable(),
    eventIntegrity: z.object({ valid: z.boolean(), count, head: z.string().nullable() }),
    error: z.string().optional(),
  }),
});
export type NucleusFieldReceipt = z.infer<typeof nucleusFieldReceiptSchema>;
export type NucleusOwnerSnapshot = z.infer<typeof nucleusOwnerSnapshotSchema>;

/** Reported payload factor is not measured delivered/wire bytes or a roll-up. */
export function receiptMetrics(receipt: NucleusFieldReceipt | null) {
  const reportedFactor = receipt?.compressionRatio && receipt.compressionRatio > 0
    ? receipt.compressionRatio : null;
  const saving = reportedFactor === null ? null : 100 * (1 - 1 / reportedFactor);
  return {
    inputBytes: receipt?.originalBytes ?? null, reportedFactor,
    payloadSavingsPercent: saving !== null && Number.isFinite(saving) ? saving : null,
    deliveredBytes: null, wireBytes: null, processingMs: null, roundTrip: "unreported" as const,
  };
}
/** Receipt time, not a fresh heartbeat or query, determines compression age. */
export function compressionFreshness(
  snapshot: NucleusOwnerSnapshot | undefined, receipt: NucleusFieldReceipt | null,
  now: number, dataUpdatedAt: number, isError: boolean, paused = false,
) {
  if (isError || paused) return "retained";
  if (!snapshot || !receipt) return "unavailable";
  const captured = Date.parse(snapshot.capturedAt);
  const observed = Date.parse(receipt.eventTs || "");
  if (!Number.isFinite(observed)) return "unavailable";
  if (captured > now || observed > now || dataUpdatedAt > now) return "clock-gap";
  if (!dataUpdatedAt || now - dataUpdatedAt > 60000 ||
      now - captured > 60000 || now - observed > snapshot.freshnessSeconds * 1000) return "historical";
  return "recent";
}