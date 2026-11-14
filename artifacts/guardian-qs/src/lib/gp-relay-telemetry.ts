import { z } from "zod";
import { HubOperatorReadError } from "./hub-operator-read";

const timestamp = z.string().refine(s => Number.isFinite(Date.parse(s)), "Invalid snapshot time");
const count = z.number().finite().nonnegative();
export const gpTelemetrySchema = z.object({
  ok: z.literal(true),
  relay_generated_at: timestamp,
  boot_complete: z.boolean().optional(),
  pcm: z.object({
    boot_complete: z.boolean().optional(),
    total_loaded: count.int().optional(),
    total_registered: count.int().optional(),
    total_failed: count.int().optional(),
    registry_scope: z.string().max(160).optional(),
    expected_manifest_coverage: z.string().max(96).optional(),
    all_action_governance_coverage: z.string().max(96).optional(),
  }).optional(),
  governor: z.object({ enabled: z.boolean().optional() }).optional(),
  telemetry: z.object({
    raw_bytes: count.optional(), compressed_bytes: count.optional(),
    emitted: count.optional(),
  }).optional(),
});

export function gpPcmRegistryIssues(pcm: z.infer<typeof gpTelemetrySchema>["pcm"]) {
  if (!pcm) return ["Registry fields not reported"];
  const issues: string[] = [];
  if (pcm.boot_complete === undefined) issues.push("PCM boot state not reported");
  else if (!pcm.boot_complete) issues.push("PCM boot incomplete");
  if (pcm.total_registered === undefined) issues.push("Registered count not reported");
  else if (pcm.total_registered === 0) issues.push("Registry is empty (0 registered)");
  if (pcm.total_loaded === undefined) issues.push("Loaded count not reported");
  else if (pcm.total_loaded === 0) issues.push("No PCM modules loaded");
  if (pcm.total_registered !== undefined && pcm.total_loaded !== undefined &&
      pcm.total_loaded !== pcm.total_registered)
    issues.push(`Loaded/registered mismatch (${pcm.total_loaded}/${pcm.total_registered})`);
  if (pcm.total_failed === undefined) issues.push("Load-failure count not reported");
  else if (pcm.total_failed > 0) issues.push(`${pcm.total_failed} PCM load failure(s)`);
  return issues;
}

/** Inventory consistency only. Even a reconciled inventory cannot qualify enforcement. */
export function gpPcmReadiness(
  data: z.infer<typeof gpTelemetrySchema> | undefined, fresh: boolean,
): "UNKNOWN" | "BLOCKED" | "COUNTS_RECONCILE_COVERAGE_UNVERIFIED" {
  if (!data || !fresh) return "UNKNOWN";
  return gpPcmRegistryIssues(data.pcm).length
    ? "BLOCKED" : "COUNTS_RECONCILE_COVERAGE_UNVERIFIED";
}

/** Last-known data stays historical; browser identity denial always removes it. */
export function gpReadDisplayable(
  query: { dataUpdatedAt: number; error?: unknown },
  generatedAt: string | undefined, now: number, enabled: boolean,
) {
  const generated = generatedAt ? Date.parse(generatedAt) : NaN;
  return enabled && query.dataUpdatedAt > 0 && query.dataUpdatedAt <= now &&
    Number.isFinite(generated) && generated <= now + 5_000 &&
    !(query.error instanceof HubOperatorReadError && query.error.origin === "identity");
}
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
