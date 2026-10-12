import { z } from "zod";

const timestamp = z.string().refine(s => Number.isFinite(Date.parse(s)), "Invalid snapshot time");
const count = z.number().finite().nonnegative();
export const gpTelemetrySchema = z.object({
  ok: z.literal(true),
  relay_generated_at: timestamp,
  boot_complete: z.boolean().optional(),
  pcm: z.object({
    boot_complete: z.boolean().optional(),
    total_loaded: count.optional(),
    total_registered: count.optional(),
    total_failed: count.optional(),
  }).optional(),
  governor: z.object({ enabled: z.boolean().optional() }).optional(),
  telemetry: z.object({
    raw_bytes: count.optional(), compressed_bytes: count.optional(),
    emitted: count.optional(),
  }).optional(),
});
export const gpGovernanceSchema = z.object({
  ok: z.literal(true), generated_at: timestamp,
  govround_chain: z.object({
    integrity_status: z.string().max(96).optional(),
  }).optional(),
});

/** Recent read and recent receiver-generated snapshot; neither proves action freshness. */
export function gpReadFresh(
  query: { isError: boolean; fetchStatus?: string; dataUpdatedAt: number },
  generatedAt: string | undefined, now: number,
) {
  const generated = generatedAt ? Date.parse(generatedAt) : NaN;
  const readAge = now - query.dataUpdatedAt, sourceAge = now - generated;
  return !query.isError && query.fetchStatus !== "paused" && query.dataUpdatedAt > 0 &&
    readAge >= 0 && readAge <= 60_000 && Number.isFinite(generated) &&
    sourceAge >= -5_000 && sourceAge <= 60_000;
}
