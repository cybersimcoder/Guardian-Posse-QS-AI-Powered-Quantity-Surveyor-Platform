import { z } from "zod";

const time = z.string().refine(value => Number.isFinite(Date.parse(value)), "Invalid observation time");
const count = z.number().int().nonnegative().safe();

/** Bounded, sanitized, cross-owner observations supplied only by the native Hub endpoint. */
export const macHubEvidenceSchema = z.object({
  capturedAt: time,
  productInventory: z.object({
    state: z.enum(["available", "unavailable"]),
    truncated: z.boolean(),
    products: z.array(z.object({
      id: z.string(),
      title: z.string(),
      payloadState: z.enum(["built-payload-present", "source-only", "unavailable"]),
      payloadModifiedAt: time.nullable(),
    })).max(50),
  }).optional(),
  nucleus: z.object({
    state: z.enum(["available", "unavailable"]),
    totalNodes: count.nullable(),
    truncated: z.boolean(),
    nodes: z.array(z.object({
      role: z.enum(["encoder", "decoder", "other"]),
      active: z.boolean(),
      heartbeatStatus: z.enum(["recent", "stale", "never"]),
      lastHeartbeatAt: time.nullable(),
      sessionsTotal: count.nullable(),
      blocksTotal: count.nullable(),
      latestReceipt: z.object({
        type: z.string(),
        eventTs: z.union([time, z.literal("")]),
        verification: z.enum(["verified", "failed", "unknown"]),
        failedBlocksCount: count.nullable(),
        chainValid: z.boolean().nullable(),
        compressionRatio: z.number().finite().nonnegative().nullable(),
      }).nullable(),
    })).max(100),
  }),
  inference: z.object({
    state: z.enum(["available", "unavailable"]),
    total: count.nullable(),
    events: z.array(z.object({
      createdAt: z.union([time, z.literal("")]),
      kind: z.enum(["rag", "relay-chat", "command-proposer", "briefing", "other"]),
      flagged: z.boolean(),
      durationMs: count.nullable(),
      tokenCount: count.nullable(),
    })).max(20),
  }),
});

export type MacHubEvidence = z.infer<typeof macHubEvidenceSchema>;
